// src/lib/commerce/builder-template.ts
// Səbət quraşdırıcısının "son layihə" şablonu — localStorage-da saxlanır.
// SSR-safe: bütün funsiyalar yalnız client-də çağrılmalıdır.

export interface BuilderTemplateItem {
  productId: string;
  variantId: string | null;
  productName: string;
  unitPrice: number;
  quantity: number;
  stock: number;
  unit: string;
  image: string;
  originRegion?: string | null;
}

export interface BuilderTemplate {
  items: BuilderTemplateItem[];
  basketSize: string;
  theme: string;
  gifts: string[];
  deliverySpeed: string;
  savedAt: string;
}

export const BUILDER_TEMPLATE_KEY = 'basket-builder-template';
const MAX_ITEMS = 30;
const MAX_TEMPLATE_AGE_MS = 1000 * 60 * 60 * 24 * 30; // 30 gün

export function isTemplateItem(value: unknown): value is BuilderTemplateItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return typeof item.productId === 'string' && item.productId.length > 0
    && typeof item.productName === 'string'
    && Number.isFinite(Number(item.unitPrice)) && Number(item.unitPrice) >= 0
    && Number.isSafeInteger(Number(item.quantity)) && Number(item.quantity) >= 1
    && Number.isFinite(Number(item.stock)) && Number(item.stock) >= 0
    && typeof item.unit === 'string';
}

export function parseBuilderTemplate(raw: string | null, referenceTime: number): BuilderTemplate | null {
  try {
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const template = parsed as Partial<BuilderTemplate>;
    if (!Array.isArray(template.items) || template.items.length === 0 || template.items.length > MAX_ITEMS) return null;
    if (!template.items.every(isTemplateItem)) return null;
    if (typeof template.basketSize !== 'string' || typeof template.theme !== 'string'
      || typeof template.deliverySpeed !== 'string' || !Array.isArray(template.gifts)) return null;
    if (typeof template.savedAt === 'string' && referenceTime - new Date(template.savedAt).getTime() > MAX_TEMPLATE_AGE_MS) {
      return null;
    }
    return {
      items: template.items,
      basketSize: template.basketSize,
      theme: template.theme,
      gifts: template.gifts.filter((g): g is string => typeof g === 'string'),
      deliverySpeed: template.deliverySpeed,
      savedAt: template.savedAt ?? new Date(0).toISOString(),
    };
  } catch {
    return null;
  }
}

export function loadBuilderTemplate(): BuilderTemplate | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseBuilderTemplate(window.localStorage.getItem(BUILDER_TEMPLATE_KEY), Date.now());
  } catch {
    return null;
  }
}

export function saveBuilderTemplate(template: Omit<BuilderTemplate, 'savedAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: BuilderTemplate = { ...template, savedAt: new Date().toISOString() };
    window.localStorage.setItem(BUILDER_TEMPLATE_KEY, JSON.stringify(payload));
  } catch {
    // localStorage kvota/block xətası — şablon saxlanmır, kritik deyil
  }
}

export function clearBuilderTemplate(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(BUILDER_TEMPLATE_KEY);
  } catch {
    // eyni — sessiz
  }
}
