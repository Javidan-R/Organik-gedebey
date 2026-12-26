// src/components/admin/baskets/BasketEditModal.tsx
'use client';

import Image from 'next/image';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import {
  X,
  Plus,
  Trash2,
  ShoppingBag,
  Save,
  AlertCircle,
  DollarSign,
  Search,
  GripVertical,
  Layers,
  Image as ImageIcon,
  Gift,
  Tag,
  Star,
  TrendingUp,
  Grid,
  List,
  Check,
  Sparkles,
  Box,
} from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { Input } from '@/components/atoms/input';
import { Textarea } from '@/components/atoms/textarea';
import { useApp } from '@/lib/store';
import { basketVariantsWriteSchema } from '@/lib/validations/variantSchemas';
import { Basket, FormVariant, emptyFormVariant, toFormVariant, BasketProductComposition, BasketMedia } from '@/types/basket';
import type { Product } from '@/types/products';
import type { Category } from '@/types/category';
import type { TableTemplate } from '@/lib/validations/tableTemplate';
import { safeImageUrl } from '@/utils/product';
import toast from 'react-hot-toast';
import { useAdminBasketTemplates } from '@/hooks/useBasketTemplates';
import BasketPreview from './BasketPreview';
import { DecimalInput } from '../molecules/DecimalInput';
import { YaylaqPhotoPicker } from '@/components/admin/media/YaylaqPhotoPicker';
import { basketMediaUrlSchema } from '@/lib/validations/basketMedia';
import { browserUuid } from '@/lib/browser-uuid';
import StorefrontImage from '@/components/StorefrontImage';

// ─── Tiplər və İnterfeyslər ───────────────────────────────────────────────
interface BasketEditModalProps {
  open: boolean;
  onClose: () => void;
  basket: Basket | null;
  onSave: (basket: Partial<Basket>) => Promise<void>;
}

export interface SelectedProductItem {
  id: string; // Kompozisiya sətrinin unikal ID-si
  productId: string;
  productVariantId?: string | null;
  basketVariantId?: string | null;
  quantity: number;
  unit?: string;
  displayOrder: number;
  highlight?: boolean;
}

export interface BasketMediaItem {
  id: string;
  type: 'image' | 'video';
  url: string;
  altText?: string;
  displayOrder: number;
}

export type ModalTabKey = 'general' | 'variants' | 'products' | 'media' | 'analytics' | 'seo';

// ─── Slug generator (az hərflər → latin) ───
const AZ_TR: Record<string, string> = {
  ə: 'e', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ü: 'u', ç: 'c', ş: 's',
  Ə: 'e', Ğ: 'g', Ö: 'o', Ü: 'u', Ç: 'c', Ş: 's',
};
function slugifyAz(text: string): string {
  return text
    .toLowerCase()
    .replace(/[əğıöüçş]/g, (ch) => AZ_TR[ch] ?? ch)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

// ─── Dərin Maliyyə & Marja Kalkulyatoru ────────────────────────────────────
function calculateComprehensiveMargin(
  basket: Partial<Basket>,
  selectedProducts: SelectedProductItem[],
  variants: FormVariant[],
  allProducts: Product[]
) {
  const lines = selectedProducts.map(item => {
    const product = allProducts.find(p => p.id === item.productId);
    const variant = item.productVariantId ? product?.variants?.find(v => v.id === item.productVariantId)
      : product?.variants?.find(v => v.isDefault) ?? product?.variants?.[0];
    const rawCost = variant?.costPrice ?? product?.costPrice;
    const known = Boolean(product && variant && rawCost != null && Number.isFinite(Number(rawCost)));
    return { scope: item.basketVariantId, cost: known ? (Number(rawCost) + Number(variant?.arrivalCost ?? 0)) * item.quantity : 0,
      sale: Number(variant?.price ?? product?.basePrice ?? 0) * item.quantity,
      weight: Number(variant?.weight ?? product?.weight ?? 0) * item.quantity, known };
  });
  const variantMargins = variants.map(v => {
    const included = lines.filter(line => !line.scope || line.scope === v.id);
    const price = Number(v.price) || 0;
    const cost = included.reduce((sum, line) => sum + line.cost, 0);
    return { id: v.id, variant: v.variant, price, cost, profit: price - cost,
      marginPercent: price > 0 ? (price - cost) / price * 100 : 0,
      complete: included.length > 0 && included.every(line => line.known) };
  });
  const primaryVariantMargin = variantMargins.find(v => v.variant === 'standard') ?? variantMargins[0]
    ?? { price: 0, cost: 0, profit: 0, marginPercent: 0, complete: false };
  const primaryId = variants.find(v => v.variant === 'standard')?.id ?? variants[0]?.id;
  const primaryLines = lines.filter(line => !line.scope || line.scope === primaryId);
  return { compositionTotalCost: primaryVariantMargin.cost,
    compositionTotalSale: primaryLines.reduce((sum, line) => sum + line.sale, 0),
    totalCalculatedWeight: primaryLines.reduce((sum, line) => sum + line.weight, 0),
    variantMargins, primaryVariantMargin,
  };
}

// ════════════════════════════════════════════════════════════════════════════
// SUB-KOMPONENT 1: Kataloq Məhsul Seçicisi (Search & Grid/List)
// ════════════════════════════════════════════════════════════════════════════
const ProductCatalogSelector = ({
  products,
  categories,
  onAddProduct,
  alreadySelectedIds,
}: {
  products: Product[];
  categories: Category[];
  onAddProduct: (productId: string, variantId: string | null, quantity: number, unit: string) => void;
  alreadySelectedIds: Set<string>;
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [activeVariantId, setActiveVariantId] = useState<string | null>(null);
  const [qty, setQty] = useState<number>(1);

  const filtered = useMemo(() => {
    let result = products.filter((p) => !p.archived);

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (p) =>
          p.name?.toLowerCase().includes(q) ||
          p.originRegion?.toLowerCase().includes(q) ||
          p.tags?.some((t: string | { tag?: string }) => (typeof t === 'string' ? t : t.tag || '').toLocaleLowerCase('az').includes(q))
      );
    }

    if (selectedCategoryId) {
      result = result.filter((p) => p.categoryId === selectedCategoryId);
    }

    return result.slice(0, 30);
  }, [search, selectedCategoryId, products]);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === activeProductId),
    [activeProductId, products]
  );

  const activeVariants = activeProduct?.variants || [];

  const selectProduct = (id: string | null) => {
    setActiveProductId(id);
    setActiveVariantId(products.find(product => product.id === id)?.variants?.[0]?.id ?? null);
    setQty(1);
  };

  const handleConfirmAdd = () => {
    if (!activeProductId || !activeProduct) return;
    const resolvedUnit =
      activeVariants.find(v => v.id === activeVariantId)?.unit || activeProduct.unit || 'ədəd';
    onAddProduct(activeProductId, activeVariantId, qty, resolvedUnit);
    setActiveProductId(null);
    setActiveVariantId(null);
    setQty(1);
    toast.success(`${activeProduct.name} səbətin tərkibinə əlavə edildi`);
  };

  return (
    <div className="space-y-4 rounded-3xl bg-[#FAF8F5] p-5 border border-[#EBE3D5]">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-600" /> Kataloqdan Kənd Məhsulu Seç
          </h4>
          <p className="text-[11px] text-slate-500">Məhsulun üzərinə toxunun, çeşid və sayını təyin edin</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`p-1.5 rounded-xl border transition ${
              viewMode === 'list' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-500 border-slate-200'
            }`}
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`p-1.5 rounded-xl border transition ${
              viewMode === 'grid' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-500 border-slate-200'
            }`}
          >
            <Grid className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Axtarış və Kateqoriya Filtri */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Məhsul adı, rayon və ya kateqoriya axtar..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-ui-surface border border-ui-line rounded-ui text-xs font-semibold focus:outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-50"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={selectedCategoryId}
          onChange={(e) => setSelectedCategoryId(e.target.value)}
          className="w-full sm:w-56 px-3 py-2.5 bg-ui-surface border border-ui-line rounded-ui text-xs font-bold text-slate-700 outline-none"
        >
          <option value="">Bütün kateqoriyalar</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Aktiv Məhsul Seçim Barı (Quick Configure Action) */}
      <AnimatePresence>
        {activeProduct && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden rounded-2xl bg-emerald-50 border border-emerald-200 p-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-ui-sm bg-ui-surface overflow-hidden relative shrink-0 border border-emerald-100">
                  <Image
                    src={safeImageUrl(activeProduct.images?.[0] || activeProduct.image)}
                    alt=""
                    fill
                    sizes="40px"
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-emerald-950 truncate">{activeProduct.name}</p>
                  <p className="text-[10px] text-emerald-700">
                    Baza qiyməti: {Number(activeProduct.price || activeProduct.basePrice).toFixed(2)} AZN
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
                {activeVariants.length > 0 && (
                  <select
                    value={activeVariantId || ''}
                    onChange={(e) => setActiveVariantId(e.target.value || null)}
                    className="bg-ui-surface border border-emerald-300 rounded-ui-sm px-2.5 py-1.5 text-xs font-bold text-emerald-900 outline-none"
                  >
                    {activeVariants.map(v => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({Number(v.price).toFixed(2)} ₼)
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center bg-ui-surface border border-emerald-300 rounded-ui-sm p-0.5">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs text-slate-700 hover:bg-slate-100"
                  >
                    -
                  </button>
                  <span className="w-8 text-center text-xs font-black text-slate-900">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => q + 1)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs text-slate-700 hover:bg-slate-100"
                  >
                    +
                  </button>
                </div>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleConfirmAdd}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Əlavə et
                </Button>

                <button
                  type="button"
                  onClick={() => selectProduct(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Məhsulların Qrid/List Görünüşü */}
      <div className={viewMode === 'grid' ? 'grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-h-[360px] overflow-y-auto pr-1' : 'space-y-1.5 max-h-[360px] overflow-y-auto pr-1'}>
        {filtered.map((prod) => {
          const isSelected = alreadySelectedIds.has(prod.id);
          const isActive = activeProductId === prod.id;
          const img = safeImageUrl(prod.images?.[0] || prod.image);

          if (viewMode === 'grid') {
            return (
              <div
                key={prod.id}
                onClick={() => selectProduct(prod.id)}
                className={`p-2.5 rounded-2xl border transition cursor-pointer flex flex-col justify-between ${
                  isActive
                    ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/20'
                    : isSelected
                    ? 'border-amber-300 bg-amber-50/50'
                    : 'bg-white border-slate-200 hover:border-emerald-300'
                }`}
              >
                <div className="relative aspect-square rounded-xl bg-slate-100 overflow-hidden mb-2">
                  <Image src={img} alt="" fill sizes="(max-width: 640px) 50vw, 256px" className="object-cover" />
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 bg-amber-500 text-white p-0.5 rounded-full shadow">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-[11px] font-black text-slate-900 truncate">{prod.name}</p>
                  <p className="text-[10px] font-bold text-emerald-700 mt-0.5">
                    {Number(prod.price || prod.basePrice).toFixed(2)} AZN
                  </p>
                </div>
              </div>
            );
          }

          return (
            <div
              key={prod.id}
              onClick={() => selectProduct(prod.id)}
              className={`p-2.5 rounded-2xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                isActive
                  ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/20'
                  : isSelected
                  ? 'border-amber-300 bg-amber-50/40'
                  : 'bg-white border-slate-200 hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-100 overflow-hidden relative shrink-0">
                  <Image src={img} alt="" fill sizes="(max-width: 640px) 50vw, 256px" className="object-cover" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900 truncate">{prod.name}</p>
                  <p className="text-[10px] text-slate-500">
                    {prod.originRegion || 'Gədəbəy'} • {prod.unit || 'ədəd'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs font-black text-emerald-800">
                  {Number(prod.price || prod.basePrice).toFixed(2)} AZN
                </span>
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center transition ${
                    isSelected ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isSelected ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ════════════════════════════════════════════════════════════════════════════
// SUB-KOMPONENT 2: Səbət Tərkib Siyahısı (Reorder & Quantity)
// ════════════════════════════════════════════════════════════════════════════
const SelectedCompositionList = ({
  items,
  products,
  onRemove,
  onUpdateQty,
  onUpdateVariant,
  onReorder,
  variants,
  onUpdateScope,
  onToggleHighlight,
}: {
  items: SelectedProductItem[];
  variants: FormVariant[];
  onUpdateScope: (idx: number, id: string | null) => void;
  products: Product[];
  onRemove: (idx: number) => void;
  onUpdateQty: (idx: number, delta: number) => void;
  onUpdateVariant: (idx: number, vId: string | null) => void;
  onReorder: (newItems: SelectedProductItem[]) => void;
  onToggleHighlight: (idx: number) => void;
}) => {
  if (items.length === 0) {
    return (
      <div className="p-8 rounded-ui-lg border-2 border-dashed border-[#E3D8C6] bg-ui-surface text-center space-y-2">
        <Box className="w-10 h-10 text-slate-300 mx-auto" />
        <p className="text-xs font-black text-slate-700 uppercase">Səbət Tərkibi Boşdur</p>
        <p className="text-[11px] text-slate-400">Yuxarıdakı axtarışdan kənd məhsullarını toxunaraq əlavə edin.</p>
      </div>
    );
  }

  // Dublikat və stok problemlərinin aşkarlanması
  const seen = new Map<string, number>();
  const duplicateKeys = new Set<string>();
  for (const it of items) {
    const key = `${it.productId}|${it.productVariantId ?? ''}|${it.basketVariantId ?? ''}`;
    if (seen.has(key)) duplicateKeys.add(key);
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  const duplicateCount = duplicateKeys.size;
  const stockIssues = items.filter((it) => {
    const prod = products.find((p) => p.id === it.productId);
    const v = it.productVariantId
      ? prod?.variants?.find((x: { id?: string }) => x.id === it.productVariantId)
      : prod?.variants?.find((x: { isDefault?: boolean }) => x.isDefault) ?? prod?.variants?.[0];
    const stock = Number(v?.stock ?? prod?.stock);
    return Number.isFinite(stock) && stock > 0 && it.quantity > stock;
  }).length;

  return (
    <div className="space-y-2">
      {(duplicateCount > 0 || stockIssues > 0) && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[11px] font-bold text-amber-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {duplicateCount > 0 && <span>{duplicateCount} dublikat sətir — eyni məhsulu bir sətirdə birləşdirin.</span>}
          {stockIssues > 0 && <span>{stockIssues} sətirdə tələb olunan miqdar stokdan çoxdur.</span>}
        </div>
      )}
    <Reorder.Group axis="y" values={items} onReorder={onReorder} className="space-y-2">
      {items.map((item, idx) => {
        const prod = products.find((p) => p.id === item.productId);
        const resolvedVariant = item.productVariantId
          ? prod?.variants?.find(v => v.id === item.productVariantId)
          : prod?.variants?.[0];

        const unitPrice = Number(resolvedVariant?.price ?? prod?.basePrice ?? prod?.price ?? 0);
        const lineTotal = unitPrice * item.quantity;
        const img = safeImageUrl(prod?.images?.[0] || prod?.image);

        return (
          <Reorder.Item
            key={item.id}
            value={item}
            className="flex items-center justify-between p-3 rounded-ui bg-ui-surface border border-slate-200/80 shadow-xs hover:shadow-md transition select-none"
          >
            <div className="flex items-center gap-3 min-w-0">
              <GripVertical className="w-4 h-4 text-slate-300 cursor-grab active:cursor-grabbing shrink-0" />
              <button
                type="button"
                onClick={() => onToggleHighlight(idx)}
                title={item.highlight ? 'Ulduzlu məhsul — storefront-da seçilir' : 'Ulduzla işarələ — storefront-da “Ulduz məhsul” görünür'}
                className={`shrink-0 transition-transform hover:scale-110 ${item.highlight ? 'text-amber-500' : 'text-slate-200 hover:text-amber-300'}`}
              >
                <Star className={`w-4 h-4 ${item.highlight ? 'fill-amber-400' : ''}`} />
              </button>
              <div className="w-10 h-10 rounded-xl bg-slate-100 overflow-hidden relative shrink-0">
                <Image src={img} alt="" fill sizes="40px" className="object-cover" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-900 truncate">{prod?.name || 'Məhsul'}</p>
                <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                  <span className="font-bold text-emerald-800">{unitPrice.toFixed(2)} AZN</span>
                  <span>•</span>
                  <span>{prod?.originRegion || 'Gədəbəy'}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <select aria-label={`Paket tərkibi: ${prod?.name ?? 'Məhsul'}`} value={item.basketVariantId ?? ''} onChange={e => onUpdateScope(idx, e.target.value || null)} className="rounded-lg border border-ui-line bg-ui-tint p-2 text-xs">
                <option value="">Bütün paketlərdə</option>
                {variants.map(v => <option key={v.id ?? v._key} value={v.id}>{v.variant}</option>)}
              </select>
              {prod?.variants && prod.variants.length > 1 && (
                <select
                  value={item.productVariantId || ''}
                  onChange={(e) => onUpdateVariant(idx, e.target.value || null)}
                  className="bg-ui-tint border border-ui-line rounded-ui-sm px-2 py-1 text-[11px] font-bold text-slate-700 outline-none"
                >
                  {prod.variants.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center bg-slate-100 rounded-xl p-0.5">
                <button
                  type="button"
                  onClick={() => onUpdateQty(idx, -1)}
                  className="w-6 h-6 rounded-lg bg-white flex items-center justify-center font-black text-xs text-slate-700 shadow-xs"
                >
                  -
                </button>
                <span className="w-7 text-center text-xs font-black text-slate-900">{item.quantity}</span>
                <button
                  type="button"
                  onClick={() => onUpdateQty(idx, 1)}
                  className="w-6 h-6 rounded-lg bg-white flex items-center justify-center font-black text-xs text-slate-700 shadow-xs"
                >
                  +
                </button>
              </div>

              <span className="text-xs font-black text-slate-900 w-16 text-right">
                {lineTotal.toFixed(2)} AZN
              </span>

              <button
                type="button"
                onClick={() => onRemove(idx)}
                className="p-1.5 text-slate-300 hover:text-rose-500 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </Reorder.Item>
        );
      })}
    </Reorder.Group>
    </div>
  );
};

// ════════════════════════════════════════════════════════════════════════════
// ƏSAS MODAL KOMPONENTİ
// ════════════════════════════════════════════════════════════════════════════
export default function BasketEditModal({
  open,
  onClose,
  basket,
  onSave,
}: BasketEditModalProps) {
  const products = useApp(state => state.products);
  const categories = useApp(state => state.categories);
  const { data: templates } = useAdminBasketTemplates();

  const [activeTab, setActiveTab] = useState<ModalTabKey>('general');
  const [loading, setLoading] = useState(false);
  const savingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState('');
  const [formTouched, setFormTouched] = useState(false);

  // ─── Qısayollar: Ctrl/Cmd+S = yadda saxla, Esc = bağla (dəyişiklik yoxdursa) ───
  const handleRequestClose = useCallback(() => {
    if (loading || savingRef.current) return;
    if (formTouched && !window.confirm('Dəyişikliklər itəcək. Redaktoru bağlamaq istədiyinizə əminsiniz?')) return;
    onClose();
  }, [loading, formTouched, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        formRef.current?.requestSubmit();
      } else if (e.key === 'Escape') {
        handleRequestClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleRequestClose]);

  // Formun Əsas Sahələri
  const [formData, setFormData] = useState<Partial<Basket>>({
    name: '',
    slug: '',
    tagline: '',
    description: '',
    type: 'custom',
    servings: '2-4 nəfərlik',
    unit: 'səbət',
    origin: 'Gədəbəy',
    freshness: 'Gündəlik təzə',
    bestseller: false,
    trending: false,
    new: true,
    stock: 20,
    discount: 0,
    isActive: true,
    archived: false,





  });

  // Variantlar (Econom, Standard, Premium)
  const [variants, setVariants] = useState<FormVariant[]>([emptyFormVariant()]);

  // Səbət Məhsul Kompozisiyası (basketProducts)
  const [selectedProducts, setSelectedProducts] = useState<SelectedProductItem[]>([]);

  // Şəkillər və Media
  const [mediaItems, setMediaItems] = useState<BasketMediaItem[]>([]);
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaType, setNewMediaType] = useState<'image' | 'video'>('image');

  const [formSource, setFormSource] = useState<{ basket: Basket | null; open: boolean } | null>(null);
  if (formSource?.basket !== basket || formSource?.open !== open) {
    setFormSource({ basket, open });
    if (basket && Object.keys(basket).length > 1) {
      setFormData({
        ...basket,
        name: basket.name || '',
        slug: basket.slug || '',
        tagline: basket.tagline || '',
        description: basket.description || '',
        type: basket.type || 'custom',
        origin: basket.origin || 'Gədəbəy',
        stock: Number(basket.stock ?? 20),
        discount: Number(basket.discount || 0),
        isActive: basket.isActive !== undefined ? Boolean(basket.isActive) : true,
        archived: Boolean(basket.archived),


      });

      setVariants(
        basket.variants?.length ? basket.variants.map(toFormVariant) : [emptyFormVariant()]
      );

      setSelectedProducts(
        (basket.products || []).map((p: BasketProductComposition, idx: number) => ({
          id: p.id || `comp-${idx}`,
          productId: p.productId,
          productVariantId: p.productVariantId || null,
          basketVariantId: p.basketVariantId || null,
          quantity: parseFloat(String(p.quantity || '1')) || 1,
          unit: p.unit || 'ədəd',
          displayOrder: idx,
          highlight: Boolean(p.highlight),
        }))
      );

      setMediaItems(
        (basket.media || []).map((m: BasketMedia, idx: number) => ({
          id: m.id || `med-${idx}`,
          type: (m.type === 'video' ? 'video' : 'image') as 'image' | 'video',
          url: m.url,
          altText: m.altText || '',
          displayOrder: idx,
        }))
      );
    } else {
      setFormData({
        name: '',
        slug: '',
        tagline: 'Dağların təbii səhər yeməyi',
        description: '',
        type: 'custom',
        servings: '2-4 nəfərlik',
        unit: 'səbət',
        origin: 'Gədəbəy',
        freshness: 'Gündəlik təzə',
        bestseller: false,
        trending: false,
        new: true,
        stock: 20,
        discount: 0,
        isActive: true,
        archived: false,





      });
      setVariants([
        {
          ...emptyFormVariant(),
          variant: 'standard',
          price: '55.00',
          stock: 0,
          contents: ['Gədəbəy Dağ Balı (500q)', 'Motal Pendiri (400q)', 'Kənd Kərə Yağı (300q)'],
          extras: ['Xüsusi Hədiyyəlik Qutu'],
        },
      ]);
      setSelectedProducts([]);
      setMediaItems([]);
    }
    setError('');
    setActiveTab('general');
    setFormTouched(false);
  }

  // Artıq seçilmiş məhsul ID-lərinin toplusu
  const selectedProductIdsSet = useMemo(
    () => new Set(selectedProducts.map((p) => p.productId)),
    [selectedProducts]
  );

  // Dərin Maliyyə Təhlili
  const marginMetrics = useMemo(
    () => calculateComprehensiveMargin(formData, selectedProducts, variants, products),
    [formData, selectedProducts, variants, products]
  );

  // ─── Tərkib Əməliyyatları ──────────────────────────────────────────────
  const handleAddProduct = useCallback(
    (productId: string, variantId: string | null, quantity: number, unit: string) => {
      setSelectedProducts((prev) => [
        ...prev,
        {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId,
          productVariantId: variantId,
          quantity,
          unit,
          displayOrder: prev.length,
        },
      ]);
      setFormTouched(true);
    },
    []
  );

  const handleRemoveProduct = useCallback((idx: number) => {
    setSelectedProducts((prev) => prev.filter((_, i) => i !== idx));
    setFormTouched(true);
  }, []);

  const handleUpdateProductQty = useCallback((idx: number, delta: number) => {
    setSelectedProducts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, quantity: Math.min(100, Math.min(100, Math.max(1, item.quantity + delta))) } : item))
    );
    setFormTouched(true);
  }, []);

  const handleUpdateProductVariant = useCallback((idx: number, vId: string | null) => {
    setSelectedProducts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, productVariantId: vId, unit: products.find(p => p.id === item.productId)?.variants?.find(v => v.id === vId)?.unit ?? item.unit } : item))
    );
    setFormTouched(true);
  }, [products]);

  // Each package uses its own composition and an explicit gross margin target.
  const handleAutoCalculatePrices = useCallback(() => {
    if (marginMetrics.variantMargins.some(v => !v.complete || v.cost <= 0)) {
      toast.error('Hər paket üçün məhsul variantı və maya dəyəri daxil edin. Naməlum xərclə avtomatik qiymət hesablanmır.');
      return;
    }
    const targets = { econom: 0.15, standard: 0.30, premium: 0.40 };
    setVariants(prev => prev.map(v => {
      const cost = marginMetrics.variantMargins.find(metric => metric.id === v.id)?.cost ?? 0;
      return { ...v, price: (cost / (1 - targets[v.variant])).toFixed(2) };
    }));
    setFormTouched(true);
    toast.success('Qiymətlər paketlərin öz tərkibinə əsasən hesablandı: 15% / 30% / 40% ümumi marja.');
  }, [marginMetrics.variantMargins]);

  // ─── Şablon Seçimi ─────────────────────────────────────────────────────
  const handleApplyTemplate = useCallback((template: TableTemplate) => {
    const config = template.config || {};
    const tProducts = config.products || [];

    setSelectedProducts(
      tProducts.map((tp, idx: number) => ({
        id: `tpl-${Date.now()}-${idx}`,
        productId: tp.productId,
        productVariantId: tp.productVariantId || null,
        quantity: Number(tp.quantity) || 1,
        unit: tp.unit || 'ədəd',
        displayOrder: idx,
      }))
    );

    setFormData((prev) => ({
      ...prev,
      name: template.name,
      description: template.description || prev.description,
      type: template.type || prev.type,
    }));

    if (template.basePrice) {
      setVariants([
        {
          ...(variants.find(v => v.variant === 'standard') ?? emptyFormVariant()),
          variant: 'standard',
          price: String(template.basePrice),
          stock: 0,
          contents: config.defaultContents || [],
          extras: config.defaultExtras || [],
        },
      ]);
    }

    setFormTouched(true);
    toast.success(`"${template.name}" şablonu səbətə tətbiq edildi`);
  }, [variants]);

  // ─── Media Əməliyyatları ───────────────────────────────────────────────
  const addMedia = (url: string, type: 'image' | 'video', altText: string) => {
    const parsed = basketMediaUrlSchema.safeParse(url);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return false;
    }
    if (mediaItems.some(item => item.url === parsed.data)) {
      toast.error('Bu media artıq əlavə edilib');
      return false;
    }
    const id = browserUuid();
    setMediaItems(previous => [...previous, { id, type, url: parsed.data, altText, displayOrder: previous.length }]);
    setFormTouched(true);
    return true;
  };

  const handleAddMedia = () => {
    if (addMedia(newMediaUrl, newMediaType, formData.name || 'Səbət şəkli')) setNewMediaUrl('');
  };

  // ─── Yadda Saxlama (Submit) ────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!formData.name?.trim()) {
      toast.error('Səbətin adı mütləq daxil edilməlidir');
      setActiveTab('general');
      return;
    }

    savingRef.current = true;
    setLoading(true);
    setError('');

    try {
      const preparedVariants = variants.map((v) => ({
        id: v.id || undefined,
        variant: v.variant,
        price: v.price,
        updatedAt: v.updatedAt,
        originalPrice: v.originalPrice ? String(v.originalPrice) : null,
        stock: Number(v.stock) || 0,
        gift: v.gift || null,
        contents: (v.contents || []).map((c: string | { content?: string }) => (typeof c === 'string' ? c : c.content ?? '')),
        extras: (v.extras || []).map((e: string | { extra?: string }) => (typeof e === 'string' ? e : e.extra ?? '')),
      }));

      const validatedVariants = basketVariantsWriteSchema.safeParse(preparedVariants);
      if (!validatedVariants.success) {
        setActiveTab('variants');
        throw new Error(validatedVariants.error.issues.map(issue => issue.message).join('; '));
      }
      const preparedProducts = selectedProducts.map((p, idx) => ({
        productId: p.productId,
        productVariantId: p.productVariantId || null,
        basketVariantId: p.basketVariantId || null,
        quantity: String(p.quantity),
        unit: p.unit || 'ədəd',
        displayOrder: idx,
        highlight: Boolean(p.highlight),
      }));

      const preparedMedia = mediaItems.map((m, idx) => ({
        type: m.type,
        url: m.url,
        altText: m.altText || formData.name,
        displayOrder: idx,
      }));

      await onSave({
        ...formData,
        variants: validatedVariants.data as unknown as Basket['variants'],
        products: preparedProducts as unknown as Basket['products'],
        media: preparedMedia as unknown as Basket['media'],
      });

      toast.success('Kənd səbəti uğurla yadda saxlanıldı!');
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Yadda saxlanılarkən xəta baş verdi';
      setError(message);
      toast.error(message);
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          className="flex h-[94vh] w-full max-w-6xl flex-col rounded-[2.5rem] bg-ui-surface shadow-2xl border border-[#E8DFC8] overflow-hidden"
        >
          {/* ─── Modal Başlığı (Kənd Səbəti Hissiyyatı) ─── */}
          <div className="flex items-center justify-between px-6 py-4.5 border-b border-[#E8DFC8] bg-[#FAF7F2]">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-green-700 text-white shadow-md shadow-emerald-700/20">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                  {basket?.id ? 'Kənd Səbətini Redaktə Et' : 'Yeni Tematik Kənd Səbəti Yarat'}
                </h2>
                <p className="text-[11px] font-bold text-emerald-800">
                  {formData.name || 'Ad təyin edilməyib'} • {formData.type?.toUpperCase()}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {formTouched && (
                <span className="hidden sm:inline-flex text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-100/80 px-2.5 py-1 rounded-full">
                  Dəyişikliklər var
                </span>
              )}
              <button
                type="button"
                onClick={handleRequestClose}
                disabled={loading}
                aria-label="Redaktoru bağla"
                className="rounded-full p-2 text-slate-400 hover:bg-slate-200 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="basket-editor-summary"><span><Box size={15} /><strong>{selectedProducts.length}</strong> kataloq məhsulu</span><span><Layers size={15} /><strong>{variants.length}</strong> paket variantı</span><span>Əsas paketin tərkib dəyəri <strong>{marginMetrics.compositionTotalSale.toFixed(2)} ₼</strong></span></div>
          {/* ─── Tab Menyu ─── */}
          <div className="flex border-b border-[#E8DFC8] px-6 gap-2 bg-[#FAF7F2] overflow-x-auto no-scrollbar text-xs font-black">
            {[
              { key: 'general', label: '1. Əsas Parametrlər', icon: Tag },
              { key: 'products', label: `2. Tərkib Məhsulları (${selectedProducts.length})`, icon: Box },
              { key: 'variants', label: `3. Paket Variantları (${variants.length})`, icon: Layers },
              { key: 'media', label: `4. Şəkillər (${mediaItems.length})`, icon: ImageIcon },
              { key: 'analytics', label: '5. Maya Dəyəri & Marja', icon: TrendingUp },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key as ModalTabKey)}
                className={`flex items-center gap-2 py-3 px-3.5 border-b-2 transition whitespace-nowrap ${
                  activeTab === tab.key
                    ? 'border-emerald-700 text-emerald-900'
                    : 'border-transparent text-slate-400 hover:text-slate-700'
                }`}
              >
                <tab.icon className="w-4 h-4" /> {tab.label}
              </button>
            ))}
          </div>

          {/* ─── Əsas Korpus (Form + Canlı Önizləmə) ─── */}
          <div className="flex-1 flex overflow-hidden">
            <form ref={formRef} onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
              {error && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" /> {error}
                </div>
              )}

              {/* ─── 1. GENERAL TAB ─── */}
              {activeTab === 'general' && (
                <div className="space-y-5 animate-in fade-in duration-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider block mb-1.5">
                        Səbətin Rəsmi Adı *
                      </label>
                      <Input
                        value={formData.name || ''}
                        onChange={(val) => {
                          setFormData((p) => {
                            const next = { ...p, name: val };
                            // Slug boşdursa və ya əvvəlki adı avtomatik izləyibsə — yenidən yarat
                            const auto = slugifyAz(val);
                            if (!p.slug?.trim() || p.slug === slugifyAz(p.name ?? '')) {
                              next.slug = auto;
                            }
                            return next;
                          });
                          setFormTouched(true);
                        }}
                        placeholder="Məsələn: Gəncə Sübh Bərəkəti Səbəti"
                        required
                      />
                      <p className="mt-1 text-[10px] text-slate-400">Slug adından avtomatik yaradılır — əl ilə dəyişə bilərsiniz.</p>
                    </div>

                    <div>
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider block mb-1.5">
                        URL Slug
                      </label>
                      <Input
                        value={formData.slug || ''}
                        onChange={(val) => {
                          setFormData((p) => ({ ...p, slug: slugifyAz(val) || val }));
                          setFormTouched(true);
                        }}
                        placeholder="gence-subh-bereketi"
                      />
                      {!formData.slug?.trim() && formData.name?.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormData((p) => ({ ...p, slug: slugifyAz(p.name ?? '') }));
                            setFormTouched(true);
                          }}
                          className="mt-1 text-[10px] font-bold text-emerald-700 hover:underline"
                        >
                          Adından slug yarat →
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider block mb-1.5">
                        Səbət Növü (Regional / Özəl)
                      </label>
                      <select
                        value={formData.type || 'gence'}
                        onChange={(e) => {
                          setFormData((p) => ({ ...p, type: e.target.value as Basket['type'] }));
                          setFormTouched(true);
                        }}
                        className="w-full rounded-ui border border-ui-line p-2.5 text-xs font-bold bg-ui-surface text-ui-ink outline-none"
                      >
                        <option value="gence">🌅 Gəncə Səhər</option>
                        <option value="gedebey">🏔 Gədəbəy Dağ</option>
                        <option value="sheki">🏛 Şəki Şirniyyat & Süd</option>
                        <option value="lenkaran">🌊 Lənkəran Çay & Sitrus</option>
                        <option value="ramazan">🌙 Ramazan Bərəkəti</option>
                        <option value="custom">✨ Xüsusi Yığım</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider block mb-1.5">
                        Cəlbedici Şüar (Tagline)
                      </label>
                      <Input
                        value={formData.tagline || ''}
                        onChange={(val) => {
                          setFormData((p) => ({ ...p, tagline: val }));
                          setFormTouched(true);
                        }}
                        placeholder="Məsələn: 2200m yüksəklikdən, Murov dağlarının təmiz havası ilə"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider block mb-1.5">
                        Geniş Təsvir & Süfrə Hekayəsi
                      </label>
                      <Textarea
                        value={formData.description || ''}
                        onChange={(e) => {
                          setFormData((p) => ({ ...p, description: e.target.value }));
                          setFormTouched(true);
                        }}
                        rows={3}
                        placeholder="Səbətə daxil olan balın, motalın xüsusiyyətlərini və ailəvi istifadə tövsiyələrini yazın..."
                        required
                      />
                    </div>

                    <div>
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider block mb-1.5">
                        Mənşə Rayonu
                      </label>
                      <Input
                        value={formData.origin || ''}
                        onChange={(val) => {
                          setFormData((p) => ({ ...p, origin: val }));
                          setFormTouched(true);
                        }}
                        placeholder="Gədəbəy (Çaldaş kəndi)"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider block mb-1.5">
                        Təravət Müddəti
                      </label>
                      <Input
                        value={formData.freshness || ''}
                        onChange={(val) => {
                          setFormData((p) => ({ ...p, freshness: val }));
                          setFormTouched(true);
                        }}
                        placeholder="7-10 gün (Soyuducuda)"
                      />
                    </div>
                  </div>

                  {/* Status və Nişanlar */}
                  <div className="pt-2">
                    <label className="text-xs font-black text-slate-700 uppercase tracking-wider block mb-2">
                      Vitrin Nişanları və Təşviq
                    </label>
                    <div className="flex flex-wrap gap-2.5">
                      {[
                        { key: 'isActive', label: 'Satışda Aktiv', color: 'emerald' },
                        { key: 'bestseller', label: 'Bestseller', color: 'amber' },
                        { key: 'trending', label: 'Trend Səbət', color: 'purple' },
                        { key: 'new', label: 'Yeni Məhsul', color: 'blue' },
                        { key: 'isSeasonal', label: 'Mövsümi Səbət', color: 'orange' },
                      ].map((flag) => (
                        <label
                          key={flag.key}
                          className="flex items-center gap-2 px-3.5 py-2 rounded-ui border border-ui-line bg-ui-surface text-xs font-bold text-ui-ink cursor-pointer hover:border-emerald-300 transition"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean((formData as Record<string, unknown>)[flag.key])}
                            onChange={(e) => {
                              setFormData((p) => ({ ...p, [flag.key]: e.target.checked }));
                              setFormTouched(true);
                            }}
                            className="w-4 h-4 accent-emerald-600 rounded"
                          />
                          {flag.label}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ─── 2. PRODUCTS (COMPOSITION) TAB ─── */}
              {activeTab === 'products' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Şablonlardan Sürətli Yükləmə */}
                  {templates && templates.length > 0 && (!basket || Object.keys(basket).length <= 1) && (
                    <div className="p-4 rounded-3xl bg-amber-50/70 border border-amber-200/80 space-y-2">
                      <p className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                        <Gift className="w-4 h-4 text-amber-700" /> Hazır Kənd Şablonlarından Seçin
                      </p>
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {templates.map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => handleApplyTemplate(tpl)}
                            className="shrink-0 px-3 py-1.5 rounded-ui-sm bg-ui-surface border border-amber-200 text-xs font-bold text-amber-900 hover:bg-amber-100 transition shadow-xs"
                          >
                            + {tpl.name} ({tpl.basePrice} ₼)
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Kataloqdan Real Məhsul Seçicisi */}
                  <ProductCatalogSelector
                    products={products}
                    categories={categories}
                    onAddProduct={handleAddProduct}
                    alreadySelectedIds={selectedProductIdsSet}
                  />

                  {/* Səbət Tərkibinin İdarəsi və Sıralaması */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Box className="w-4 h-4 text-emerald-700" /> Səbətə Daxil Edilmiş Məhsullar ({selectedProducts.length})
                      </h4>
                      {selectedProducts.length > 0 && (
                        <Button
                          type="button"
                          variant="soft"
                          size="sm"
                          onClick={handleAutoCalculatePrices}
                          className="text-xs text-emerald-800 font-bold"
                        >
                          <DollarSign className="w-3.5 h-3.5 mr-1" /> Maya Dəyərinə Görə Qiymət Təyin Et
                        </Button>
                      )}
                    </div>

                    <SelectedCompositionList
                      items={selectedProducts}
                      variants={variants}
                      onUpdateScope={(idx, id) => { setSelectedProducts(rows => rows.map((row, i) => i === idx ? { ...row, basketVariantId: id } : row)); setFormTouched(true); }}
                      products={products}
                      onRemove={handleRemoveProduct}
                      onUpdateQty={handleUpdateProductQty}
                      onUpdateVariant={handleUpdateProductVariant}
                      onReorder={(newOrder) => {
                        setSelectedProducts(newOrder);
                        setFormTouched(true);
                      }}
                      onToggleHighlight={(idx) => {
                        setSelectedProducts(rows => rows.map((row, i) => i === idx ? { ...row, highlight: !row.highlight } : row));
                        setFormTouched(true);
                      }}
                    />
                  </div>
                </div>
              )}

              {/* ─── 3. VARIANTS TAB ─── */}
              {activeTab === 'variants' && (
                <div className="space-y-5 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                        Paket Variantları (Econom, Standard, Premium)
                      </h3>
                      <p className="text-xs text-slate-500">Hər paket üçün fərqli qiymət, xüsusi bonus və təsvir təyin edin</p>
                    </div>
                    {variants.length < 3 && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          const used = new Set(variants.map((v) => v.variant));
                          const candidate = (['econom', 'standard', 'premium'] as const).find((t) => !used.has(t));
                          if (candidate) {
                            setVariants((p) => [...p, { ...emptyFormVariant(), variant: candidate, price: '45.00' }]);
                            setFormTouched(true);
                          }
                        }}
                        className="text-xs"
                      >
                        <Plus className="w-4 h-4 mr-1" /> Yeni Paket Əlavə Et
                      </Button>
                    )}
                  </div>

                  <div className="space-y-4">
                    {variants.map((v, idx) => (
                      <div
                        key={v._key || idx}
                        className="p-5 rounded-3xl border-2 border-[#EBE3D5] bg-[#FAF8F5] space-y-4 shadow-xs"
                      >
                        <div className="flex items-center justify-between border-b border-[#EBE3D5] pb-3">
                          <span className="font-black text-xs uppercase px-3 py-1 rounded-xl bg-emerald-100 text-emerald-900">
                            Paket: {v.variant}
                          </span>
                          {variants.length < 3 && <button type="button" className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-emerald-800" onClick={() => {
                            const next = (['econom', 'standard', 'premium'] as const).find(kind => !variants.some(row => row.variant === kind));
                            if (!next) return;
                            const draft = emptyFormVariant();
                            setVariants(rows => [...rows, { ...v, id: draft.id, _key: draft._key, updatedAt: undefined, variant: next, stock: v.stock ?? 0, contents: [...v.contents], extras: [...v.extras] }]);
                            setFormTouched(true);
                          }}>Paketin nüsxəsi</button>}
                          {variants.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setVariants((p) => p.filter((_, i) => i !== idx));
                                setSelectedProducts(rows => rows.filter(row => row.basketVariantId !== v.id));
                                setFormTouched(true);
                              }}
                              className="text-slate-400 hover:text-rose-500"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="text-[11px] font-bold text-slate-600 block mb-1">Satış Qiyməti (AZN) *</label>
                            <DecimalInput
                              value={v.price}
                              onValueChange={(val) => {
                                const copy = variants.map(row => ({ ...row }));
                                copy[idx].price = val;
                                setVariants(copy);
                                setFormTouched(true);
                              }}
                              required
                            />
                            {/* Canlı marja göstəricisi */}
                            {(() => {
                              const metric = marginMetrics.variantMargins.find((x) => x.id === v.id);
                              const p = Number(v.price) || 0;
                              if (!metric || !metric.complete || p <= 0) return null;
                              const liveMargin = ((p - metric.cost) / p) * 100;
                              return (
                                <p className={`mt-1 text-[10px] font-black ${liveMargin >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                                  Maya {metric.cost.toFixed(2)} ₼ · Marja {liveMargin.toFixed(1)}%
                                  {liveMargin < 0 && ' — ZİYAN!'}
                                </p>
                              );
                            })()}
                            {/* Sürətli marja düymələri — paket üzrə maya dəyərindən */}
                            <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                              {([15, 30, 40] as const).map((m) => {
                                const metric = marginMetrics.variantMargins.find((x) => x.id === v.id);
                                const price = metric?.cost ? (metric.cost / (1 - m / 100)).toFixed(2) : null;
                                return (
                                  <button
                                    key={m}
                                    type="button"
                                    disabled={!price}
                                    title={price ? `${metric?.cost?.toFixed(2)} ₼ maya ilə ${m}% marja` : 'Maya dəyəri natamamdır'}
                                    onClick={() => {
                                      if (!price) return;
                                      const copy = variants.map(row => ({ ...row }));
                                      copy[idx].price = price;
                                      setVariants(copy);
                                      setFormTouched(true);
                                    }}
                                    className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-black text-emerald-800 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                                  >
                                    {m}%
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <label className="text-[11px] font-bold text-slate-600 block mb-1">Əvvəlki Qiymət (Endirim üçün)</label>
                            <DecimalInput
                              allowEmpty
                              value={v.originalPrice || ''}
                              onValueChange={(val) => {
                                const copy = variants.map(row => ({ ...row }));
                                copy[idx].originalPrice = val;
                                setVariants(copy);
                                setFormTouched(true);
                              }}
                              placeholder={v.price ? `${(Number(v.price) * 1.25).toFixed(2)} (≈25% qalxım)` : 'Məs: 70.00'}
                            />
                          </div>

                          <div>
                            <label className="text-[11px] font-bold text-slate-600 block mb-1">Stok Miqdarı</label>
                            <DecimalInput
                              integer
                              value={v.stock}
                              onValueChange={(val) => {
                                const copy = variants.map(row => ({ ...row }));
                                copy[idx].stock = Number(val);
                                setVariants(copy);
                                setFormTouched(true);
                              }}
                            />
                            <p className="mt-1 text-[10px] font-semibold text-slate-400">
                              {Number(v.stock) > 0 ? `Anbarda ${v.stock} paket` : '0 = storefront-da “tükənib” görünür'}
                            </p>
                          </div>
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-slate-600 block mb-1">Hədiyyəlik Bonus</label>
                          <Input
                            value={v.gift || ''}
                            onChange={(val) => {
                              const copy = variants.map(row => ({ ...row }));
                              copy[idx].gift = val;
                              setVariants(copy);
                              setFormTouched(true);
                            }}
                            placeholder="Məs: 1 gil bal qabı hədiyyə"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-slate-600 block mb-1">
                            Səbətin Məzmun Mətni (Hər sətrə bir məhsul)
                          </label>
                          <textarea
                            value={(v.contents || []).join('\n')}
                            onChange={(e) => {
                              const copy = variants.map(row => ({ ...row }));
                              copy[idx].contents = e.target.value.split('\n').filter((s) => s.trim());
                              setVariants(copy);
                              setFormTouched(true);
                            }}
                            rows={3}
                            className="w-full rounded-ui border border-ui-line p-2.5 text-xs outline-none bg-ui-surface font-medium"
                            placeholder="Gədəbəy Dağ Balı (500q)&#10;Qoyun Pendiri (400q)&#10;Kənd Kərə Yağı (300q)"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ─── 4. MEDIA TAB ─── */}
              {activeTab === 'media' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  <div className="p-4 rounded-3xl bg-[#FAF8F5] border border-[#E8DFC8] space-y-3">
                    <h4 className="text-xs font-black uppercase text-slate-800">Media URL Əlavə Et</h4>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newMediaUrl}
                        onChange={(e) => setNewMediaUrl(e.target.value)}
                        placeholder="https://images.unsplash.com/photo-..."
                        className="flex-1 px-3.5 py-2 rounded-ui border border-ui-line text-xs outline-none bg-ui-surface font-semibold"
                      />
                      <select
                        value={newMediaType}
                        onChange={(e) => setNewMediaType(e.target.value as 'image' | 'video')}
                        className="px-3 py-2 rounded-ui border border-ui-line text-xs font-bold bg-ui-surface"
                      >
                        <option value="image">Şəkil</option>
                        <option value="video">Video</option>
                      </select>
                      <Button type="button" size="sm" onClick={handleAddMedia}>
                        Əlavə et
                      </Button>
                    </div>
                  </div>

                  <YaylaqPhotoPicker allowedCategories={['basket', 'table']}
                    onSelect={photo => addMedia(photo.src, 'image', photo.label)} />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {mediaItems.map((m, idx) => (
                      <div key={m.id || idx} className="relative aspect-square rounded-ui overflow-hidden border border-ui-line group bg-ui-tint">
                        {m.type === 'image' ? (
                          <StorefrontImage src={m.url} alt={m.altText || ''} fill sizes="(max-width: 640px) 50vw, 200px" className="object-cover" />
                        ) : (
                          <video src={m.url} preload="none" controls className="h-full w-full object-cover" />
                        )}
                        {idx === 0 && <span className="absolute bottom-2 left-2 rounded-ui-sm bg-ui-brand px-2 py-1 text-xs text-ui-on-brand">Üz qabığı</span>}
                        {idx > 0 && m.type === 'image' && <button type="button"
                          onClick={() => {
                            setMediaItems(previous => [previous[idx], ...previous.filter((_, index) => index !== idx)]);
                            setFormTouched(true);
                          }}
                          className="absolute bottom-1 left-1 rounded-ui-sm bg-ui-surface px-2 py-2 text-xs font-semibold text-ui-ink">Üz qabığı et</button>}
                        <button
                          type="button"
                          onClick={() => { setMediaItems((prev) => prev.filter((_, i) => i !== idx)); setFormTouched(true); }}
                          aria-label="Medianı çıxar"
                          className="absolute top-1 right-1 grid size-11 place-items-center rounded-full bg-rose-600 text-white shadow"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ─── 5. ANALYTICS & MARGIN TAB ─── */}
              {activeTab === 'analytics' && (
                <div className="space-y-5 animate-in fade-in duration-200">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-4 rounded-ui-lg bg-ui-tint border border-ui-line">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Cəmi Maya Dəyəri</span>
                      <span className="text-xl font-black text-slate-800">
                        {marginMetrics.compositionTotalCost.toFixed(2)} AZN
                      </span>
                    </div>

                    <div className="p-4 rounded-ui-lg bg-ui-tint border border-ui-line">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Pərakəndə Satış Dəyəri</span>
                      <span className="text-xl font-black text-emerald-800">
                        {marginMetrics.compositionTotalSale.toFixed(2)} AZN
                      </span>
                    </div>

                    <div className="p-4 rounded-ui-lg bg-ui-tint border border-ui-line">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Əsas paketin ümumi mənfəəti</span>
                      <span className="text-xl font-black text-emerald-700">
                        {marginMetrics.primaryVariantMargin.complete ? `${marginMetrics.primaryVariantMargin.profit.toFixed(2)} AZN` : 'Xərc natamamdır'}
                      </span>
                    </div>

                    <div className="p-4 rounded-ui-lg bg-ui-tint border border-ui-line">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Əsas paketin ümumi marjası</span>
                      <span className="text-xl font-black text-amber-700">
                        {marginMetrics.primaryVariantMargin.complete ? `${marginMetrics.primaryVariantMargin.marginPercent.toFixed(1)}%` : 'Hesablanmır'}
                      </span>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-ui border border-ui-line bg-ui-surface">
                    <table className="w-full text-left text-xs">
                      <caption className="px-4 py-3 text-left font-bold text-slate-800">Paket üzrə maliyyə göstəriciləri · qablaşdırma və əməliyyat xərcləri daxil deyil</caption>
                      <thead className="bg-slate-50 text-slate-500"><tr><th className="p-3">Paket</th><th className="p-3">Satış</th><th className="p-3">Tərkibin mayası</th><th className="p-3">Ümumi marja</th></tr></thead>
                      <tbody>{marginMetrics.variantMargins.map(metric => <tr key={metric.id} className="border-t border-slate-100"><th className="p-3">{({ econom: 'Ekonom', standard: 'Standart', premium: 'Premium' })[metric.variant]}</th><td className="p-3">{metric.price.toFixed(2)} ₼</td><td className="p-3">{metric.complete ? `${metric.cost.toFixed(2)} ₼` : 'Natamam'}</td><td className={`p-3 ${metric.profit < 0 ? 'text-red-700' : 'text-emerald-700'}`}>{metric.complete ? `${metric.marginPercent.toFixed(1)}%` : '—'}</td></tr>)}</tbody>
                    </table>
                  </div>

                  <div className="p-4 rounded-ui-lg bg-ui-surface border border-ui-line space-y-2 text-xs">
                    <p className="font-bold text-slate-800">Logistika Məlumatı</p>
                    <p className="text-slate-500">
                      Seçilmiş məhsullarda qeyd olunan ümumi çəki: <strong>{marginMetrics.totalCalculatedWeight.toFixed(2)} kq</strong>
                    </p>
                    <p className="text-slate-500">
                      Tövsiyə olunan bağlama ölçüsü: <strong>Orta Həsir Kənd Səbəti (35x25 sm)</strong>
                    </p>
                  </div>
                </div>
              )}
            </form>

            {/* ─── Sağ Qat: Canlı Səbət Önizləməsi ─── */}
            <div className="w-80 border-l border-[#E8DFC8] bg-[#FAF7F2] p-5 overflow-y-auto hidden lg:block shrink-0">
              <BasketPreview
                basket={formData}
                variants={variants}
                selectedProducts={selectedProducts}
                products={products}
              />
            </div>
          </div>

          {/* ─── Footer Düymələri ─── */}
          <div className="flex items-center justify-between border-t border-[#E8DFC8] px-6 py-4 bg-[#FAF7F2]">
            <p className="text-xs text-slate-400 font-medium">
              {formTouched ? 'Dəyişikliklər qeydə alınıb' : 'Bütün məlumatlar sinxronlaşdırılıb'}
            </p>
            <div className="flex items-center gap-3">
              <Button type="button" variant="ghost" onClick={handleRequestClose} disabled={loading}>
                Ləğv et
              </Button>
              <Button
                type="submit"
                onClick={handleSubmit}
                disabled={loading}
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-black px-6 rounded-2xl shadow-lg shadow-emerald-700/20"
              >
                <Save className="w-4 h-4 mr-1.5" />
                {loading ? 'Saxlanılır...' : 'Səbəti Saxla'}
              </Button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}