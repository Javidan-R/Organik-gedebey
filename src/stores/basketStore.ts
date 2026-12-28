// src/stores/basketStore.ts
'use client';

import { customBasketQuote } from '@/lib/commerce/custom-quote';
import type { Product } from '@/types/products';
import type { CatalogBuilderDraft } from '@/lib/commerce/basket-builder-draft';
import type { Basket } from '@/types/basket';
import { create } from 'zustand';
import { recordBasketEvent } from '@/lib/activity/basket-events';
import { persist } from 'zustand/middleware';
import { replaceEqualDeep } from '@tanstack/react-query';
import { createStoreStorage } from '@/lib/store/storage';
import { sanitizeStoreData } from '@/lib/security/storeSecurity';
import { isTemplateItem } from '@/lib/commerce/builder-template';
import { basketOffer } from '@/lib/commerce/basket-offer';
import { MAX_LINE_QUANTITY } from '@/lib/commerce/rules';

// ═══════════════════════════════════════════════════════════════════
// 🖼️ IMAGE HELPER — heç bir yerdə obyekt saxlama!
// ═══════════════════════════════════════════════════════════════════
const PLACEHOLDER = '/placeholder.jpg';

function resolveImageUrl(media: unknown, fallback = PLACEHOLDER): string {
  if (!media) return fallback;
  if (typeof media === 'string') {
    const t = media.trim();
    if (!t || t === 'null' || t === 'undefined' || t === '/placeholder.jpg') {
      return fallback;
    }
    return t;
  }
  if (Array.isArray(media)) {
    return media.length > 0 ? resolveImageUrl(media[0], fallback) : fallback;
  }
  if (typeof media === 'object' && media !== null) {
    const c =
      ('url' in media && typeof media.url === 'string' && media.url) ||
      ('src' in media && typeof media.src === 'string' && media.src) ||
      ('href' in media && typeof media.href === 'string' && media.href);
    if (c) {
      const t = c.trim();
      if (t && t !== 'null' && t !== 'undefined') return t;
    }
  }
  return fallback;
}

// ═══════════════════════════════════════════════════════════════════
// 📦 CUSTOM CONFIG (fərdi səbət ayarları)
// ═══════════════════════════════════════════════════════════════════
export interface BasketCustomConfig {
  kind?: 'table';
  templateId?: string;
  tableName?: string;
  products?: Array<{ productId: string; variantId: string; quantity: number }>;
  theme?: string;
  themeLabel?: string;
  basketSize?: string;
  basketSizeLabel?: string;
  deliverySpeed?: string;
  deliverySpeedLabel?: string;
  basePrice?: number;
  giftsTotal?: number;
  deliveryPrice?: number;
  gifts?: string[];
  note?: string;
  colorVariant?: string;
}

// ═══════════════════════════════════════════════════════════════════
// 🧺 BASKET CART ITEM — tam səbət bir element
// ═══════════════════════════════════════════════════════════════════
export interface BasketCartItem {
  // 🆔 Unique identity
  basketId: string;
  variantId: string;
  cartItemId: string; // Auto-generated: `${basketId}__${variantId}`

  // 📝 Metadata
  basketName: string;
  variantName: string;
  description?: string;
  origin?: string;

  // 💰 Pricing
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  quantity: number;

  // 🖼️ Image
  image: string; // həmişə string

  // 📦 Stock
  stock: number;

  // 🎁 Contents / Extras
  contents: string[];
  extras: string[];
  contentCount: number; // contents.length

  // ⚙️ Custom config (fərdi səbətlər üçün)
  customConfig?: BasketCustomConfig;

  // 🕐 Timestamps
  addedAt: number;
}

// ═══════════════════════════════════════════════════════════════════
// 🛒 STATE INTERFACE
// ═══════════════════════════════════════════════════════════════════
interface BasketStore {
  builderDraft: CatalogBuilderDraft | null;
  items: BasketCartItem[];

  // ✏️ Mutations
  addItem: (
    item: Omit<BasketCartItem, 'quantity' | 'cartItemId' | 'contentCount' | 'addedAt'> & {
      quantity?: number;
      cartItemId?: string;
      contentCount?: number;
      addedAt?: number;
    }
  ) => number;

  removeItem: (basketId: string, variantId: string) => void;
  removeByCartItemId: (cartItemId: string) => void;

  updateQuantity: (basketId: string, variantId: string, quantity: number) => void;
  incrementItem: (basketId: string, variantId: string) => void;
  decrementItem: (basketId: string, variantId: string) => void;

  updateCustomConfig: (
    basketId: string,
    variantId: string,
    config: Partial<BasketCustomConfig>
  ) => void;

  refreshCatalogItems: (baskets: Basket[], products?: Product[]) => void;
  clearItems: () => void;
  clearAll: () => void;

  // 📊 Getters
  totalItems: () => number;
  totalPrice: () => number;
  itemCount: () => number;
  totalContentCount: () => number;
  getItem: (basketId: string, variantId: string) => BasketCartItem | undefined;
  getByCartItemId: (cartItemId: string) => BasketCartItem | undefined;
  hasItem: (basketId: string, variantId: string) => boolean;

  // 🔄 Sync & Migration
  syncWithLocalStorage: () => void;
  sanitize: () => void;
}

// ═══════════════════════════════════════════════════════════════════
// 🔨 HELPERS
// ═══════════════════════════════════════════════════════════════════
function makeCartItemId(basketId: string, variantId: string): string {
  return `${basketId}__${variantId || 'default'}`;
}

function sanitizeItem(value: unknown): BasketCartItem | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.basketId !== 'string' || !raw.basketId || typeof raw.variantId !== 'string' || !raw.variantId) return null;
  if (!Number.isFinite(Number(raw.price)) || Number(raw.price) < 0) return null;
  const stock = Number(raw.stock);
  const quantity = Number(raw.quantity ?? 1);
  if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(quantity) || quantity < 1) return null;

  const readText = (entry: unknown, field: string) => {
    if (typeof entry === 'string') return entry;
    if (!entry || typeof entry !== 'object') return '';
    const text = (entry as Record<string, unknown>)[field];
    return typeof text === 'string' ? text : '';
  };

  const contents: string[] = Array.isArray(raw.contents)
    ? raw.contents
        .map(entry => readText(entry, 'content'))
        .filter((s: string) => s && s.trim().length > 0)
    : [];

  const extras: string[] = Array.isArray(raw.extras)
    ? raw.extras
        .map(entry => readText(entry, 'extra'))
        .filter((s: string) => s && s.trim().length > 0)
    : [];

  return {
    basketId: String(raw.basketId),
    variantId: String(raw.variantId),
    cartItemId: makeCartItemId(raw.basketId, raw.variantId),
    basketName: String(raw.basketName || 'Kənd Səbəti'),
    variantName: String(raw.variantName || 'Standard'),
    description: typeof raw.description === 'string' ? raw.description : undefined,
    origin: typeof raw.origin === 'string' ? raw.origin : undefined,
    price: Number(raw.price) || 0,
    originalPrice:
      typeof raw.originalPrice === 'number'
        ? raw.originalPrice
        : raw.originalPrice
        ? Number(raw.originalPrice)
        : undefined,
    discountPercent:
      typeof raw.discountPercent === 'number' ? raw.discountPercent : undefined,
    quantity: Math.min(100, quantity),
    image: resolveImageUrl(raw.image, PLACEHOLDER),
    stock: Math.floor(stock),
    contents,
    extras,
    contentCount: contents.length,
    customConfig:
      sanitizeCustomConfig(raw.customConfig),
    addedAt: typeof raw.addedAt === 'number' ? raw.addedAt : Date.now(),
  };
}

function sanitizeCustomConfig(value: unknown): BasketCustomConfig | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const config = sanitizeStoreData(value as Record<string, unknown>) as BasketCustomConfig;
  return {
    ...config,
    products: Array.isArray(config.products)
      ? config.products.filter(item => item && typeof item.productId === 'string' && typeof item.variantId === 'string'
        && Number.isSafeInteger(item.quantity) && item.quantity >= 1 && item.quantity <= MAX_LINE_QUANTITY)
      : undefined,
    gifts: Array.isArray(config.gifts) ? config.gifts.filter(gift => typeof gift === 'string') : undefined,
  };
}

type PersistedBaskets = Pick<BasketStore, 'items' | 'builderDraft'>;

function restoreBaskets(value: unknown): PersistedBaskets {
  const raw = value && typeof value === 'object' ? value as Partial<PersistedBaskets> : {};
  const items = new Map<string, BasketCartItem>();
  for (const input of Array.isArray(raw.items) ? raw.items : []) {
    const item = sanitizeItem(input);
    if (!item) continue;
    const existing = items.get(item.cartItemId);
    if (existing) existing.quantity = Math.min(MAX_LINE_QUANTITY, existing.quantity + item.quantity);
    else if (items.size < 50) items.set(item.cartItemId, item);
  }
  const draft = raw.builderDraft;
  const builderDraft = draft && typeof draft.baseBasketId === 'string' && typeof draft.basketName === 'string'
    && Array.isArray(draft.items) && draft.items.length <= 30 && draft.items.every(isTemplateItem)
    ? { baseBasketId: draft.baseBasketId, basketName: draft.basketName, items: draft.items } : null;
  return { items: [...items.values()], builderDraft };
}

// ═══════════════════════════════════════════════════════════════════
// 🏪 STORE
// ═══════════════════════════════════════════════════════════════════
export const useBasketStore = create<BasketStore>()(
  persist(
    (set, get) => ({
      items: [],
      builderDraft: null,
      addItem: rawItem => {
        const item = sanitizeItem({ ...rawItem, quantity: rawItem.quantity ?? 1, addedAt: Date.now() });
        if (!item || item.stock < 1) return 0;
        let added = 0;
        set(state => {
          const existing = state.items.find(row => row.cartItemId === item.cartItemId);
          if (!existing && state.items.length >= 50) return state;
          added = Math.min(item.quantity, Math.max(0, Math.min(MAX_LINE_QUANTITY, item.stock) - (existing?.quantity ?? 0)));
          if (!added) return state;
          const next = { ...item, quantity: (existing?.quantity ?? 0) + added, addedAt: existing?.addedAt ?? item.addedAt };
          return { items: existing ? state.items.map(row => row === existing ? next : row) : [...state.items, next] };
        });
        if (added) recordBasketEvent(item.basketId, 'add_to_cart');
        return added;
      },

      // ─── REMOVE ─────────────────────────────────────────────────
      removeItem: (basketId, variantId) => {
        set((state) => ({
          items: state.items.filter(
            (i) => !(i.basketId === basketId && i.variantId === variantId)
          ),
        }));
      },

      removeByCartItemId: (cartItemId) => {
        set((state) => ({
          items: state.items.filter((i) => i.cartItemId !== cartItemId),
        }));
      },

      // ─── UPDATE QUANTITY ────────────────────────────────────────
      updateQuantity: (basketId, variantId, quantity) => {
        if (!Number.isSafeInteger(quantity)) return;
        if (quantity <= 0) {
          get().removeItem(basketId, variantId);
          return;
        }
        set(state => {
          const item = state.items.find(row => row.basketId === basketId && row.variantId === variantId);
          if (!item) return state;
          const limit = item.stock > 0 ? Math.min(MAX_LINE_QUANTITY, item.stock) : item.quantity;
          const next = Math.min(limit, quantity);
          if (next < 1 || next === item.quantity) return state;
          return { items: state.items.map(row => row === item ? { ...row, quantity: next } : row) };
        });
      },

      incrementItem: (basketId, variantId) => {
        const item = get().getItem(basketId, variantId);
        if (item) get().updateQuantity(basketId, variantId, item.quantity + 1);
      },

      decrementItem: (basketId, variantId) => {
        const item = get().getItem(basketId, variantId);
        if (item) get().updateQuantity(basketId, variantId, item.quantity - 1);
      },

      // ─── UPDATE CUSTOM CONFIG ───────────────────────────────────
      updateCustomConfig: (basketId, variantId, config) => {
        set((state) => ({
          items: state.items.map((i) =>
            i.basketId === basketId && i.variantId === variantId
              ? {
                  ...i,
                  customConfig: { ...i.customConfig, ...config },
                }
              : i
          ),
        }));
      },

      refreshCatalogItems: (catalog, products = []) => set(state => {
        const byId = new Map(catalog.map(basket => [basket.id, basket]));
        const items = replaceEqualDeep(state.items, state.items.map(item => {
          if (item.basketId.startsWith('custom-')) {
            const quote = customBasketQuote(item.customConfig, products);
            return quote ? { ...item, ...quote } : { ...item, stock: 0 };
          }
          const basket = byId.get(item.basketId);
          if (!basket) return { ...item, stock: 0 };
          const offer = basketOffer(basket, item.variantId);
          if (!offer.variant) return { ...item, stock: 0 };
          const textContents = (offer.variant.contents ?? [])
            .map(entry => (typeof entry === 'string' ? entry : entry?.content))
            .filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
          const compositionContents = (basket.products ?? [])
            .filter(row => !row.basketVariantId || row.basketVariantId === item.variantId)
            .map(row => `${row.productName?.trim() || 'Məhsul'} × ${row.quantity}${row.unit ? ` ${row.unit}` : ''}`.trim());
          const contents = textContents.length ? textContents : compositionContents;
          const extras = (offer.variant.extras ?? [])
            .map(entry => (typeof entry === 'string' ? entry : entry?.extra))
            .filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
          return {
            ...item, price: offer.price, stock: offer.available ? offer.stock : 0,
            originalPrice: offer.originalPrice ?? undefined, discountPercent: offer.discountPercent,
            basketName: basket.name, variantName: offer.variant.variant,
            image: resolveImageUrl(basket.media?.[0], item.image),
            contents, extras, contentCount: contents.length,
          };
        }));
        return items === state.items ? state : { items };
      }),

      // ─── CLEAR ──────────────────────────────────────────────────
      clearItems: () => set({ items: [] }),
      clearAll: () => set({ items: [], builderDraft: null }),

      // ─── GETTERS ────────────────────────────────────────────────
      totalItems: () => {
        return get().items.reduce((sum, item) => sum + item.quantity, 0);
      },

      totalPrice: () => {
        return get().items.reduce(
          (sum, item) => sum + Math.round(item.price * 100) * item.quantity,
          0
        ) / 100;
      },

      itemCount: () => {
        return get().items.length;
      },

      totalContentCount: () => {
        return get().items.reduce(
          (sum, item) => sum + (item.contentCount || 0) * item.quantity,
          0
        );
      },

      getItem: (basketId, variantId) => {
        return get().items.find(
          (i) => i.basketId === basketId && i.variantId === variantId
        );
      },

      getByCartItemId: (cartItemId) => {
        return get().items.find((i) => i.cartItemId === cartItemId);
      },

      hasItem: (basketId, variantId) => {
        return get().items.some(
          (i) => i.basketId === basketId && i.variantId === variantId
        );
      },

      // ─── SYNC ───────────────────────────────────────────────────
      syncWithLocalStorage: () => {
        try {
          const stored = window.localStorage.getItem('yaylaq-basket-store');
          if (stored) set(restoreBaskets(JSON.parse(stored).state));
        } catch { /* Keep current in-memory state if storage is unavailable. */ }
      },

      sanitize: () => set(state => restoreBaskets(state)),

    }),

    {
      name: 'yaylaq-basket-store',
      storage: createStoreStorage<PersistedBaskets>(),
      version: 3,
      migrate: restoreBaskets,
      merge: (persisted, current) => ({ ...current, ...restoreBaskets(persisted) }),
      partialize: (() => {
        let cached: PersistedBaskets | undefined;
        return state => {
          if (cached?.items === state.items && cached.builderDraft === state.builderDraft) return cached;
          cached = { items: state.items, builderDraft: state.builderDraft };
          return cached;
        };
      })(),
    }
  )
);

// ═══════════════════════════════════════════════════════════════════
// 🎯 CONVENIENCE HOOKS
// ═══════════════════════════════════════════════════════════════════

/** Sadə sayğaclar (yenidən render minimallaşdırmaq üçün) */
export const useBasketCounts = () => {
  const items = useBasketStore((s) => s.items);
  return {
    itemCount: items.length,
    totalQuantity: items.reduce((sum, i) => sum + i.quantity, 0),
    totalPrice: items.reduce((sum, i) => sum + Math.round(i.price * 100) * i.quantity, 0) / 100,
    totalContents: items.reduce(
      (sum, i) => sum + (i.contentCount || 0) * i.quantity,
      0
    ),
  };
};

/** Tək səbət item getter */
export const useBasketItem = (basketId: string, variantId: string) => {
  return useBasketStore((s) =>
    s.items.find(
      (i) => i.basketId === basketId && i.variantId === variantId
    )
  );
};