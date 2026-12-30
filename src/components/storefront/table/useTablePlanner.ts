'use client';

import { useMemo, useState } from 'react';
import { Gift, ShoppingBasket, Sun } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useBasketTemplates } from '@/hooks/useBasketTemplates';
import { requestJson } from '@/lib/api/client';
import { useBasketStore } from '@/stores/basketStore';
import { useApp } from '@/lib/store';
import { customBasketQuote } from '@/lib/commerce/custom-quote';
import { matchesTableOccasion } from '@/lib/commerce/table-occasions';
import { productOffer } from '@/lib/commerce/product-offer';
import { MAX_LINE_QUANTITY } from '@/lib/commerce/rules';
import type { Product } from '@/types/products';

const OCCASIONS = [
  {
    id: 'breakfast',
    label: 'Səhər süfrəsi',
    icon: Sun,
    photo: '/images/home/collection/table-mountain-breakfast.webp',
    eyebrow: 'Günə doğma başlanğıc',
    title: 'Birlikdə açılan səhərlərin dadı',
    text: 'Çay dəmlənsin, süfrə açılsın. Bal, pendir və kənd nemətləri ilə gününüzə ləzzət qatın.',
  },
  {
    id: 'family',
    label: 'Ailə bazarlığı',
    icon: ShoppingBasket,
    photo: '/images/home/collection/basket-family-market.webp',
    eyebrow: 'Hər günün öz süfrəsi',
    title: 'Evdə hər kəsə bir sevimli dad',
    text: 'Gündəlik alış-verişinizi bir yerdə tamamlayın. Nəyin süfrənizə gələcəyini özünüz seçin.',
  },
  {
    id: 'gift',
    label: 'Dadlı hədiyyə',
    icon: Gift,
    photo: '/images/home/collection/basket-honey-nuts.webp',
    eyebrow: 'Bir dadla xatırlanın',
    title: 'Kiçik diqqət, böyük təbəssüm',
    text: 'Qonaq gedəndə və ya sevdiyinizi sevindirmək istəyəndə doğma dadları bir araya gətirin.',
  },
] as const;

function tableRequestSignal(signal: AbortSignal) {
  return typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.any([signal, AbortSignal.timeout(10_000)])
    : signal;
}

export function useTablePlanner(products: Product[]) {
  const cart = useApp(state => state.cart);
  const basketCart = useBasketStore(state => state.items);
  const [occasionId, setOccasionId] = useState<string>('');
  const [excluded, setExcluded] = useState<string[]>([]);
  const [picks, setPicks] = useState<Record<string, { variantId?: string; quantity?: number }>>({});
  const [setCount, setSetCount] = useState(1);
  const [status, setStatus] = useState<{ message: string; added: number } | null>(null);

  const {
    data: templates = [],
    isError: templatesFailed,
    isPending: templatesPending,
    refetch: retryTemplates,
  } = useBasketTemplates({ limit: 100, placement: 'home-table' });

  const configured = templates.filter(t => t.config?.placement === 'home-table');
  const tabs = [
    ...configured.map(t => ({
      id: t.id,
      label: t.name,
      icon: OCCASIONS.find(o => o.id === t.config.occasion)?.icon || ShoppingBasket,
      photo: t.image || OCCASIONS.find(o => o.id === t.config.occasion)?.photo || '/images/home/table.jpg',
    })),
    ...OCCASIONS.filter(o => !configured.some(t => t.config.occasion === o.id))
      .map(o => ({ id: o.id, label: o.label, icon: o.icon, photo: o.photo })),
    ...(configured.some(t => t.config.occasion === 'family') ? [{
      id: 'family', label: 'Öz süfrəm', icon: ShoppingBasket, photo: OCCASIONS[1].photo,
    }] : []),
  ];

  const activeId = tabs.some(t => t.id === occasionId) ? occasionId : tabs[0]?.id || 'breakfast';
  const template = configured.find(t => t.id === activeId);
  const occasion =
    OCCASIONS.find(o => o.id === (template?.config.occasion || activeId)) ?? OCCASIONS[0];

  const baseCatalog = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const missingIds = [
    ...new Set(
      template?.config.products?.map(i => i.productId).filter(id => !baseCatalog.has(id)) ?? [],
    ),
  ].sort();

  const {
    data: extraData,
    isPending: extraPending,
    isError: extraFailed,
    refetch: retryExtra,
  } = useQuery({
    queryKey: ['table-products', missingIds],
    enabled: missingIds.length > 0,
    queryFn: async ({ signal }) => {
      const pages = await Promise.all(
        Array.from({ length: Math.ceil(missingIds.length / 50) }, (_, index) =>
          requestJson<{ products: Product[] }>(
            `/api/products?ids=${missingIds.slice(index * 50, index * 50 + 50).join(',')}&limit=100&includeCategories=false`,
            { signal: tableRequestSignal(signal) },
          ),
        ),
      );
      return { products: pages.flatMap(page => page.products) };
    },
    staleTime: 30_000,
    retry: false,
  });

  const catalogById = useMemo(() => {
    const map = new Map(baseCatalog);
    for (const product of extraData?.products ?? []) {
      if (!map.has(product.id)) map.set(product.id, product);
    }
    return map;
  }, [baseCatalog, extraData]);

  const fallbackCount = useMemo(
    () =>
      products.filter(
        product =>
          !product.archived &&
          matchesTableOccasion(product.name, occasion.id) &&
          productOffer(product).available,
      ).length,
    [products, occasion.id],
  );

  const fallback = useQuery({
    queryKey: ['home-table-fallback', occasion.id],
    enabled: !template && fallbackCount < 4,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        tableOccasion: occasion.id,
        limit: '24',
        includeCategories: 'false',
      });
      return (await requestJson<{ products: Product[] }>('/api/products?' + params, { signal: tableRequestSignal(signal) }))
        .products;
    },
    staleTime: 60_000,
    retry: false,
  });

  const fallbackProducts = template ? undefined : fallback.data;
  const catalog = useMemo(() => {
    const map = new Map(catalogById);
    for (const product of fallbackProducts ?? []) {
      if (!map.has(product.id)) map.set(product.id, product);
    }
    return [...map.values()];
  }, [catalogById, fallbackProducts]);

  const rows = useMemo<Array<{ product: Product; variantId?: string; quantity: number }>>(() => {
    if (template) {
      const seen = new Set<string>();
      const list: Array<{ product: Product; variantId?: string; quantity: number }> = [];
      for (const item of template.config.products ?? []) {
        if (seen.has(item.productId)) continue;
        seen.add(item.productId);
        const product = catalogById.get(item.productId);
        if (!product) continue;
        const quantity = Number(item.quantity);
        list.push({
          product,
          variantId: item.productVariantId || undefined,
          quantity: Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 1,
        });
      }
      return list;
    }
    return catalog
      .filter(product => !product.archived && matchesTableOccasion(product.name, occasion.id))
      .map(product => ({ product, offer: productOffer(product) }))
      .filter(({ offer }) => offer.available && offer.variant)
      .sort((a, b) => {
        const aFeatured = Number(Boolean(a.product.isFeatured));
        const bFeatured = Number(Boolean(b.product.isFeatured));
        if (aFeatured !== bFeatured) return bFeatured - aFeatured;
        if (a.offer.stock !== b.offer.stock) return b.offer.stock - a.offer.stock;
        return a.offer.price - b.offer.price;
      })
      .slice(0, 8)
      .map(({ product }) => ({ product, quantity: 1 }));
  }, [template, catalog, catalogById, occasion.id]);

  const choices = rows.map(row => {
    const key = row.product.id;
    const pick = picks[key];
    let offer = productOffer(row.product, pick?.variantId ?? row.variantId);
    if (!offer.variant && (pick?.variantId || row.variantId)) offer = productOffer(row.product);
    const maxQuantity = Math.max(1, Math.min(MAX_LINE_QUANTITY, offer.stock || 1));
    const wanted = pick?.quantity ?? row.quantity;
    const quantity = Number.isSafeInteger(wanted) && wanted > 0 ? Math.min(wanted, maxQuantity) : 1;
    const variants = (row.product.variants ?? []).map(variant => {
      const option = productOffer(row.product, variant.id);
      return {
        id: variant.id,
        name: variant.name || 'Variant',
        unit: variant.unit || row.product.unit || 'ədəd',
        price: option.price,
        stock: option.stock,
        available: option.available,
      };
    });
    return { product: row.product, key, offer, quantity, maxQuantity, variants };
  });

  const selected = choices.filter(
    ({ offer, quantity, key }) =>
      !excluded.includes(key) && offer.available && offer.stock >= quantity,
  );

  const config = {
    kind: 'table' as const,
    templateId: template?.id,
    tableName: template?.name || occasion.label,
    basketSize: 'family',
    theme: 'classic',
    gifts: [],
    deliverySpeed: 'standard',
    products: selected.map(({ product, offer, quantity }) => ({
      productId: product.id,
      variantId: offer.variant!.id,
      quantity,
    })),
  };

  const quote = customBasketQuote(config, catalog);
  const total = quote?.price ?? 0;
  const reserved = new Map<string, number>();
  for (const item of cart) {
    const product = catalogById.get(item.productId);
    const variantId = product ? productOffer(product, item.variantId === 'default' ? undefined : item.variantId).variant?.id : item.variantId;
    if (variantId) reserved.set(variantId, (reserved.get(variantId) ?? 0) + item.qty);
  }
  for (const item of basketCart) {
    for (const component of item.customConfig?.products ?? []) {
      reserved.set(component.variantId, (reserved.get(component.variantId) ?? 0) + component.quantity * item.quantity);
    }
  }
  const needs = new Map<string, { quantity: number; stock: number }>();
  for (const item of selected) {
    const id = item.offer.variant!.id;
    needs.set(id, { quantity: (needs.get(id)?.quantity ?? 0) + item.quantity, stock: item.offer.stock });
  }
  const remainingSets = needs.size ? Math.max(0, Math.min(quote?.stock ?? 0, ...Array.from(needs, ([id, need]) =>
    Math.floor((need.stock - (reserved.get(id) ?? 0)) / need.quantity)))) : 0;


  const quantity = Math.max(1, Math.min(setCount, remainingSets || 1));

  const selectOccasion = (id: string) => {
    setSetCount(1);
    setOccasionId(id);
    setExcluded([]);
    setPicks({});
    setStatus(null);
  };

  const addSelection = () => {
    if (!quote || remainingSets < quantity || pending || (missingIds.length && extraFailed)) return;
    const identity = `custom-table-${activeId}-${config.products
      .map(p => `${p.variantId}:${p.quantity}`)
      .sort()
      .join('_')}`;
    const store = useBasketStore.getState();
    const existing = store.getItem(identity, identity);
    if (existing && existing.quantity >= Math.min(100, quote.stock)) {
      setStatus({ added: 0, message: 'Bu dəst üçün mövcud stok həddinə çatmısınız.' });
      return;
    }
    const added = store.addItem({
      basketId: identity,
      variantId: identity,
      basketName: config.tableName,
      variantName: 'Süfrə dəsti',
      price: total,
      quantity,
      stock: quote.stock,
      image: template?.image || occasion.photo,
      contents: selected.map(
        ({ product, offer, quantity }) =>
          `${quantity} × ${product.name}${offer.variant?.name ? ` · ${offer.variant.name}` : ''}`,
      ),
      extras: [],
      customConfig: config,
    });
    setStatus({
      added,
      message: added
        ? `${added} süfrə dəsti səbətə əlavə edildi.`
        : 'Səbət limiti və ya stok qalığı kifayət etmir.',
    });
    return added;
  };

  const photo = template?.image || occasion.photo;
  const pending = (templatesPending && !occasionId) || (missingIds.length > 0 && extraPending) || (!template && !choices.length && fallback.isFetching);
  const loading = pending && choices.length === 0;
  const missingRows = template
    ? new Set((template.config.products ?? []).map(item => item.productId)).size - rows.length
    : 0;

  const toggleChoice = (key: string) => {
    setExcluded(previous => previous.includes(key)
      ? previous.filter(id => id !== key)
      : [...previous, key]);
    setStatus(null);
  };

  const selectAll = () => {
    setExcluded([]);
    setStatus(null);
  };

  const clearSelection = () => {
    setExcluded(choices.map(choice => choice.key));
    setStatus(null);
  };

  const updateChoice = (key: string, patch: { variantId?: string; quantity?: number }) => {
    setPicks(previous => ({ ...previous, [key]: { ...previous[key], ...patch } }));
    setStatus(null);
  };

  const retry = () => {
    if (templatesFailed) void retryTemplates();
    if (missingIds.length) void retryExtra();
    if (!template && fallbackCount < 4) void fallback.refetch();
  };

  return {
    tabs, activeId, template, occasion, choices, selected, excluded,
    photo, total, quantity, remainingSets, loading, pending, status, missingRows,
    setQuantity: (value: number) => setSetCount(Math.max(1, Math.min(remainingSets || 1, value))),
    hasError: templatesFailed || extraFailed || fallback.isError,
    canAdd: Boolean(quote && selected.length && remainingSets > 0 && !pending && !(missingIds.length && extraFailed)),
    selectOccasion, toggleChoice, selectAll, clearSelection, updateChoice, addSelection, retry,
  };
}

export type TablePlanner = ReturnType<typeof useTablePlanner>;
export type TableChoice = TablePlanner['choices'][number];
