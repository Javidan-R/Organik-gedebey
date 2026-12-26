import type { CartItem, StorefrontConfig } from '@/lib/types';
import type { Product } from '@/types/products';
import { publicSettingKeys } from '@/lib/public-settings';
import { STORE_SCHEMAS, sanitizeStoreData } from '@/lib/security/storeSecurity';
import { MAX_LINE_QUANTITY, MAX_CART_LINES } from '@/lib/commerce/rules';
import { deliveryPolicySchema, introOfferSchema } from '@/lib/commerce/delivery';
import { resolveHomeSections, type HomeSectionPlacement } from '@/lib/storefront/home-layout';

export type PersistedStore = {
  cart: CartItem[];
  products: Product[];
  favorites: string[];
  storefrontConfig: Partial<StorefrontConfig>;
};

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

const cartLineSchema = STORE_SCHEMAS.cart.shape.items.element;
const publicKeys = new Set<string>(publicSettingKeys);
const liveOnlySettings = new Set(['customAnalyticsCode', 'liveChatScript']);
const stringListSettings = new Set(['heroMarketProductIds', 'heroTableProductIds', 'heroRegions', 'heroHarvestTimes', 'metaKeywords']);
const objectListSettings = new Set(['productRegions', 'heroTimelineSteps', 'heroTrustBadges', 'heroCategoryBadges', 'navItems', 'mobileDockItems', 'footerLinks', 'testimonials', 'faq']);
const objectSettings = new Set(['heroSlideProductIds', 'heroSceneImages', 'homeStoryCards', 'productCardConfig', 'recentlyViewed', 'backToTop', 'stockIndicator', 'socialSharing', 'minimumOrderAmount', 'basketRules', 'deliveryDatePicker', 'cookieConsent', 'businessHours', 'socialLinks']);

/** Keep valid legacy lines even if a neighboring entry is malformed. */
export function restoreCart(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  const lines = new Map<string, CartItem>();
  for (const raw of value) {
    const item = record(raw);
    if (!item) continue;
    const rawQuantity = item.qty ?? item.quantity;
    const quantity = typeof rawQuantity === 'string' && /^\d+$/.test(rawQuantity) ? Number(rawQuantity) : rawQuantity;
    const parsed = cartLineSchema.safeParse({
      productId: item.productId,
      variantId: item.variantId === 'default' || item.variantId === null || item.variantId === '' ? undefined : item.variantId,
      qty: typeof quantity === 'number' && Number.isSafeInteger(quantity) ? Math.min(MAX_LINE_QUANTITY, quantity) : quantity,
    });
    if (!parsed.success) continue;
    const line = parsed.data;
    const key = JSON.stringify([line.productId, line.variantId]);
    const existing = lines.get(key);
    if (existing) {
      existing.qty = Math.min(MAX_LINE_QUANTITY, existing.qty + line.qty);
    } else if (lines.size < MAX_CART_LINES) {
      lines.set(key, line);
    }
  }
  return [...lines.values()];
}

export function persistedConfig(value: unknown, defaults: Partial<StorefrontConfig>): Partial<StorefrontConfig> {
  const config = record(value);
  if (!config) return {};
  const accepted = Object.fromEntries(Object.entries(config).filter(([key, item]) => {
    if (!publicKeys.has(key) || liveOnlySettings.has(key) || item === undefined || key === 'introOffer' || key === 'deliveryPolicy' || key === 'homeSectionLayout') return false;
    const baseline = defaults[key as keyof StorefrontConfig];
    if (item === null) return baseline === null;
    if (baseline === undefined || baseline === null) {
      if (stringListSettings.has(key)) return Array.isArray(item) && item.every(entry => typeof entry === 'string');
      if (objectListSettings.has(key)) return Array.isArray(item) && item.every(entry => Boolean(record(entry)));
      if (objectSettings.has(key)) return Boolean(record(item));
      return typeof item === 'string' || typeof item === 'boolean' || typeof item === 'number' && Number.isFinite(item);
    }
    if (Array.isArray(baseline)) {
      if (!Array.isArray(item)) return false;
      const example = record(baseline[0]);
      return item.every(entry => {
        const row = record(entry);
        return row && Object.entries(example ?? {}).every(([field, expected]) => typeof row[field] === typeof expected);
      });
    }
    if (typeof baseline === 'number') return typeof item === 'number' && Number.isFinite(item);
    if (typeof baseline === 'object') {
      const row = record(item);
      return row && Object.entries(baseline).every(([key, value]) => typeof row[key] === typeof value);
    }
    return typeof item === typeof baseline;
  }));
  const policy = deliveryPolicySchema.safeParse(config.deliveryPolicy);
  if (policy.success) accepted.deliveryPolicy = policy.data;
  const intro = introOfferSchema.safeParse(config.introOffer);
  if (intro.success) accepted.introOffer = intro.data;
  if (Array.isArray(config.homeSectionLayout)) {
    accepted.homeSectionLayout = resolveHomeSections(config.homeSectionLayout as HomeSectionPlacement[]);
  }
  return sanitizeStoreData(accepted) as Partial<StorefrontConfig>;
}

export function isCatalogProduct(value: unknown): value is Product {
  const product = record(value);
  return Boolean(product && typeof product.id === 'string' && product.id.length > 0
    && typeof product.name === 'string' && Array.isArray(product.variants));
}

export function restorePersistedStore(value: unknown, defaults: Partial<StorefrontConfig>): PersistedStore {
  const stored = record(value);
  const cart = restoreCart(stored?.cart);
  const ids = new Set(cart.map(item => item.productId));
  const products = Array.isArray(stored?.products)
    ? [...new Map(stored.products.filter(isCatalogProduct).filter(product => ids.has(product.id)).map(product => [product.id, product])).values()]
    : [];
  const favorites = Array.isArray(stored?.favorites)
    ? [...new Set(stored.favorites.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 128))]
    : [];

  return {
    cart,
    products: sanitizeStoreData({ products }).products,
    favorites,
    storefrontConfig: persistedConfig(stored?.storefrontConfig, defaults),
  };
}
