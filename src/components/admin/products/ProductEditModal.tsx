// src/components/admin/products/ProductEditModal.tsx
'use client';

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  X,
  Save,
  Package,
  Tag,
  Layers,
  AlertTriangle,
  Image as ImageIcon,
  Star,
  Zap,
  Settings,
  Info,
  BookOpen,
  DollarSign,
  ClipboardList,
  Percent,
  Lightbulb,
  Plus,
  Trash2,
} from 'lucide-react';

import { useQueryClient } from '@tanstack/react-query';
import { useProduct } from '@/hooks/useProducts';
import { invalidateCommerce } from '@/lib/commerce/query-invalidation';
import { useApp } from '@/lib/store';
import type { Variant, ID } from '@/lib/types';
import { productUpdateError } from '@/lib/commerce/product-validation';
import { productTotalStock, variantFinalPrice } from '@/lib/calc';
import {
  TabKey,
  Product,
  ProductGrade,
  UnitType,
} from '@/types/products';
import BasicTab from '@/components/admin/molecules/BasicTab';
import SettingsTab from '@/components/admin/molecules/SettingsTab';
import SummaryCard from '@/components/admin/molecules/SummaryCard';
import BenefitsTab from '@/components/admin/organisms/BenefitsTab';
import DiscountTab from '@/components/admin/organisms/DiscountTab';
import MediaTab from '@/components/admin/organisms/MediaTab';
import ReviewsTab from '@/components/admin/organisms/ReviewsTab';
import StockTab from '@/components/admin/organisms/StockTab';
import LoadingButton from '@/components/shared/LoadingButton';
import LabelsTab from '@/components/admin/molecules/LabelsTab';
import { Button } from '@/components/atoms/button';
import { adminFetch, HttpError } from '@/lib/fetch-admin';
import { slugify } from '@/lib/utils/slug';
import { ensureValidUuid, INPUT_BASE } from './productEditorFields';

// Server sxemi ilə tam uyğun slug — heç vaxt validasiya xətası verməməlidir
const buildProductSlug = (name: string): string => {
  const s = slugify(name);
  return s.length >= 2 ? s : `mehsul-${Date.now().toString(36)}`;
};

// ─── Tab Strukturları ───────────────────────────────────────────────────
export const TAB_DEFS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
  { key: 'basic', label: 'Əsas', icon: <Package className="h-4 w-4" /> },
  { key: 'stock', label: 'Stok / Variant', icon: <Layers className="h-4 w-4" /> },
  { key: 'media', label: 'Media', icon: <ImageIcon className="h-4 w-4" /> },
  { key: 'labels', label: 'Etiketlər', icon: <Tag className="h-4 w-4" /> },
  { key: 'discount', label: 'Endirim', icon: <Percent className="h-4 w-4" /> },
  { key: 'benefits', label: 'Faydalar', icon: <Info className="h-4 w-4" /> },
  { key: 'tips', label: 'Məsləhətlər', icon: <Lightbulb className="h-4 w-4" /> },
  { key: 'reviews', label: 'Rəylər', icon: <Star className="h-4 w-4" /> },
  { key: 'settings', label: 'Parametrlər', icon: <Settings className="h-4 w-4" /> },
];

export const buildInitialProduct = (initial?: Product | null): Product => {
  const now = new Date().toISOString();
  const defaultGrade: ProductGrade = 'A';
  const defaultUnit: UnitType = 'ədəd';
  const defaultMinStock = 10;

  if (initial) {
    const fallbackVariant: Variant = {
      id: ensureValidUuid(),
      name: 'Standart',
      isDefault: true,
      price: Number(initial.price) || 0,
      stock: Number(initial.stock) || 0,
      costPrice: Number(initial.costPrice) || 0,
      arrivalCost: 0,
      minStock: initial.minStock ?? defaultMinStock,
      grade: initial.grade ?? defaultGrade,
      unit: initial.unit ?? defaultUnit,
      batchDate: new Date().toISOString().split('T')[0],
      createdAt: now,
      label: 'Standart',
    };

    return {
      ...initial,
      tags: initial.tags ?? [],
      images: initial.images ?? [],
      benefits: initial.benefits ?? [],
      usageTips: initial.usageTips ?? [],
      certificates: initial.certificates ?? [],
      allergens: initial.allergens ?? [],
      storageNotes: initial.storageNotes ?? [],
      reviews: initial.reviews ?? [],
      statusTags: initial.statusTags ?? ['newArrival'],
      unit: initial.unit ?? defaultUnit,
      grade: initial.grade ?? defaultGrade,
      minStock: initial.minStock ?? defaultMinStock,
      variants:
        initial.variants && initial.variants.length > 0
          ? initial.variants.map((v, index) => ({
              ...v,
              id: ensureValidUuid(v.id),
              isDefault: initial.variants.some(v => v.isDefault) ? v.id === initial.variants.find(v => v.isDefault)?.id : index === 0,
              grade: v.grade ?? initial.grade ?? defaultGrade,
              minStock: v.minStock ?? initial.minStock ?? defaultMinStock,
              unit: v.unit ?? initial.unit ?? defaultUnit,
              batchDate: v.batchDate ?? new Date().toISOString().split('T')[0],
              costPrice: Number(v.costPrice) || 0,
              stock: Number(v.stock) || 0,
              price: Number(v.price) || 0,
              arrivalCost: Number(v.arrivalCost) || 0,
            }))
          : [fallbackVariant],
    };
  }

  return {
    id: ensureValidUuid(),
    name: '',
    slug: '',
    description: '',
    categoryId: '',
    tags: ['organik'],
    images: [],
    video: undefined,
    origin: 'Azərbaycanda istehsal olunub',
    originRegion: '',
    isOrganic: true,
    seasonal: false,
    isSeasonal: false,
    soldCount: 0,
    featured: false,
    discountType: undefined,
    discountValue: undefined,
    discountStart: undefined,
    discountEnd: undefined,
    archived: false,
    createdAt: now,
    unit: defaultUnit,
    grade: defaultGrade,
    minStock: defaultMinStock,
    statusTags: ['newArrival'],
    price: 0,
    costPrice: 0,
    reviews: [],
    variants: [
      {
        id: ensureValidUuid(),
        name: 'Standart',
        isDefault: true,
        price: 0,
        stock: 0,
        costPrice: 0,
        arrivalCost: 0,
        minStock: defaultMinStock,
        grade: defaultGrade,
        unit: defaultUnit,
        batchDate: now.split('T')[0],
        createdAt: now,
        label: 'Standart',
      },
    ],
    benefits: [],
    usageTips: [],
    certificates: [],
    allergens: [],
    storageNotes: [],
    quantityStep: 1,
    shortDescription: undefined,
    isNewArrival: true,
    isFeatured: false,
    basePrice: 0,
    stock: 0,
    metaTitle: '',
    seoTitle: '',
    seoDescription: '',
    metaDescription: '',
    keywords: [],
    attributes: {},
    nutritionalFacts: [],
    updatedAt: now,
    weight: undefined,
    shelfLifeDays: undefined,
  };
};

interface ProductEditModalProps {
  open: boolean;
  onClose: () => void;
  initial?: Product | null;
  mode?: 'create' | 'edit';
}

export default function ProductEditModal({
  open,
  onClose,
  initial = null,
  mode = initial ? 'edit' : 'create',
}: ProductEditModalProps) {
  const {
    categories,
    addProduct,
    updateProduct,
    approveReview,
    deleteReview,
  } = useApp();

  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('basic');
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [product, setProduct] = useState<Product>(() =>
    buildInitialProduct(initial)
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [formSource, setFormSource] = useState({ initial, open });
  if (formSource.initial !== initial || formSource.open !== open) {
    setFormSource({ initial, open });
    if (open) {
      setProduct(buildInitialProduct(initial));
      setTab('basic');
      setSubmitted(false);
      setErrorMsg(null);
    }
  }

  const isNew = mode === 'create';
  const productDetails = useProduct(open && !isNew ? product.id : '');
  const protectedIds = productDetails.data?.protectedVariantIds ?? initial?.protectedVariantIds;
  const canRemoveVariants = isNew || protectedIds !== undefined;

  // Slug generator
  const generateSlug = useCallback(() => {
    if (!product.name.trim()) return;
    setProduct((s) => ({ ...s, slug: buildProductSlug(s.name) }));
  }, [product.name]);

  // Endirim validasiyası
  const discountError = useMemo(() => {
    if (product.discountValue && !product.discountType) {
      return 'Endirim növü seçilməlidir (faiz və ya sabit məbləğ).';
    }
    if (
      product.discountType === 'percentage' &&
      product.discountValue &&
      product.discountValue > 100
    ) {
      return 'Faiz endirimi 100%-dən böyük ola bilməz.';
    }
    if (product.discountStart && product.discountEnd) {
      const s = new Date(product.discountStart).getTime();
      const e = new Date(product.discountEnd).getTime();
      if (s > e) {
        return 'Endirimin başlama tarixi bitiş tarixindən böyük ola bilməz.';
      }
    }
    return '';
  }, [
    product.discountType,
    product.discountValue,
    product.discountStart,
    product.discountEnd,
  ]);

  const primaryVariant = product.variants.find(v => v.isDefault) ?? product.variants[0];
  const primaryPrice = primaryVariant?.price ?? product.price ?? 0;

  const finalPricePreview = useMemo(() => {
    if (!product.discountType || !product.discountValue) return primaryPrice;
    return variantFinalPrice(product, primaryVariant);
  }, [primaryPrice, primaryVariant, product]);

  const nameValid = Boolean(product.name?.trim());
  const categoryValid = Boolean(product.categoryId);
  const baseValid = nameValid && categoryValid;

  const handleClose = () => {
    if (saving) return;
    onClose();
  };

  // Variant yeniləmə
  const updateVariant = (
    index: number,
    key: keyof Variant,
    rawValue: string
  ) => {
    setProduct((prev) => {
      const variants = [...prev.variants];
      let finalValue: unknown = rawValue;

      if (['price', 'stock', 'costPrice', 'arrivalCost', 'minStock'].includes(key)) {
        if (rawValue === '' || rawValue === null) {
          finalValue = 0;
        } else {
          const num = Number(String(rawValue).replace(',', '.'));
          finalValue = isNaN(num) ? 0 : num;
        }
      }

      variants[index] = {
        ...variants[index],
        [key]: finalValue,
      };

      if (variants[index].isDefault && key === 'price') {
        return { ...prev, variants, price: Number(finalValue) };
      }

      return { ...prev, variants };
    });
  };

  const addVariant = useCallback(() => {
    setProduct((prev) => {
      if (!prev) return prev;
      if (prev.variants.length >= 20) return prev;
      const primaryV = prev.variants.find(v => v.isDefault) ?? prev.variants[0];
      const now = new Date().toISOString();
      const inheritedUnit = primaryV?.unit ?? prev.unit ?? 'ədəd';
      const inheritedGrade = primaryV?.grade ?? prev.grade ?? 'A';
      const inheritedMinStock = primaryV?.minStock ?? prev.minStock ?? 10;

      const newVariant: Variant = {
        id: ensureValidUuid(),
        isDefault: false,
        name: `Çeşid ${prev.variants.length + 1}`,
        label: `Çeşid ${prev.variants.length + 1}`,
        price: primaryV?.price ?? 0,
        stock: 0,
        costPrice: primaryV?.costPrice ?? 0,
        arrivalCost: primaryV?.arrivalCost ?? 0,
        createdAt: now,
        grade: inheritedGrade,
        unit: inheritedUnit,
        minStock: inheritedMinStock,
        batchDate: now.split('T')[0],
      };

      return {
        ...prev,
        variants: [...prev.variants, newVariant],
      };
    });
  }, []);

  const setDefaultVariant = (id: ID) => setProduct(previous => ({ ...previous,
    price: previous.variants.find(v => v.id === id)?.price ?? previous.price,
    variants: previous.variants.map(v => ({ ...v, isDefault: v.id === id })),
  }));
  const duplicateVariant = (id: ID) => setProduct(previous => {
    const source = previous.variants.find(v => v.id === id);
    if (!source || previous.variants.length >= 20) return previous;
    return { ...previous, variants: [...previous.variants, { ...source, id: ensureValidUuid(), name: `${source.name} — nüsxə`, sku: '', stock: 0, isDefault: false, updatedAt: undefined }] };
  });
  const removeVariant = (id: ID) => setProduct(previous => {
    if (!canRemoveVariants || protectedIds?.includes(id) || previous.variants.length <= 1) return previous;
    const variants = previous.variants.filter(v => v.id !== id);
    if (!variants.some(v => v.isDefault)) variants[0] = { ...variants[0], isDefault: true };
    return { ...previous, variants, price: variants.find(v => v.isDefault)!.price };
  });

  // ─── PREMIUM HANDLESAVE ──────────────────────────────────────────────
  const handleSave = async () => {
    if (saving) return;
    setSubmitted(true);
    setErrorMsg(null);

    if (!nameValid) {
      setErrorMsg('Məhsulun adı mütləq qeyd olunmalıdır.');
      setTab('basic');
      return;
    }

    if (!categoryValid) {
      setErrorMsg('Kateqoriya mütləq seçilməlidir.');
      setTab('basic');
      return;
    }

    if (discountError) {
      setErrorMsg(discountError);
      setTab('discount');
      return;
    }

    const variantError = productUpdateError(product as unknown as Record<string, unknown>);
    if (variantError) { setErrorMsg(variantError); setTab('stock'); return; }

    setSaving(true);

    try {
      // 1. Variantların təmizlənməsi
      const cleanVariants = (product.variants || []).map((v, index) => {
        const cleanPrice = Math.max(0, Number(String(v.price).replace(',', '.')) || 0);
        const cleanCost = Math.max(0, Number(String(v.costPrice).replace(',', '.')) || 0);
        const cleanArrival = Math.max(0, Number(String(v.arrivalCost).replace(',', '.')) || 0);
        const cleanStock = Number(v.stock ?? 0);
        const cleanMinStock = Number(v.minStock ?? 10);

        return {
          id: ensureValidUuid(v.id),
          name: (v.name || `Çeşid ${index + 1}`).trim(),
          price: cleanPrice,
          costPrice: cleanCost,
          arrivalCost: cleanArrival,
          stock: cleanStock,
          minStock: cleanMinStock,
          unit: v.unit || product.unit || 'ədəd',
          grade: v.grade || product.grade || 'A',
          batchDate: v.batchDate || new Date().toISOString().split('T')[0],
          isDefault: Boolean(v.isDefault),
          sku: v.sku, updatedAt: v.updatedAt, batchNumber: v.batchNumber,
          expiryDate: v.expiryDate, weight: v.weight, dimensions: v.dimensions,
        };
      });

      const primary = cleanVariants.find(v => v.isDefault) || cleanVariants[0] || {
        id: ensureValidUuid(),
        name: 'Standart',
        price: Number(product.price) || 0,
        costPrice: Number(product.costPrice) || 0,
        arrivalCost: 0,
        stock: 0,
        minStock: 5,
        unit: product.unit || 'ədəd',
        grade: product.grade || 'A',
        batchDate: new Date().toISOString().split('T')[0],
        isDefault: true,
      };

      if (cleanVariants.length === 0) {
        cleanVariants.push(primary);
      }

      const totalCalculatedStock = cleanVariants.reduce((sum, v) => sum + v.stock, 0);

      // 2. Şəkillərin normallaşdırılması
      const cleanImages = (product.images || [])
        .map((img: NonNullable<Product['images']>[number] | string, idx) => {
          const url = typeof img === 'string' ? img.trim() : (img?.url || '').trim();
          if (!url) return null;
          return {
            id: ensureValidUuid(typeof img === 'string' ? undefined : img?.id),
            url,
            alt: (typeof img === 'object' && img?.alt ? img.alt : product.name).trim(),
            displayOrder: idx,
            isPrimary: idx === 0,
          };
        })
        .filter((img): img is NonNullable<typeof img> => img !== null);

      // Server sxemi limitləri ilə eyni client-side qoruma — 400 dönməzdən əvvəl xəbərdar et
      if (cleanImages.length > 10) {
        setErrorMsg('Ən çox 10 şəkil əlavə oluna bilər. Əlavə şəkilləri silin.');
        setTab('media');
        setSaving(false);
        return;
      }
      const tagList = Array.isArray(product.tags) ? product.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean) : [];
      if (tagList.length > 20) {
        setErrorMsg('Ən çox 20 etiket əlavə oluna bilər.');
        setTab('labels');
        setSaving(false);
        return;
      }

      // 3. Xalis server payload-u
      const payload = {
        updatedAt: isNew ? undefined : product.updatedAt,
        name: product.name.trim(),
        slug: product.slug?.trim() || buildProductSlug(product.name),
        description: product.description?.trim() || '',
        shortDescription: product.shortDescription?.trim() || null,
        categoryId: product.categoryId,
        basePrice: primary.price,
        costPrice: primary.costPrice,
        minStock: Number(product.minStock) || primary.minStock || 5,
        unit: product.unit || primary.unit || 'ədəd',
        grade: product.grade || primary.grade || 'A',
        originRegion: (product.originRegion || '').trim(),
        isOrganic: Boolean(product.isOrganic),
        isFeatured: Boolean(product.isFeatured || product.featured),
        isNewArrival: Boolean(product.isNewArrival),
        seasonal: Boolean(product.seasonal),
        archived: Boolean(product.archived),
        discountType: product.discountType || null,
        discountValue: product.discountValue ? Number(product.discountValue) : null,
        discountStart: product.discountStart ? new Date(product.discountStart).toISOString() : null,
        discountEnd: product.discountEnd ? new Date(product.discountEnd).toISOString() : null,
        tags: tagList,
        variants: cleanVariants,
        images: cleanImages,
      };

      const url = isNew ? '/api/admin/products' : `/api/admin/products/${product.id}`;
      const method = isNew ? 'POST' : 'PATCH';

      const responseData = await adminFetch<Product & { product?: Product }>(url, {
        method,
        body: payload,
      });

      const savedProduct = responseData.product || responseData;

      // Store-un sinxronizasiyası
      if (isNew) {
        addProduct({
          ...product,
          ...savedProduct,
          variants: savedProduct.variants ?? cleanVariants,
          images: savedProduct.images ?? cleanImages,
          price: savedProduct.price ?? primary.price,
          stock: savedProduct.stock ?? totalCalculatedStock,
        });
      } else {
        updateProduct({
          ...product,
          ...savedProduct,
          variants: savedProduct.variants ?? cleanVariants,
          images: savedProduct.images ?? cleanImages,
          price: savedProduct.price ?? primary.price,
          stock: savedProduct.stock ?? totalCalculatedStock,
        });
      }

      await invalidateCommerce(queryClient);
      handleClose();
    } catch (error) {
      // Server validasiya detalları (məs. {path, message}[]) varsa sahə adı ilə göstər
      let msg = error instanceof Error ? error.message : 'Məhsul saxlanmadı. Yenidən cəhd edin.';
      const details = error instanceof HttpError ? error.details : undefined;
      if (Array.isArray(details) && details.length > 0) {
        const parts = details
          .slice(0, 4)
          .map((d) => {
            const path = typeof d?.path === 'string' && d.path ? `${d.path}: ` : '';
            const m = typeof d?.message === 'string' ? d.message : '';
            return `${path}${m}`.trim();
          })
          .filter(Boolean);
        if (parts.length > 0) msg = `${msg} — ${parts.join('; ')}`;
      }
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  const pendingReviewsCount =
    product.reviews?.filter((r) => !r.approved).length ?? 0;

  const totalStock = productTotalStock(product);
  const estimatedCost = product.variants.reduce(
    (sum, v) => sum + (Number(v.costPrice) || 0) * (Number(v.stock) || 0),
    0
  );
  const potentialRevenue = product.variants.reduce(
    (sum, v) => sum + (Number(v.price) || 0) * (Number(v.stock) || 0),
    0
  );
  const potentialProfit = potentialRevenue - estimatedCost;

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-stretch justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 sm:items-center sm:p-4">
      <div className="admin-modal-sheet flex h-[100dvh] w-full max-w-none flex-col overflow-hidden bg-ui-surface shadow-2xl pt-[env(safe-area-inset-top)] sm:h-[95dvh] sm:max-w-6xl sm:rounded-ui-lg sm:border sm:border-ui-line sm:pt-0">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-6 sm:py-4 bg-ui-surface">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-emerald-600">
              <ClipboardList className="h-4 w-4 shrink-0" />
              <span className="truncate">{isNew ? 'Yeni Məhsul Yarat' : 'Məhsul Redaktəsi'}</span>
            </div>
            <h2 className="mt-1 flex items-center gap-2 text-lg sm:text-2xl font-extrabold text-gray-900">
              <Package className="h-5 w-5 sm:h-6 sm:w-6 shrink-0 text-emerald-600" />
              <span className="truncate">{product.name || 'Yeni məhsul'}</span>
            </h2>
            <p className="mt-0.5 text-[10px] sm:text-xs text-gray-500">
              ID:{' '}
              <span className="font-mono">
                {product.id ? product.id.slice(0, 8) : '—'}
              </span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            {pendingReviewsCount > 0 && (
              <div className="flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 shadow-inner sm:gap-2 sm:px-3 sm:text-xs">
                <Star className="h-4 w-4 shrink-0 fill-amber-400 text-amber-500" />
                <span className="hidden sm:inline">{pendingReviewsCount} rəy təsdiq gözləyir</span>
                <span className="sm:hidden">{pendingReviewsCount} rəy</span>
              </div>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-ui-line bg-ui-surface text-gray-500 shadow-ui hover:bg-gray-100 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Xülasə Kartları */}
        <div className="grid grid-cols-2 gap-2 border-b bg-gray-50/80 px-4 py-3 text-[11px] sm:px-6 sm:text-xs md:grid-cols-4">
          <SummaryCard
            label="Ümumi stok"
            value={totalStock}
            icon={<Package className="h-4 w-4" />}
            highlight={totalStock <= (product.minStock ?? 5)}
          />
          <SummaryCard
            label="Stok maya dəyəri (təxmini)"
            value={`${estimatedCost.toFixed(2)} ₼`}
            icon={<DollarSign className="h-4 w-4" />}
          />
          <SummaryCard
            label="Potensial satış dəyəri"
            value={`${potentialRevenue.toFixed(2)} ₼`}
            icon={<BookOpen className="h-4 w-4" />}
          />
          <SummaryCard
            label="Potensial mənfəət"
            value={`${potentialProfit.toFixed(2)} ₼`}
            icon={<Zap className="h-4 w-4" />}
            highlight={potentialProfit < 0}
          />
        </div>

        {/* Tab Menyu */}
        <div className="flex items-center gap-2 overflow-x-auto px-4 py-3 text-xs border-b border-ui-line bg-ui-surface sm:px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TAB_DEFS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                tab === t.key
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <span>{t.icon}</span>
              <span>{t.label}</span>
              {t.key === 'reviews' && pendingReviewsCount > 0 && (
                <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                  {pendingReviewsCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Əsas Kontent */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {errorMsg && (
            <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-start gap-2 shadow-sm animate-in slide-in-from-top-2">
              <AlertTriangle className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Məlumatlar yadda saxlanıla bilmədi</p>
                <p className="text-xs text-red-600 mt-0.5">{errorMsg}</p>
              </div>
            </div>
          )}

          {tab === 'basic' && (
            <BasicTab
              product={product}
              setProduct={setProduct}
              categories={categories}
              submitted={submitted}
              generateSlug={generateSlug}
            />
          )}

          {tab === 'stock' && (
            <StockTab
              product={product}
              updateVariant={updateVariant}
              addVariant={addVariant}
              removeVariant={removeVariant}
              protectedIds={protectedIds}
              canRemoveVariants={canRemoveVariants}
              setDefaultVariant={setDefaultVariant}
              duplicateVariant={duplicateVariant}
              disabled={saving}
            />
          )}

          {tab === 'media' && (
            <MediaTab product={product} setProduct={setProduct} />
          )}

          {tab === 'labels' && (
            <LabelsTab product={product} setProduct={setProduct} />
          )}

          {tab === 'discount' && (
            <DiscountTab
              product={product}
              setProduct={setProduct}
              discountError={discountError}
              finalPricePreview={finalPricePreview}
              primaryPrice={primaryPrice}
            />
          )}

          {tab === 'benefits' && (
            <BenefitsTab product={product} setProduct={setProduct} />
          )}

          {tab === 'tips' && (
            <div className="space-y-6">
              {/* İstifadə Məsləhətləri */}
              <div className="rounded-2xl border border-ui-line p-5 bg-gray-50/50">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Lightbulb className="h-5 w-5 text-amber-500" />
                    İstifadə Məsləhətləri
                  </h3>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      setProduct((prev) => ({
                        ...prev,
                        usageTips: [...(prev.usageTips || []), ''],
                      }))
                    }
                  >
                    <Plus className="h-4 w-4 mr-1" /> Əlavə et
                  </Button>
                </div>
                <div className="space-y-2">
                  {(product.usageTips || []).map((tip, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        className={INPUT_BASE}
                        value={tip}
                        onChange={(e) => {
                          const newTips = [...(product.usageTips || [])];
                          newTips[idx] = e.target.value;
                          setProduct((prev) => ({ ...prev, usageTips: newTips }));
                        }}
                        placeholder="Məs: Səhər yeməyindən əvvəl 1 çay qaşığı qəbul edin..."
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const newTips = (product.usageTips || []).filter((_, i) => i !== idx);
                          setProduct((prev) => ({ ...prev, usageTips: newTips }));
                        }}
                        className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  {(!product.usageTips || product.usageTips.length === 0) && (
                    <p className="text-xs text-gray-400 italic">Məsləhət əlavə edilməyib.</p>
                  )}
                </div>
              </div>

              {/* Allergenlər */}
              <div className="rounded-2xl border border-ui-line p-5 bg-gray-50/50">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-rose-500" />
                    Allergen Məlumatları
                  </h3>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      setProduct((prev) => ({
                        ...prev,
                        allergens: [...(prev.allergens || []), ''],
                      }))
                    }
                  >
                    <Plus className="h-4 w-4 mr-1" /> Əlavə et
                  </Button>
                </div>
                <div className="space-y-2">
                  {(product.allergens || []).map((allergen, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        className={INPUT_BASE}
                        value={allergen}
                        onChange={(e) => {
                          const newAllergens = [...(product.allergens || [])];
                          newAllergens[idx] = e.target.value;
                          setProduct((prev) => ({ ...prev, allergens: newAllergens }));
                        }}
                        placeholder="Məs: Laktoza, süd məhsulları, bal tozu..."
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const newAllergens = (product.allergens || []).filter((_, i) => i !== idx);
                          setProduct((prev) => ({ ...prev, allergens: newAllergens }));
                        }}
                        className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  {(!product.allergens || product.allergens.length === 0) && (
                    <p className="text-xs text-gray-400 italic">Allergen qeyd edilməyib.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'reviews' && (
            <ReviewsTab
              product={product}
              approveReview={approveReview}
              deleteReview={deleteReview}
            />
          )}

          {tab === 'settings' && (
            <SettingsTab product={product} setProduct={setProduct} />
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-gray-50 px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex flex-col gap-1 text-xs">
            {!baseValid && submitted && (
              <div className="flex items-center gap-1.5 text-red-600 font-medium">
                <AlertTriangle className="h-4 w-4" />
                <span>Ad və kateqoriya mütləq doldurulmalıdır.</span>
              </div>
            )}
            {discountError && (
              <div className="flex items-center gap-1.5 text-red-600 font-medium">
                <AlertTriangle className="h-4 w-4" />
                <span>{discountError}</span>
              </div>
            )}
          </div>

          <div className="ml-auto flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
            <LoadingButton
              variant="secondary"
              onClick={handleClose}
              isLoading={false}
              disabled={saving}
              className="w-full sm:w-auto"
            >
              Ləğv et
            </LoadingButton>
            <LoadingButton
              variant="primary"
              onClick={handleSave}
              isLoading={saving}
              className="w-full sm:w-auto"
            >
              <Save className="h-4 w-4 mr-1.5" />
              {isNew ? 'Məhsulu yarat' : 'Dəyişiklikləri yadda saxla'}
            </LoadingButton>
          </div>
        </div>
      </div>
    </div>
  );
}