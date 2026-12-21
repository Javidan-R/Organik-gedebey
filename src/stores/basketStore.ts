// src/stores/basketStore.ts
'use client';

import { customBasketQuote } from '@/lib/commerce/custom-quote';
import type { Product } from '@/types/products';
import type { CatalogBuilderDraft } from '@/lib/commerce/basket-builder-draft';
import type { Basket } from '@/types/basket';
import { create } from 'zustand';
import { recordBasketEvent } from '@/lib/activity/basket-events';
import { persist, createJSONStorage } from 'zustand/middleware';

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
  ) => void;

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
  if (!raw.basketId || !raw.variantId) return null;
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
    cartItemId: typeof raw.cartItemId === 'string' && raw.cartItemId
      ? raw.cartItemId
      : makeCartItemId(String(raw.basketId), String(raw.variantId)),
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
    stock: Math.max(0, Number(raw.stock) || 0),
    contents,
    extras,
    contentCount: contents.length,
    customConfig:
      raw.customConfig && typeof raw.customConfig === 'object'
        ? raw.customConfig as BasketCustomConfig
        : undefined,
    addedAt: typeof raw.addedAt === 'number' ? raw.addedAt : Date.now(),
  };
}

// ═══════════════════════════════════════════════════════════════════
// 🏪 STORE
// ═══════════════════════════════════════════════════════════════════
export const useBasketStore = create<BasketStore>()(
  persist(
    (set, get) => ({
      items: [],
      builderDraft: null,
      // ─── ADD ITEM ───────────────────────────────────────────────
     // src/stores/basketStore.ts
// addItem içində DÜZƏLİŞ

addItem: (rawItem) => {
  const sanitized = sanitizeItem({
    ...rawItem,
    quantity: rawItem.quantity ?? 1,
    cartItemId: makeCartItemId(rawItem.basketId, rawItem.variantId),
    addedAt: Date.now(),
  });

  if (!sanitized || sanitized.stock < 1) {
    console.warn('[basketStore] Invalid item rejected');
    return;
  }

  sanitized.quantity = Math.min(sanitized.quantity, sanitized.stock);
  const previous = get().items.find(i => i.basketId === sanitized.basketId && i.variantId === sanitized.variantId)?.quantity ?? 0;
  set((state) => {
    const existing = state.items.find(
      (i) =>
        i.basketId === sanitized.basketId &&
        i.variantId === sanitized.variantId
    );

    if (existing) {
      return {
        items: state.items.map((i) =>
          i.basketId === sanitized.basketId &&
          i.variantId === sanitized.variantId
            ? {
                ...i,
                ...sanitized,
                quantity: Math.min(100, sanitized.stock, i.quantity + sanitized.quantity),
                customConfig: sanitized.customConfig || i.customConfig,
              }
            : i
        ),
      };
    }

    return {
      items: [...state.items, sanitized],
    };
  });
  const current = get().items.find(i => i.basketId === sanitized.basketId && i.variantId === sanitized.variantId)?.quantity ?? 0;
  if (current > previous) recordBasketEvent(sanitized.basketId, 'add_to_cart');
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
        if (!Number.isFinite(quantity) || !Number.isInteger(quantity)) return;
        if (quantity <= 0) {
          get().removeItem(basketId, variantId);
          return;
        }
        set((state) => ({
          items: state.items.map((i) =>
            i.basketId === basketId && i.variantId === variantId
              ? { ...i, quantity: Math.min(100, i.stock, Math.max(1, quantity)) }
              : i
          ),
        }));
      },

      incrementItem: (basketId, variantId) => {
        set((state) => ({
          items: state.items.map((i) =>
            i.basketId === basketId && i.variantId === variantId
              ? { ...i, quantity: Math.min(100, i.stock, i.quantity + 1) }
              : i
          ),
        }));
      },

      decrementItem: (basketId, variantId) => {
        const item = get().getItem(basketId, variantId);
        if (!item) return;
        if (item.quantity <= 1) {
          get().removeItem(basketId, variantId);
          return;
        }
        set((state) => ({
          items: state.items.map((i) =>
            i.basketId === basketId && i.variantId === variantId
              ? { ...i, quantity: i.quantity - 1 }
              : i
          ),
        }));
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

      refreshCatalogItems: (catalog, products = []) => set(state => ({
        items: state.items.map(item => {
          if (item.basketId.startsWith('custom-')) {
            const quote = customBasketQuote(item.customConfig, products);
            return quote ? { ...item, ...quote } : { ...item, stock: 0 };
          }
          const basket = catalog.find(b => b.id === item.basketId);
          const variant = basket?.variants?.find(v => v.id === item.variantId);
          if (!basket || !variant) return { ...item, stock: 0 };
          const price = Number(variant.price);
          if (!Number.isFinite(price) || price < 0) return { ...item, stock: 0 };
          return { ...item, price, stock: variant.stock ?? 0, basketName: basket.name, variantName: variant.variant };
        }),
      })),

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
          const stored = localStorage.getItem('yaylaq-basket-store');
          if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed.state?.items) {
              const sanitizedItems = parsed.state.items
                .map(sanitizeItem)
                .filter((x: BasketCartItem | null): x is BasketCartItem => x !== null);
              set({ items: sanitizedItems });
            }
          }
        } catch (e) {
          console.error('[basketStore] Sync error:', e);
        }
      },

      sanitize: () => {
        set((state) => ({
          items: state.items
            .map(sanitizeItem)
            .filter((x: BasketCartItem | null): x is BasketCartItem => x !== null),
        }));
      },
    }),

    {
      name: 'yaylaq-basket-store',
      storage: createJSONStorage(() => {
        if (typeof window !== 'undefined') return window.localStorage;
        return {
          getItem: () => null,
          setItem: () => {},
          removeItem: () => {},
        };
      }),

      // 🔄 Persist yalnız `items` sahəsini saxla
      partialize: (state) => ({ items: state.items, builderDraft: state.builderDraft }),

      // 🔄 MIGRATION: köhnə data düzəlt
      version: 2,
      migrate: persistedState => {
        if (!persistedState || typeof persistedState !== 'object') {
          return { items: [], builderDraft: null };
        }
        const { items, builderDraft } = persistedState as Partial<
          Pick<BasketStore, 'items' | 'builderDraft'>
        >;
        return {
          items: Array.isArray(items)
            ? items.map(sanitizeItem).filter(item => item !== null)
            : [],
          builderDraft: builderDraft ?? null,
        };
      },

      // 🔄 Rehydrate olduqdan sonra hər şeyi təmizlə
      onRehydrateStorage: () => {
        return (state) => {
          if (!state) return;
          try {
            const cleanItems = state.items
              .map(sanitizeItem)
              .filter((x: BasketCartItem | null): x is BasketCartItem => x !== null);

            if (cleanItems.length !== state.items.length) {
              console.log(
                `[basketStore] Fixed ${state.items.length - cleanItems.length} corrupted items`
              );
              state.items = cleanItems;
            }
            state.items = cleanItems;
          } catch (e) {
            console.error('[basketStore] Rehydrate error:', e);
          }
        };
      },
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
    totalPrice: items.reduce((sum, i) => sum + i.price * i.quantity, 0),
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