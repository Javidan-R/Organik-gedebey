'use client';
import { freeDeliveryPromotion } from '@/lib/storefront/promotions';
import { yaylaqBrandText } from '@/lib/storefront-contact';
import type { DeliveryAddress } from '@/lib/commerce/delivery';
import { productOffer, remainingPackQuantity, mergeProductSnapshots } from '@/lib/commerce/product-offer';
// src/lib/store.ts
// ────────────────────────────────────────────────────────────────────────────
// Yaylaq — Mərkəzi Zustand Store
//
// Bu fayl tətbiqin bütün client-side state-ini idarə edir:
//   • Məhsullar, kateqoriyalar, sifarişlər
//   • Səbət, seçilmişlər, bildirişlər
//   • Chat, kuponlar, xərclər, admin UI
//   • Real-time SSE/WebSocket sinxronizasiya
//   • localStorage persistence + təhlükəsizlik validasiyası
//
// Arxitektura qərarları:
//   1. safeSet — hər state dəyişikliyində həssas data filtri
//   2. Fail-closed auth — token yox, DB həqiqət mənbəyidir
//   3. Optimistic UI — səbət dərhal yenilənir, server arxa planda
//   4. Partialize — yalnız zəruri sahələr localStorage-a yazılır
//   5. Version migration — gələcək sxem dəyişiklikləri üçün hazır
// ────────────────────────────────────────────────────────────────────────────



import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import { logger } from './logger';
import {
  sanitizeStoreData,
  containsSensitiveDataFast,
  validateStoreData,
  STORE_SCHEMAS,
} from './security/storeSecurity';
import type {
  Variant,
  Review,
  Category,
  CartItem,
  ChatMessage,
  Notification,
  StorefrontConfig,
  ID,
  User,
  Coupon,
  Expense,
  AdminUIState,
} from './types';
import {
  finalPrice as calcFinalPrice,
  variantFinalPrice as calcVariantFinalPrice,
  kpis,
  isDiscountActive as calcIsDiscountActive,
  productTotalStock as calcProductTotalStock,
  minPrice,
  avgRating,
  productDisplayPrice,
  abcSplit,
  priceTrend,
  lowStockProducts,
} from './calc';
import type { Product } from '@/types/products';
import type { Order, OrderStatus } from '@/types/orders';

// ════════════════════════════════════════════════════════════════════════════
// BÖLMƏ 1: Utility Funksiyalar
// ════════════════════════════════════════════════════════════════════════════

/**
 * Kriptoqrafik təhlükəsiz ID generator.
 * `crypto.randomUUID` mövcud olduqda ondan istifadə edir (RFC 4122 v4),
 * əks halda fallback olaraq timestamp + random istifadə edir.
 */
export function cryptoId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** @deprecated `cryptoId` istifadə edin — bu alias geriyə uyğunluq üçündür. */
export function cryptoIdSafe(): string {
  return cryptoId();
}

// ─── Slug generation ───────────────────────────────────────────────────────
// Azərbaycan hərflərini ASCII-ə çevirən xəritə.
// Bu, SEO-dostu URL-lər yaradır: "Alma Şirəsi" → "alma-siresi"
const AZERBAIJANI_CHAR_MAP: Readonly<Record<string, string>> = Object.freeze({
  ə: 'e', Ə: 'e',
  ö: 'o', Ö: 'o',
  ü: 'u', Ü: 'u',
  ğ: 'g', Ğ: 'g',
  ç: 'c', Ç: 'c',
  ş: 's', Ş: 's',
  ı: 'i', İ: 'i',
});

/**
 * Mətn sətrini URL-friendly slug-a çevirir.
 * Azərbaycan hərflərini transliterasiya edir, xüsusi simvolları silir.
 */
export function slugifyProductSlug(input: string): string {
  if (!input || typeof input !== 'string') return 'product';

  const normalized = input
    .trim()
    .split('')
    .map((ch) => AZERBAIJANI_CHAR_MAP[ch] ?? ch)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized || 'product';
}

/**
 * Slug-un unikal olduğunu təmin edir.
 * Konflikt olduqda `-2`, `-3` və s. əlavə edir.
 * `selfId` — yeniləmə halında özünü istisna etmək üçün.
 */
function ensureUniqueSlug(
  baseSlug: string,
  products: readonly Product[],
  selfId?: ID,
): string {
  const base = baseSlug || 'product';
  let slug = base;
  let counter = 2;

  while (
    products.some(
      (p) => p.slug === slug && (selfId ? p.id !== selfId : true),
    )
  ) {
    slug = `${base}-${counter++}`;
    // Sonsuz loop qarşısını al
    if (counter > 10_000) {
      slug = `${base}-${cryptoId().slice(0, 8)}`;
      break;
    }
  }

  return slug;
}

// ─── Order date normalizer ─────────────────────────────────────────────────
/**
 * Sifariş tarixlərini Date obyektinə çevirir (API-dan string gəlir).
 * Analytics funksiyaları Date obyekti tələb edir.
 */
type NormalizedOrder = Order & {
  createdAt: Date;
  updatedAt: Date;
  cancelledAt: Date | null;
};
function normalizeOrderDates(order: Order): NormalizedOrder {
  const createdAt = new Date(order.createdAt as string | Date)
  const updatedAt = order.updatedAt
    ? new Date(order.updatedAt as string | Date)
    : new Date()
  const cancelledAt = order.cancelledAt
    ? new Date(order.cancelledAt as string | Date)
    : null

  return Object.assign({}, order, {
    createdAt,
    updatedAt,
    cancelledAt,
  }) as NormalizedOrder
}

// ─── Variant normalizer ────────────────────────────────────────────────────
/**
 * API-dan gələn variant məlumatlarını normallaşdırır.
 * Bütün rəqəmsal sahələrin Number tipində olduğunu təmin edir.
 */
function formatVariants(
  variants: readonly Variant[] | undefined | null,
): Variant[] {
  if (!Array.isArray(variants)) return [];

  return variants.map((v) => ({
    ...v,
    price: Number(v.price) || 0,
    stock: Number(v.stock) || 0,
    costPrice: v.costPrice != null ? Number(v.costPrice) : 0,
    arrivalCost: v.arrivalCost != null ? Number(v.arrivalCost) : 0,
    minStock: v.minStock != null ? Number(v.minStock) : 10,
  }));
}

/**
 * Məhsul record-unun ortaq normalizasiyası — price/stock/basePrice/variants.
 * setProducts və addProduct bu məntiqi təkrarlayırdı (DRY pozulması).
 */
function normalizeProductFields(p: Product) {
  const variants = formatVariants(p.variants);
  const defaultVariant = variants.find((v) => v.isDefault) || variants[0];
  const parsedBase = typeof p.basePrice === 'string' ? parseFloat(p.basePrice) : p.basePrice;
  const price = p.price ?? defaultVariant?.price ?? parsedBase ?? 0;
  const stock =
    p.stock !== undefined && p.stock !== null
      ? p.stock
      : variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
  return {
    variants,
    price,
    stock,
    /** decimal string-dən number-ə — undefined qala bilər (caller fallback seçir) */
    basePrice: parsedBase,
  };
}

// ════════════════════════════════════════════════════════════════════════════
// BÖLMƏ 2: Tip Təyinatları
// ════════════════════════════════════════════════════════════════════════════

/** Real-time sinxronizasiya event tipi. */
export type StoreEvent = {
  readonly id: string;
  readonly type: 'order' | 'stock' | 'product' | 'system' | 'cart';
  readonly message: string;
  readonly createdAt: string;
  readonly meta?: Record<string, unknown>;
};

/** Storefront konfiqurasiyası — genişləndirilmiş versiya. */
type ExtendedStorefrontConfig = StorefrontConfig & {
  locale: string;
  vatRate: number;
  contactEmail: string;
};

/** Dashboard xülasə tipi. */
type DashboardSummary = {
  totalRevenue: number;
  ordersToday: number;
  avgOrderValue: number;
  lowStockCount: number;
  productsOnSaleCount: number;
};

/**
 * Tətbiqin tam state tipi.
 * Bütün state sahələri + bütün action funksiyaları burada.
 */
export type AppState = {
  // ─── State sahələri ─────────────────────────────────────────────────
  storefrontConfig: ExtendedStorefrontConfig;
  categories: Category[];
  products: Product[];
  orders: Order[];
  cart: CartItem[];
  favorites: ID[];
  chat: ChatMessage[];
  notifications: Notification[];
  users: User[];
  coupons: Coupon[];
  expenses: Expense[];
  adminUIState: AdminUIState;
  events: StoreEvent[];
  _hasHydrated: boolean;

  // ─── Lifecycle ──────────────────────────────────────────────────────
  markHydrated: () => void;
  fetchInitialData: () => Promise<void>;

  // ─── Real-time sync ─────────────────────────────────────────────────
  startRealtimeSync: () => void;
  stopRealtimeSync: () => void;

  // ─── Data setters ───────────────────────────────────────────────────
  setProducts: (products: Product[]) => void;
  upsertProducts: (products: Product[]) => void;
  setCategories: (categories: Category[]) => void;
  setOrders: (orders: Order[]) => void;

  // ─── Product getters ────────────────────────────────────────────────
  getProductById: (id: ID) => Product | undefined;
  getProductIds: () => ID[];
  getProductName: (id: ID) => string;
  getProductPrice: (id: ID, variantId?: ID) => number;
  getProductStock: (id: ID, variantId?: ID) => number;
  getProductRating: (id: ID) => number;

  // ─── Price / discount helpers ───────────────────────────────────────
  cartTotal: () => number;
  productPriceNow: (p: Product, v?: Variant) => number;
  productRatingAvg: (p: Product) => number;
  isDiscountActive: (p: Product) => boolean;
  productTotalStock: (p: Product) => number;
  finalPrice: (p: Product, v?: Variant) => number;
  variantFinalPrice: (p: Product, v: Variant) => number;

  // ─── Filters / searches ─────────────────────────────────────────────
  productBySlug: (slug: string) => Product | undefined;
  productsByCategorySlug: (slug: string) => Product[];
  productsOnSale: () => Product[];
  productsFeatured: () => Product[];
  productsFilterSearch: (
    query: string,
    categoryId: string,
    sort: string,
  ) => Product[];

  // ─── Coupon ─────────────────────────────────────────────────────────
  couponIsValid: (code: string, total: number) => Coupon | undefined;
  addCoupon: (coupon: Omit<Coupon, 'id'>) => void;
  updateCoupon: (coupon: Coupon) => void;
  deleteCoupon: (id: ID) => void;

  // ─── Cart ───────────────────────────────────────────────────────────
  cartItemCount: () => number;
  cartLineCount: () => number;
  addToCart: (pid: ID, vid?: ID, qty?: number, snapshot?: Product) => number;
  removeFromCart: (pid: ID, vid?: ID) => void;
  updateCartItemQty: (pid: ID, vid: ID | undefined, qty: number) => void;
  removeCartItem: (pid: ID, vid: ID | undefined) => void;
  clearCart: () => void;

  // ─── Orders ─────────────────────────────────────────────────────────
  placeOrder: (o: Order, deliveryAddress: DeliveryAddress) => Promise<Order>;
  updateOrderStatus: (id: ID, status: OrderStatus) => void;
  cancelOrder: (id: ID, reason?: string) => void;
  assignDelivery: (orderId: ID, courierId: ID) => void;
  recentOrders: (limit?: number) => Order[];
  dailySalesTotal: (isoDate: string) => number;

  // ─── Categories ─────────────────────────────────────────────────────
  addCategory: (c: Category) => void;
  updateCategory: (c: Category) => void;
  deleteCategory: (id: ID) => void;
  archiveCategory: (id: ID) => void;
  unarchiveCategory: (id: ID) => void;

  // ─── Products (admin) ───────────────────────────────────────────────
  addProduct: (p: Product) => void;
  updateProduct: (p: Product) => void;
  deleteProduct: (id: ID) => void;
  archiveProduct: (id: ID) => void;
  unarchiveProduct: (id: ID) => void;
  toggleProductArchived: (id: ID, archive: boolean) => void;
  updateProductTags: (id: ID, tags: string[]) => void;
  updateProductAttributes: (id: ID, attributes: Product['attributes']) => void;
  updateProductImageAltText: (id: ID, url: string, alt: string) => void;

  // ─── Reviews ────────────────────────────────────────────────────────
  submitReview: (r: Review) => void;
  approveReview: (pid: ID, rid: ID) => void;
  unapproveReview: (pid: ID, rid: ID) => void;
  deleteReview: (pid: ID, rid: ID) => void;

  // ─── Stock & expenses ───────────────────────────────────────────────
  adjustStock: (productId: ID, delta: number, variantId?: ID) => void;
  adjustMinStock: (productId: ID, minStock: number) => void;
  addExpense: (expense: Omit<Expense, 'id'>) => void;
  removeExpense: (id: ID) => void;

  // ─── Favorites ──────────────────────────────────────────────────────
  toggleFavorite: (pid: ID) => void;
  isFavorite: (pid: ID) => boolean;

  // ─── Notifications ──────────────────────────────────────────────────
  notify: (payload: Omit<Notification, 'id' | 'createdAt' | 'read'>) => void;
  markNotificationRead: (id: ID) => void;
  markAllNotificationsRead: () => void;
  notificationsUnreadCount: () => number;

  // ─── Chat ───────────────────────────────────────────────────────────
  sendChat: (m: ChatMessage) => void;

  // ─── Analytics ──────────────────────────────────────────────────────
  analytics: () => ReturnType<typeof kpis>;
  kpis: (orders: Order[], products: Product[]) => ReturnType<typeof kpis>;
  lowStockAlerts: (limit?: number) => Product[];
  topSellingProducts: (limit?: number) => Product[];
  dashboardSummary: () => DashboardSummary;

  // ─── Config & UI ────────────────────────────────────────────────────
  updateStorefrontConfig: (config: Partial<ExtendedStorefrontConfig>) => void;
  setLocale: (locale: string) => void;
  setAdminUIState: (state: Partial<AdminUIState>) => void;
  updateAdminUIState: (state: Partial<AdminUIState>) => void;

  // ─── Events ─────────────────────────────────────────────────────────
  logEvent: (
    payload: Omit<StoreEvent, 'id' | 'createdAt'> & { createdAt?: string },
  ) => void;
};

// ════════════════════════════════════════════════════════════════════════════
// BÖLMƏ 3: Real-time sinxronizasiya (modul səviyyəsində)
// ════════════════════════════════════════════════════════════════════════════
// Bu dəyişənlər modul səviyyəsindədir — React lifecycle-dan asılı deyil,
// komponent unmount olsa da bağlantı qalır (tək instance pattern).

let eventSource: EventSource | null = null;
let ws: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

function clearReconnectTimer(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

// ════════════════════════════════════════════════════════════════════════════
// BÖLMƏ 4: İlkin Konfiqurasiya
// ════════════════════════════════════════════════════════════════════════════

const initialStorefrontConfig: ExtendedStorefrontConfig = {
  primaryColor: '#16a34a',
  storeName: 'Yaylaq',
  currency: 'AZN',
  locale: 'az-AZ',
  vatRate: 0.18,
  contactEmail: 'info@yaylaq.az',
  contactPhone: '+994773676021',
  logoUrl: '',
  siteTitle: 'Yaylaq',
  siteDescription: 'Təbii kənd məhsulları',
  fontFamily: '',
  heroTitle: 'Təbii məhsullar bir klik uzağınızda',
  heroSubtitle: 'Bal, pendir və kənd nemətləri gündəlik süfrəniz üçün.',
  heroButtonText: 'Sifariş et',
  heroButtonLink: '/products',
  heroImageUrl: '',
  heroSliderTitle: 'Mövsümün ən təzə məhsulları',
  heroSlides: [],
  heroSubtitleHighlight: '',
  heroSecondaryText: '',
  heroSecondaryLink: '',
  topBannerText: freeDeliveryPromotion,
  topBannerLink: '/products',
  topBannerEnabled: true,
  heroTableEnabled: true,
  heroSliderEnabled: true,
  heroTimelineEnabled: true,
  heroLiveActivityEnabled: true,
  heroWeatherEnabled: true,
  stats: [],
  headerBanners: [],
  headerTopBar: {
    tagline: 'Gədəbəy & Gəncə ailə təsərrüfatları',
    location: 'Özü götürmə & Çatdırılma',
    hours: 'Hər gün 09:00 - 21:00',
  },
  footerAboutText: 'Təbii kənd məhsulları bir klik uzağınızda.',
  footerCopyright: '© 2024 Yaylaq. Bütün hüquqlar qorunur.',
  footerQuickLinks: [],
  socialWhatsapp: '+994773676021',
  trustBadges: [
    { icon: '🌿', title: 'Kənd nemətləri', description: 'Bal, süd məhsulları və ərzaq seçimləri' },
    { icon: '🚚', title: 'Sürətli Çatdırılma', description: 'Gündəlik çatdırılma' },
    { icon: '✅', title: 'Keyfiyyət Təminatı', description: 'Təzə və sağlam' },
  ],
};

const initialAdminUIState: AdminUIState = {
  sidebarOpen: true,
  theme: 'light',
  lastVisited: new Date().toISOString(),
};

// ─── Storage adapter ───────────────────────────────────────────────────────
// SSR-də localStorage yoxdur — no-op fallback qaytarırıq.
const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

// ════════════════════════════════════════════════════════════════════════════
// BÖLMƏ 5: Zustand Store
// ════════════════════════════════════════════════════════════════════════════

const STORE_NAME = 'yaylaq-store-v2';
const STORE_VERSION = 3;

// Snapshot nəticəsini input referanslarına görə memoize edirik —
// partialize hər set()-də çağırılır; məhsul/kart ref-ləri dəyişməyibsə
// 100+ məhsulun filter+clone işi təkrarlanmır.
let snapshotCache: { products: Product[]; cart: CartItem[]; result: Product[] } | null = null;

function cartProductSnapshots(products: Product[], cart: CartItem[]) {
  if (snapshotCache && snapshotCache.products === products && snapshotCache.cart === cart) {
    return snapshotCache.result;
  }
  let result: Product[] = [];
  if (cart.length) {
    const ids = new Set(cart.filter(line => line && typeof line.productId === 'string').map(line => line.productId));
    result = products.filter(product => product && ids.has(product.id)).map(product => {
      const snapshot = { ...product };
      delete snapshot.costPrice;
      delete snapshot.supplier;
      if (snapshot.variants) snapshot.variants = snapshot.variants.map(variant => {
        const pack = { ...variant };
        delete pack.costPrice;
        delete pack.arrivalCost;
        delete pack.sku;
        return pack;
      });
      return snapshot;
    });
  }
  snapshotCache = { products, cart, result };
  return result;
}

const browserStorage: StateStorage = {
  getItem: name => { try { return window.localStorage.getItem(name); } catch { return null; } },
  setItem: (name, value) => { try { window.localStorage.setItem(name, value); } catch { /* In-memory cart remains available. */ } },
  removeItem: name => { try { window.localStorage.removeItem(name); } catch { /* Storage may be unavailable. */ } },
};

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      // ─────────────────────────────────────────────────────────────────
      // safeSet: hər state dəyişikliyində həssas data filtrini tətbiq edir
      // ─────────────────────────────────────────────────────────────────
      // Zustand-ın `set` funksiyası iki formada çağırıla bilər:
      //   1. set(object)          — birbaşa birləşdirmə
      //   2. set(updaterFn)       — əvvəlki state-dən asılı dəyişiklik
      // safeSet hər iki formanı dəstəkləyir və həssas sahələri təmizləyir.
      const safeSet = (
        partial:
          | Partial<AppState>
          | ((state: AppState) => Partial<AppState>),
      ): void => {
        const runSanitize = (value: Partial<AppState>): Partial<AppState> => {
          if (
            value &&
            typeof value === 'object' &&
            containsSensitiveDataFast(value as Record<string, unknown>)
          ) {
            logger.warn(
              '[Store Security] Həssas data aşkarlandı, təmizlənir',
            );
            return sanitizeStoreData(
              value as Record<string, unknown>,
            ) as Partial<AppState>;
          }
          return value;
        };

        if (typeof partial === 'function') {
          set((state) => runSanitize(partial(state)));
        } else {
          set(runSanitize(partial));
        }
      };

      // ─────────────────────────────────────────────────────────────────
      // State + Actions
      // ─────────────────────────────────────────────────────────────────
      return {
        // ─── İlkin state ───────────────────────────────────────────────
        storefrontConfig: initialStorefrontConfig,
        categories: [],
        products: [],
        orders: [],
        cart: [],
        favorites: [],
        chat: [],
        notifications: [],
        users: [],
        coupons: [],
        expenses: [],
        adminUIState: initialAdminUIState,
        events: [],
        _hasHydrated: false,

        markHydrated: () => set({ _hasHydrated: true }),

        // ─── Data fetchers ─────────────────────────────────────────────
        fetchInitialData: async () => {
          if (typeof window === 'undefined') return;
          try {
            const response = await fetch('/api/products?limit=100', { cache: 'no-store' });
            if (!response.ok) throw new Error(`Kataloq xətası: ${response.status}`);
            const data = await response.json() as { products: Product[]; categories: Category[] };
            get().upsertProducts(data.products);
            get().setCategories(data.categories);
          } catch (error) {
            logger.error('[Store] İlkin data yüklənmədi', { error });
          }
        },

        // ─── Real-time sync ────────────────────────────────────────────
        startRealtimeSync: () => {
          if (typeof window === 'undefined') return;

          // Əvvəlki bağlantını təmizlə
          get().stopRealtimeSync();

          const useWebSocket =
            process.env.NEXT_PUBLIC_REALTIME_USE_WS === 'true';
          const sseUrl = process.env.NEXT_PUBLIC_SSE_URL || '/api/sse';
          const wsUrl = process.env.NEXT_PUBLIC_WS_URL || '';

          const scheduleReconnect = () => {
            clearReconnectTimer();
            reconnectTimer = setTimeout(() => get().startRealtimeSync(), 5000);
          };

          if (useWebSocket) {
            // ─── WebSocket rejimi ──────────────────────────────────────
            try {
              ws = new WebSocket(wsUrl);
            } catch (err) {
              logger.error('[WS] Bağlantı yaradıla bilmədi', {
                error: String(err),
              });
              scheduleReconnect();
              return;
            }

            ws.onopen = () => {
              if (process.env.NODE_ENV === 'development') {
                logger.debug('[WS] Realtime bağlantı quruldu');
              }
              ws?.send(JSON.stringify({ type: 'request-full-sync' }));
            };

            ws.onmessage = (event) => {
              try {
                const data = JSON.parse(event.data) as {
                  type: string;
                  products?: Product[];
                  categories?: Category[];
                  orders?: Order[];
                  product?: Product;
                  id?: string;
                  productId?: string;
                  delta?: number;
                  variantId?: string;
                  status?: OrderStatus;
                  category?: Category;
                };

                switch (data.type) {
                  case 'full-sync':
                    if (data.products) get().upsertProducts(data.products);
                    if (data.categories) get().setCategories(data.categories);
                    if (data.orders) get().setOrders(data.orders);
                    break;
                  case 'product-updated':
                    if (data.product) get().updateProduct(data.product);
                    break;
                  case 'product-created':
                    if (data.product) get().addProduct(data.product);
                    break;
                  case 'product-deleted':
                    if (data.id) get().deleteProduct(data.id);
                    break;
                  case 'stock-changed':
                    if (data.productId)
                      get().adjustStock(
                        data.productId,
                        data.delta ?? 0,
                        data.variantId,
                      );
                    break;
                  case 'order-status-changed':
                    if (data.id && data.status)
                      get().updateOrderStatus(data.id, data.status);
                    break;
                  case 'category-updated':
                    if (data.category) get().updateCategory(data.category);
                    break;
                }
              } catch (err) {
                logger.error('[WS] Mesaj parse xətası', { error: String(err) });
              }
            };

            ws.onerror = () => {
              ws?.close();
              ws = null;
              scheduleReconnect();
            };

            ws.onclose = () => {
              ws = null;
              scheduleReconnect();
            };
          } else {
            // ─── SSE rejimi (default) ──────────────────────────────────
            try {
              eventSource = new EventSource(sseUrl);
            } catch (err) {
              logger.error('[SSE] Bağlantı yaradıla bilmədi', {
                error: String(err),
              });
              scheduleReconnect();
              return;
            }

            eventSource.onopen = () => {
              if (process.env.NODE_ENV === 'development') {
                logger.debug('[SSE] Realtime bağlantı quruldu');
              }
            };

            eventSource.onerror = () => {
              eventSource?.close();
              eventSource = null;
              scheduleReconnect();
            };

            eventSource.addEventListener('full-sync', (e: MessageEvent) => {
              try {
                const { products, categories, orders } = JSON.parse(e.data);
                if (products) get().setProducts(products);
                if (categories) get().setCategories(categories);
                if (orders) get().setOrders(orders);
              } catch (err) {
                logger.error('[SSE] full-sync parse xətası', {
                  error: String(err),
                });
              }
            });

            eventSource.addEventListener(
              'product-updated',
              (e: MessageEvent) => {
                try {
                  get().updateProduct(JSON.parse(e.data));
                } catch (err) {
                  logger.error('[SSE] product-updated xətası', {
                    error: String(err),
                  });
                }
              },
            );

            eventSource.addEventListener(
              'product-created',
              (e: MessageEvent) => {
                try {
                  get().addProduct(JSON.parse(e.data));
                } catch (err) {
                  logger.error('[SSE] product-created xətası', {
                    error: String(err),
                  });
                }
              },
            );

            eventSource.addEventListener(
              'product-deleted',
              (e: MessageEvent) => {
                try {
                  const { id } = JSON.parse(e.data);
                  get().deleteProduct(id);
                } catch (err) {
                  logger.error('[SSE] product-deleted xətası', {
                    error: String(err),
                  });
                }
              },
            );

            eventSource.addEventListener('stock-changed', (e: MessageEvent) => {
              try {
                const { productId, delta, variantId } = JSON.parse(e.data);
                get().adjustStock(productId, delta, variantId);
              } catch (err) {
                logger.error('[SSE] stock-changed xətası', {
                  error: String(err),
                });
              }
            });

            eventSource.addEventListener(
              'order-status-changed',
              (e: MessageEvent) => {
                try {
                  const { id, status } = JSON.parse(e.data);
                  get().updateOrderStatus(id, status);
                } catch (err) {
                  logger.error('[SSE] order-status-changed xətası', {
                    error: String(err),
                  });
                }
              },
            );

            eventSource.addEventListener(
              'category-updated',
              (e: MessageEvent) => {
                try {
                  get().updateCategory(JSON.parse(e.data));
                } catch (err) {
                  logger.error('[SSE] category-updated xətası', {
                    error: String(err),
                  });
                }
              },
            );
          }
        },

        stopRealtimeSync: () => {
          clearReconnectTimer();
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          if (ws) {
            ws.close();
            ws = null;
          }
        },

        // ─── Data setters (normalizasiya ilə) ──────────────────────────
        setProducts: (products) => {
          const normalized = products.map((p) => {
            const { variants, price, stock, basePrice } = normalizeProductFields(p);
            return {
              ...p,
              price,
              stock,
              basePrice: basePrice ?? 0,
              variants,
              archived: Boolean(p.archived),
              isFeatured: Boolean(p.isFeatured),
              isNewArrival: Boolean(p.isNewArrival),
              isOrganic: Boolean(p.isOrganic),
            };
          });

          safeSet({ products: normalized });
        },

        upsertProducts: (incoming) => get().setProducts(mergeProductSnapshots(get().products, incoming)),

        setCategories: (categories) => {
          if (Array.isArray(categories)) safeSet({ categories });
        },
        setOrders: (orders) => safeSet({ orders }),

        // ─── Product getters ───────────────────────────────────────────
        getProductById: (id) => get().products.find((p) => p.id === id),
        getProductIds: () => get().products.map((p) => p.id),
        getProductName: (id) =>
          get().products.find((p) => p.id === id)?.name ?? '',

        getProductPrice: (id, variantId) => {
          const p = get().products.find((p) => p.id === id);
          if (!p) return 0;
          const v = variantId
            ? p.variants?.find((vv: { id: string }) => vv.id === variantId)
            : p.variants?.[0];
          return get().productPriceNow(p, v);
        },

        getProductStock: (id, variantId) => {
          const p = get().products.find((p) => p.id === id);
          if (!p) return 0;
          if (variantId) {
            return p.variants?.find((v: { id: string; stock: number }) => v.id === variantId)?.stock ?? 0;
          }
          return get().productTotalStock(p);
        },

        getProductRating: (id) => {
          const p = get().products.find((p) => p.id === id);
          return p ? get().productRatingAvg(p) : 0;
        },

        // ─── Price helpers ─────────────────────────────────────────────
        cartTotal: () =>
          get().cart.reduce((sum: number, item: { productId: string; variantId?: string; qty?: number }) => {
            const p = get().products.find((x) => x.id === item.productId);
            const v = item.variantId
              ? p?.variants?.find((vv: { id: string }) => vv.id === item.variantId)
              : p?.variants?.[0];
            if (!p || (!v && p.variants?.length)) return sum;

            const basePrice = v?.price ?? p.price ?? 0;
            const final = calcFinalPrice(
              basePrice,
              calcIsDiscountActive(p) ? p.discountType : null,
              p.discountValue,
            );
            return sum + final * (item.qty || 1);
          }, 0),

        productPriceNow: (p, v) => {
          const base = v?.price ?? p.variants?.[0]?.price ?? p.price ?? 0;
          return calcFinalPrice(base, calcIsDiscountActive(p) ? p.discountType : null, p.discountValue);
        },

        productRatingAvg: (p) => avgRating(p),
        isDiscountActive: (p) => calcIsDiscountActive(p),
        productTotalStock: (p) => calcProductTotalStock(p),

        finalPrice: (p, v) => {
          const base = v?.price ?? p.variants?.[0]?.price ?? p.price ?? 0;
          return calcFinalPrice(base, calcIsDiscountActive(p) ? p.discountType : null, p.discountValue);
        },
        variantFinalPrice: (p, v) => calcVariantFinalPrice(p, v),

        // ─── Filters ───────────────────────────────────────────────────
        productBySlug: (slug) => {
          const target = slugifyProductSlug(slug);
          return get().products.find(
            (p) => p.slug && slugifyProductSlug(p.slug) === target,
          );
        },

        productsByCategorySlug: (slug) => {
          const category = get().categories.find((c) => c.slug === slug);
          if (!category) return [];
          return get().products.filter(
            (p) => p.categoryId === category.id && !p.archived,
          );
        },

        productsOnSale: () =>
          get().products.filter(
            (p) => !p.archived && calcIsDiscountActive(p),
          ),

        productsFeatured: () =>
          get().products.filter(
            (p) => !p.archived && (p.isFeatured || p.featured),
          ),

        productsFilterSearch: (query, categoryId, sort) => {
          const q = query.trim().toLowerCase();
          let filtered = get().products.filter((p) => {
            if (p.archived) return false;
            if (!q) return true;

            const inName = p.name.toLowerCase().includes(q);
            const inTags = (p.tags || []).some((t: string) =>
              t.toLowerCase().includes(q),
            );
            const inDesc = p.description?.toLowerCase().includes(q) ?? false;
            return inName || inTags || inDesc;
          });

          if (categoryId) {
            filtered = filtered.filter((p) => p.categoryId === categoryId);
          }

          if (!sort) return filtered;

          const sorted = [...filtered];
          switch (sort) {
            case 'price_asc':
              sorted.sort(
                (a, b) => productDisplayPrice(a) - productDisplayPrice(b),
              );
              break;
            case 'price_desc':
              sorted.sort(
                (a, b) => productDisplayPrice(b) - productDisplayPrice(a),
              );
              break;
            case 'rating':
              sorted.sort((a, b) => avgRating(b) - avgRating(a));
              break;
            case 'newest':
              sorted.sort(
                (a, b) =>
                  new Date(b.createdAt).getTime() -
                  new Date(a.createdAt).getTime(),
              );
              break;
          }
          return sorted;
        },

        // ─── Coupon ────────────────────────────────────────────────────
        couponIsValid: (code, total) => {
          const now = new Date();
          const coupon = get()
            .coupons.filter((c) => c.isActive)
            .find((c) => c.code.toLowerCase() === code.trim().toLowerCase());

          if (!coupon) return undefined;
          if (new Date(coupon.expiresAt) < now) return undefined;
          if (coupon.minCartValue && total < coupon.minCartValue) {
            return undefined;
          }
          return coupon;
        },

        addCoupon: (coupon) =>
          set((s) => ({
            coupons: [
              { ...coupon, id: cryptoId(), isActive: true } as Coupon,
              ...s.coupons,
            ],
          })),

        updateCoupon: (coupon) =>
          set((s) => ({
            coupons: s.coupons.map((c) =>
              c.id === coupon.id ? coupon : c,
            ),
          })),

        deleteCoupon: (id) =>
          set((s) => ({
            coupons: s.coupons.filter((c) => c.id !== id),
          })),

        // ─── Cart ──────────────────────────────────────────────────────
        cartItemCount: () =>
          get().cart.reduce((sum, item) => sum + (item.qty || 0), 0),
        cartLineCount: () => get().cart.length,

        addToCart: (pid, vid, qty = 1, snapshot) => {
          let added = 0;
          set(state => {
            const cached = state.products.find(p => p.id === pid);
            const product = cached ?? (snapshot?.id === pid ? snapshot : undefined);
            if (!product || !Number.isSafeInteger(qty) || qty < 1) return state;
            const offer = productOffer(product, vid);
            if (!offer.available || !offer.variant) return state;
            const variantId = offer.variant.id;
            const existing = state.cart.find(c => c.productId === pid && c.variantId === variantId);
            if (!existing && state.cart.length >= 50) return state;
            added = Math.min(qty, remainingPackQuantity(offer.stock, existing?.qty ?? 0));
            if (!added) return state;
            return { products: cached ? state.products : [...state.products, product], cart: existing ? state.cart.map(c => c === existing ? { ...c, qty: c.qty + added } : c)
              : [...state.cart, { productId: pid, variantId, qty: added }] };
          });
          return added;
        },

        updateCartItemQty: (pid, vid, qty) =>
          set((s) => {
            const item = s.cart.find(
              (c) => c.productId === pid && c.variantId === vid,
            );
            if (!item || !Number.isSafeInteger(qty)) return s;
            if (qty <= 0) {
              return { cart: s.cart.filter((c) => c !== item) };
            }
            const product = s.products.find((p) => p.id === pid);
            // Продукт мог ещё не подгрузиться из API — не удаляем позицию вслепую.
            if (!product) {
              return { cart: s.cart.map((c) => (c === item ? { ...c, qty: Math.min(100, qty) } : c)) };
            }
            const variant = product.variants?.find((v) => v.id === vid);
            const stock = Number(variant?.stock ?? product.stock ?? 0);
            if (stock <= 0) {
              return { cart: s.cart.filter((c) => c !== item) };
            }
            return {
              cart: s.cart.map((c) => (c === item ? { ...c, qty: Math.min(100, stock, qty) } : c)),
            };
          }),

        removeCartItem: (pid, vid) =>
          set((s) => ({
            cart: s.cart.filter(
              (c) => !(c.productId === pid && c.variantId === vid),
            ),
          })),

        removeFromCart: (pid, vid) => get().removeCartItem(pid, vid),
        clearCart: () => set({ cart: [] }),

        // ─── Orders ────────────────────────────────────────────────────
        placeOrder: async (o: Order, deliveryAddress: DeliveryAddress): Promise<Order> => {
          const payload = {
            customerName: o.customerName,
            customerPhone: o.customerPhone,
            customerEmail: o.customerEmail,
            deliveryAddress,
            paymentMethod:
              o.paymentMethod === 'CARD'
                ? 'CARD'
                : 'CASH_ON_DELIVERY',
            status: 'PENDING',
            paymentStatus: 'UNPAID',
            items: o.items.map((item) => ({
              type: 'product',
              productId: item.productId,
              variantId: item.variantId || 'default',
              productName: item.productName,
              variantName: item.variantName || undefined,
              qty: item.qty,
              unit: item.unit || undefined,
              priceAtOrder: item.priceAtOrder,
              costAtOrder: item.costAtOrder || undefined,
              subtotal: item.subtotal,
            })),
            customerNotes: o.customerNotes,
            note: o.note,
            deliveryDate: o.deliveryDate,
            deliveryTimeSlot: o.deliveryTimeSlot,
          };

          let response: Response;
          try {
            response = await fetch('/api/orders', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify(payload),
            });
          } catch {
            throw new Error(
              'Şəbəkə xətası. Zəhmət olmasa yenidən cəhd edin.',
            );
          }

          if (!response.ok) {
            let errorMessage = 'Sifariş yaradılarkən xəta baş verdi';
            try {
              const errData = (await response.json()) as { error?: string };
              if (errData.error) errorMessage = errData.error;
            } catch {
              // JSON parse xətası — default mesaj istifadə et
            }
            throw new Error(errorMessage);
          }

          const data = (await response.json()) as { order: Order };
          const newOrder = data.order;

          set((s) => ({
            orders: [newOrder, ...s.orders],
            cart: [],
            notifications: [
              {
                id: cryptoId(),
                type: 'order',
                refId: newOrder.id,
                text: `Sifariş #${newOrder.orderNumber} yaradıldı`,
                createdAt: new Date().toISOString(),
                read: false,
              },
              ...s.notifications,
            ],
          }));

          return newOrder;
        },

        updateOrderStatus: (id, status) => {
          set((s) => ({
            orders: s.orders.map((o) =>
              o.id === id ? { ...o, status } : o,
            ),
          }));
        },

        cancelOrder: (id, reason) => {
          set((s) => ({
            orders: s.orders.map((o) =>
              o.id === id
                ? {
                    ...o,
                    status: 'CANCELLED' as OrderStatus,
                    cancelReason: reason,
                  }
                : o,
            ),
          }));
        },

        assignDelivery: (orderId, courierId) => {
          set((s) => ({
            orders: s.orders.map((o) =>
              o.id === orderId
                ? {
                    ...o,
                    courierId,
                    status: 'OUT_FOR_DELIVERY' as OrderStatus,
                  }
                : o,
            ),
          }));
        },

        recentOrders: (limit = 10) =>
          [...get().orders]
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime(),
            )
            .slice(0, limit),

        dailySalesTotal: (isoDate: string): number => {
          const target = new Date(isoDate).toDateString();
          return get()
            .orders.filter(
              (o) => new Date(o.createdAt).toDateString() === target,
            )
            .reduce((sum, o) => sum + Number(o.total || 0), 0);
        },

        // ─── Categories (admin) ────────────────────────────────────────
        addCategory: (c) =>
          safeSet((s) => ({ categories: [c, ...s.categories] })),

        updateCategory: (c) =>
          safeSet((s) => ({
            categories: s.categories.map((x) =>
              x.id === c.id ? { ...x, ...c } : x,
            ),
          })),

        deleteCategory: (id) =>
          safeSet((s) => ({
            categories: s.categories.filter((x) => x.id !== id),
          })),

        archiveCategory: (id) =>
          safeSet((s) => ({
            categories: s.categories.map((c) =>
              c.id === id ? { ...c, archived: true } : c,
            ),
          })),

        unarchiveCategory: (id) =>
          safeSet((s) => ({
            categories: s.categories.map((c) =>
              c.id === id ? { ...c, archived: false } : c,
            ),
          })),

        // ─── Products (admin) ──────────────────────────────────────────
        addProduct: (p) =>
          safeSet((s) => {
            const existing = s.products;
            const rawSlug = slugifyProductSlug(p.slug || p.name);
            const uniqueSlug = ensureUniqueSlug(rawSlug, existing, p.id);
            const { variants, price, stock, basePrice } = normalizeProductFields(p);

            const normalized: Product = {
              ...p,
              slug: uniqueSlug,
              price,
              stock,
              variants,
              basePrice: basePrice ?? price,
              reviews: p.reviews ?? [],
              minStock: p.minStock ?? 5,
              createdAt: p.createdAt ?? new Date().toISOString(),
              archived: Boolean(p.archived),
              isFeatured: Boolean(p.isFeatured),
              isNewArrival: Boolean(p.isNewArrival),
              isOrganic: Boolean(p.isOrganic),
            };

            return { products: [normalized, ...existing] };
          }),

        updateProduct: (p) =>
          set((s) => {
            const existing = s.products;
            const updated = existing.map((x) => {
              if (x.id !== p.id) return x;

              const merged = { ...x, ...p };
              const rawSlug = slugifyProductSlug(merged.slug || merged.name);
              merged.slug = ensureUniqueSlug(rawSlug, existing, merged.id);

              if (p.variants) {
                merged.variants = formatVariants(p.variants);
              }

              const variants = merged.variants || [];
              const defaultVariant =
                variants.find((v: { isDefault?: boolean }) => v.isDefault) || variants[0];

              merged.price =
                defaultVariant?.price ??
                (typeof merged.basePrice === 'string'
                  ? parseFloat(merged.basePrice)
                  : merged.basePrice) ??
                0;

              if (p.variants) {
                merged.stock = variants.reduce(
                  (sum: number, v: { stock?: number | string }) => sum + (Number(v.stock) || 0),
                  0,
                );
              }

              merged.basePrice =
                typeof merged.basePrice === 'string'
                  ? parseFloat(merged.basePrice)
                  : merged.basePrice ?? merged.price ?? 0;

              merged.archived = Boolean(merged.archived);
              merged.isFeatured = Boolean(merged.isFeatured);
              merged.isNewArrival = Boolean(merged.isNewArrival);
              merged.isOrganic = Boolean(merged.isOrganic);

              return merged;
            });

            return { products: updated };
          }),

        deleteProduct: (id) =>
          set((s) => ({
            products: s.products.filter((x) => x.id !== id),
          })),

        archiveProduct: (id) =>
          set((s) => ({
            products: s.products.map((p) =>
              p.id === id ? { ...p, archived: true } : p,
            ),
          })),

        unarchiveProduct: (id) =>
          set((s) => ({
            products: s.products.map((p) =>
              p.id === id ? { ...p, archived: false } : p,
            ),
          })),

        toggleProductArchived: (id, archive) =>
          set((s) => ({
            products: s.products.map((p) =>
              p.id === id ? { ...p, archived: archive } : p,
            ),
          })),

        updateProductTags: (id, tags) =>
          set((s) => ({
            products: s.products.map((p) =>
              p.id === id ? { ...p, tags } : p,
            ),
          })),

        updateProductAttributes: (id, attributes) =>
          set((s) => ({
            products: s.products.map((p) =>
              p.id === id ? { ...p, attributes } : p,
            ),
          })),

        updateProductImageAltText: (id: string, url: string, alt: string) =>
          set((s) => ({
            products: s.products.map((p) =>
              p.id === id
                ? {
                    ...p,
                    images: p.images.map((img: { url: string; alt?: string }) =>
                      img.url === url ? { ...img, alt } : img,
                    ),
                  }
                : p,
            ),
          })),

        // ─── Reviews ───────────────────────────────────────────────────
        submitReview: (r) =>
          set((s) => ({
            products: s.products.map((p) =>
              p.id === r.productId
                ? { ...p, reviews: [...(p.reviews || []), r] }
                : p,
            ),
            notifications: [
              {
                id: cryptoId(),
                type: 'review',
                refId: r.id,
                text: `Yeni rəy gözləyir: ${r.name}`,
                createdAt: new Date().toISOString(),
                read: false,
              },
              ...s.notifications,
            ],
          })),

        approveReview: (pid: string, rid: string) =>
          set((s) => ({
            products: s.products.map((p) =>
              p.id === pid
                ? {
                    ...p,
                    reviews: p.reviews?.map((r) =>
                      r.id === rid ? { ...r, approved: true } : r,
                    ),
                  }
                : p,
            ),
          })),

        unapproveReview: (pid: string, rid: string) =>
          set((s) => ({
            products: s.products.map((p) =>
              p.id === pid
                ? {
                    ...p,
                    reviews: p.reviews?.map((r) =>
                      r.id === rid ? { ...r, approved: false } : r,
                    ),
                  }
                : p,
            ),
          })),

        deleteReview: (pid: string, rid: string) =>
          set((s) => ({
            products: s.products.map((p) =>
              p.id === pid
                ? {
                    ...p,
                    reviews: p.reviews?.filter((r: { id: string }) => r.id !== rid),
                  }
                : p,
            ),
          })),

        // ─── Stock & expenses ──────────────────────────────────────────
        adjustStock: (productId, delta, variantId) =>
          set((s) => ({
            products: s.products.map((p) => {
              if (p.id !== productId) return p;

              // Variant var, amma variantId verilməyib — heç nə etmir
              if (!variantId && p.variants?.length) return p;

              if (variantId) {
                return {
                  ...p,
                  variants: (p.variants ?? []).map((v) =>
                    v.id === variantId
                      ? {
                          ...v,
                          stock: Math.max(
                            0,
                            Number(v.stock || 0) + delta,
                          ),
                        }
                      : v,
                  ),
                };
              }

              return {
                ...p,
                stock: Math.max(0, Number(p.stock || 0) + delta),
              };
            }),
          })),

        adjustMinStock: (productId, minStock) =>
          set((s) => ({
            products: s.products.map((p) =>
              p.id === productId
                ? { ...p, minStock: Math.max(0, minStock) }
                : p,
            ),
          })),

        addExpense: (expense) => {
          const full = { ...expense, id: cryptoId() } as Expense;
          set((s) => ({ expenses: [full, ...s.expenses] }));
        },

        removeExpense: (id) =>
          set((s) => ({
            expenses: s.expenses.filter((e) => e.id !== id),
          })),

        // ─── Favorites ─────────────────────────────────────────────────
        toggleFavorite: (pid) =>
          set((s) => ({
            favorites: s.favorites.includes(pid)
              ? s.favorites.filter((x) => x !== pid)
              : [pid, ...s.favorites],
          })),

        isFavorite: (pid) => get().favorites.includes(pid),

        // ─── Notifications ─────────────────────────────────────────────
        notify: (payload) =>
          set((s) => ({
            notifications: [
              {
                id: cryptoId(),
                createdAt: new Date().toISOString(),
                read: false,
                ...payload,
              },
              ...s.notifications,
            ],
          })),

        markNotificationRead: (id) =>
          set((s) => ({
            notifications: s.notifications.map((n) =>
              n.id === id ? { ...n, read: true } : n,
            ),
          })),

        markAllNotificationsRead: () =>
          set((s) => ({
            notifications: s.notifications.map((n) =>
              n.read ? n : { ...n, read: true },
            ),
          })),

        notificationsUnreadCount: () =>
          get().notifications.filter((n) => !n.read).length,

        // ─── Chat ──────────────────────────────────────────────────────
        sendChat: (m) =>
          set((s) => ({
            chat: [...s.chat, m],
            notifications: [
              {
                id: cryptoId(),
                type: 'chat',
                refId: m.id,
                text: `Chat: ${m.text.slice(0, 28)}…`,
                createdAt: new Date().toISOString(),
                read: false,
              },
              ...s.notifications,
            ],
          })),

        // ─── Analytics ─────────────────────────────────────────────────
        analytics: () =>
          kpis(
            get().orders.map(normalizeOrderDates),
            get().products,
          ),

        kpis: (orders, products) =>
          kpis(orders.map(normalizeOrderDates), products),

        lowStockAlerts: (limit = 10) =>
          lowStockProducts(get().products).slice(0, limit),

        topSellingProducts: (limit = 10) => {
          const totals = new Map<ID, number>();
          for (const o of get().orders) {
            for (const i of o.items) {
              totals.set(
                i.productId,
                (totals.get(i.productId) || 0) + i.qty,
              );
            }
          }
          return [...get().products]
            .map((p) => ({ product: p, qty: totals.get(p.id) || 0 }))
            .sort((a, b) => b.qty - a.qty)
            .slice(0, limit)
            .map((x) => x.product);
        },

        dashboardSummary: (): DashboardSummary => {
          const orders = get().orders;
          const todayStr = new Date().toDateString();

          let totalRevenue = 0;
          let ordersToday = 0;
          for (const o of orders) {
            totalRevenue += Number(o.total ?? 0);
            if (new Date(o.createdAt).toDateString() === todayStr) {
              ordersToday++;
            }
          }

          return {
            totalRevenue,
            ordersToday,
            avgOrderValue: orders.length ? totalRevenue / orders.length : 0,
            lowStockCount: get().lowStockAlerts().length,
            productsOnSaleCount: get().productsOnSale().length,
          };
        },

        // ─── Config & UI ───────────────────────────────────────────────
        updateStorefrontConfig: (config) =>
          set((s) => ({
            storefrontConfig: {
              ...s.storefrontConfig, ...config,
              ...Object.fromEntries(Object.entries(config).flatMap(([key, value]) =>
                typeof value === 'string' && ['siteTitle', 'siteDescription', 'storeName', 'heroTitle', 'heroSubtitle', 'footerAboutText', 'footerCopyright'].includes(key)
                  ? [[key, yaylaqBrandText(value)]] : []
              )),
            },
          })),

        setLocale: (locale) =>
          set((s) => ({
            storefrontConfig: { ...s.storefrontConfig, locale },
          })),

        setAdminUIState: (state) =>
          set((s) => ({
            adminUIState: {
              ...s.adminUIState,
              ...state,
              lastVisited: new Date().toISOString(),
            },
          })),

        updateAdminUIState: (state) =>
          set((s) => ({
            adminUIState: {
              ...s.adminUIState,
              ...state,
              lastVisited: new Date().toISOString(),
            },
          })),

        // ─── Events ────────────────────────────────────────────────────
        logEvent: (payload) =>
          set((s) => ({
            events: [
              {
                id: cryptoId(),
                createdAt: payload.createdAt ?? new Date().toISOString(),
                ...payload,
              },
              ...s.events,
            ].slice(0, 100),
          })),
      };
    },
    // ─────────────────────────────────────────────────────────────────────
    // Persist konfiqurasiyası
    // ─────────────────────────────────────────────────────────────────────
    {
      name: STORE_NAME,
      version: STORE_VERSION,

      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? browserStorage : noopStorage,
      ),

      migrate: (persisted) => {
        if (!persisted || typeof persisted !== 'object') return {};
        const previous = persisted as Partial<AppState>;
        const cart = Array.isArray(previous.cart) ? previous.cart : [];
        const products = Array.isArray(previous.products) ? cartProductSnapshots(previous.products, cart) : [];
        return {
          cart, products,
          favorites: Array.isArray(previous.favorites) ? previous.favorites : [],
          ...(previous.storefrontConfig && typeof previous.storefrontConfig === 'object' ? { storefrontConfig: previous.storefrontConfig } : {}),
        };
      },

      // Yalnız zəruri sahələr saxlanılır — həssas data localStorage-a yazılmır
      // Tam partial nəticəsini də ref-identity ilə cache-ləyirik —
// sanitizeStoreData məhsul snapshot-larını dərin şəkildə gəzirdi (hər set-də!).
      partialize: (() => {
        type PersistedSlice = {
          products: Product[]; cart: CartItem[]; favorites: ID[];
          storefrontConfig: ExtendedStorefrontConfig;
        };
        let cache: {
          products: Product[]; cart: CartItem[]; favorites: ID[];
          storefrontConfig: ExtendedStorefrontConfig; result: PersistedSlice;
        } | null = null;
        return (s: AppState): PersistedSlice => {
          if (cache
            && cache.products === s.products
            && cache.cart === s.cart
            && cache.favorites === s.favorites
            && cache.storefrontConfig === s.storefrontConfig) {
            return cache.result;
          }
          const partial: PersistedSlice = {
            products: cartProductSnapshots(s.products, s.cart),
            cart: s.cart,
            favorites: s.favorites,
            storefrontConfig: s.storefrontConfig,
          };
          const result = sanitizeStoreData(partial as unknown as Record<string, unknown>) as unknown as PersistedSlice;
          cache = {
            products: s.products, cart: s.cart, favorites: s.favorites,
            storefrontConfig: s.storefrontConfig, result,
          };
          return result;
        };
      })(),

      // Rehydration zamanı təhlükəsizlik validasiyası
      onRehydrateStorage: (initial) => (state, error) => {
        if (error) {
          logger.error('[Store] Hydration xətası', {
            error: error instanceof Error ? error.message : String(error),
          });
          initial.markHydrated();
          return;
        }

        if (!state) return;

        try {
          // ─── Cart validasiyası + quantity → qty konversiyası ────────
          if (state.cart && state.cart.length > 0) {
            const validatedCart = validateStoreData(
              { items: state.cart.map((item) => ({
                ...item,
                qty: item.qty ?? (item as CartItem & { quantity?: number }).quantity,
              })) },
              STORE_SCHEMAS.cart,
            );

            if (!validatedCart) {
              logger.warn(
                '[Store Security] Yanlış səbət datası, təmizlənir',
              );
              state.cart = [];
            } else {
              state.cart = (validatedCart as { items: CartItem[] }).items;
            }
          }

          // ─── Həssas data yoxlanışı ─────────────────────────────────
          if (containsSensitiveDataFast(state as Record<string, unknown>)) {
            logger.warn(
              '[Store Security] Həssas data aşkarlandı, təmizlənir',
            );
            const sanitized = sanitizeStoreData(
              state as Record<string, unknown>,
            );
            Object.assign(state, sanitized);
          }
        } catch (validationError) {
          logger.error('[Store Security] Validasiya uğursuz oldu', {
            error:
              validationError instanceof Error
                ? validationError.message
                : String(validationError),
          });
        }

        // ─── Persist olunmayan sahələri sıfırla ────────────────────────
        if (!Array.isArray(state.categories)) state.categories = [];
        state.orders = [];
        state.users = [];
        state.coupons = [];
        state.expenses = [];
        state.notifications = [];
        state.chat = [];
        state.events = [];
        state.adminUIState = initialAdminUIState;

        if (typeof state.markHydrated === 'function') {
          state.markHydrated();
        }

        if (process.env.NODE_ENV === 'development') {
          logger.debug(
            `[Store] Hydrated: ${state.products?.length ?? 0} məhsul, ${state.categories?.length ?? 0} kateqoriya`,
          );
        }
      },
    },
  ),
);

// ════════════════════════════════════════════════════════════════════════════
// BÖLMƏ 6: Selector hooks
// ════════════════════════════════════════════════════════════════════════════

/** Store-un hydration tamamlanıb-tamamlanmadığını göstərir. */
export const useHasHydrated = (): boolean =>
  useApp((state) => state._hasHydrated);

/** Səbətdəki məhsul sayı. */
export const useCartItemCount = (): number =>
  useApp((state) => state.cart.reduce((sum, item) => sum + (item.qty || 0), 0));

/** Oxunmamış bildiriş sayı. */
export const useUnreadNotificationCount = (): number =>
  useApp((state) => state.notifications.filter((n) => !n.read).length);

/** Seçilmişlər siyahısı. */
export const useFavorites = (): ID[] => useApp((state) => state.favorites);

// ════════════════════════════════════════════════════════════════════════════
// BÖLMƏ 7: Re-exports (geriyə uyğunluq)
// ════════════════════════════════════════════════════════════════════════════

export {
  calcFinalPrice as finalPrice,
  calcVariantFinalPrice as variantFinalPrice,
  kpis,
  calcIsDiscountActive as isDiscountActive,
  calcProductTotalStock as productTotalStock,
  minPrice,
  avgRating,
  productDisplayPrice,
  abcSplit,
  priceTrend,
  lowStockProducts,
};

export type {
  Product,
  Variant,
  Review,
  Order,
  Category,
  CartItem,
  Notification,
  ChatMessage,
  OrderStatus,
  Coupon,
  Expense,
  AdminUIState,
  User,
  StorefrontConfig,
  ID,
};
