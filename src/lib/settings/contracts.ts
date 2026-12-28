import { homeSectionIds, homeSectionWidths, homeSectionSpacings, homeSectionDevices, homeSectionSurfaces, homeSectionColumns, homeSectionMobileColumns } from '@/lib/storefront/home-layout';
import { editorialSceneIds, homeSceneIds } from '@/data/home-scenes';
import { pickupOpeningHours } from '@/lib/commerce/pickup';
import { deliveryPolicySchema, introOfferSchema } from '@/lib/commerce/delivery';
import { z } from 'zod';
import { CUSTOMER_SETTINGS_PREFIX } from '@/lib/account/contracts';
const booleanKeys = new Set(['maintenanceMode','topBannerEnabled','heroTableEnabled','heroSliderEnabled', 'heroCarouselEnabled', 'heroCarouselAutoplay', 'heroSpotlightEnabled', 'heroPhotoStoriesEnabled', 'heroRegionCollectionEnabled','heroTimelineEnabled','heroLiveActivityEnabled','heroWeatherEnabled','enablePageTransitions','enableHoverEffects','enableShadows','enableRoundedCorners','enableGradients','showAddToCartNotification','enableReviews','enableWishlist','enableLiveChat','enableWhatsappButton','enableLowStockBadge','enableVatOnPrices','showAnnouncementBanner','showProductDescription','showStockQuantity']);
const text = z.string().max(2000);
const hexColor = z.union([
  z.literal(''),
  z.string().regex(/^#(?:[a-f\d]{3}|[a-f\d]{6}|[a-f\d]{8})$/i, 'Rəng HEX formatında olmalıdır'),
]);
const sceneImage = text.refine(value => !unsafeLink(value) && (!value || value.startsWith('/') || /^https:\/\//i.test(value)));
const homeStoryCard = z.object({
  title: z.string().max(120).optional(),
  description: z.string().max(300).optional(),
  image: sceneImage.optional(),
}).strict();
const fields: Record<string, z.ZodType> = {
  siteTitle: z.string().trim().min(1, 'Mağaza adı boş ola bilməz').max(120),
  maintenanceMessage: z.string().max(500),
  siteDescription: text, contactEmail: z.union([z.literal(''), z.email()]),
  contactPhone: z.string().max(30), currency: z.string().regex(/^[A-Z]{3}$/, 'Valyuta 3 böyük hərfdən ibarət olmalıdır'),
  working_hours: z.string().refine(value => pickupOpeningHours(value) !== null, 'İş saatını 09:00-18:00 formatında daxil edin'),
  businessHours: z.object({
    open: z.string().optional(),
    close: z.string().optional(),
    label: z.string().max(120).optional(),
  }).refine(value => (value.open === undefined && value.close === undefined) || pickupOpeningHours(`${value.open ?? ''}-${value.close ?? ''}`) !== null,
    'Açılış və bağlanış saatları düzgün ardıcıllıqda olmalıdır'),
  freeShippingThreshold: z.number().finite().min(0).max(100000),
  minimumOrderAmount: z.object({ enabled: z.boolean().optional(), amount: z.number().finite().min(0).max(100000).optional(), message: z.string().max(500).optional() }),
  deliveryPolicy: deliveryPolicySchema,
  introOffer: introOfferSchema,
  shippingFee: z.number().finite().min(0, 'Çatdırılma haqqı mənfi ola bilməz').max(10000),
  vatRate: z.number().finite().min(0).max(1, 'ƏDV 0–100% aralığında olmalıdır'),
  primaryColor: z.string().regex(/^#(?:[a-f\d]{3}|[a-f\d]{6}|[a-f\d]{8})$/i, 'Rəng HEX formatında olmalıdır'),
  secondaryColor: z.string().regex(/^#(?:[a-f\d]{3}|[a-f\d]{6}|[a-f\d]{8})$/i, 'Rəng HEX formatında olmalıdır'),
  accentColor: z.string().regex(/^#(?:[a-f\d]{3}|[a-f\d]{6}|[a-f\d]{8})$/i, 'Rəng HEX formatında olmalıdır'),
  heroTableProductIds: z.array(z.uuid()).max(50),
  heroMarketProductIds: z.array(z.uuid()).max(50),
  heroSlideProductIds: z.partialRecord(z.enum(editorialSceneIds), z.uuid()),
  heroCarouselSeconds: z.number().int().min(5).max(20),
  heroSceneImages: z.partialRecord(z.enum(homeSceneIds.filter(id => id !== 'pasture')), sceneImage),
  homeStoryCards: z.object({
    morning: homeStoryCard.optional(), gift: homeStoryCard.optional(), village: homeStoryCard.optional(),
  }).strict(),
  homeVillageTitle: z.string().max(120),
  homeVillageDescription: z.string().max(500),
  homeVillageImageUrl: sceneImage,
  heroSliderProductCount: z.number().int().min(1).max(20),
  heroTimelineSteps: z.array(z.object({
    time: z.string().trim().max(80), label: z.string().trim().max(180),
    icon: z.string().max(32).optional(), color: z.string().max(80).optional(),
  })).max(24),
  heroTrustBadges: z.array(z.object({
    title: z.string().trim().max(120), description: z.string().trim().max(400).optional(),
    icon: z.string().max(32).optional(),
  })).max(24),
  basketRules: z.object({
    minOrderAmount: z.number().min(0).max(100000).optional(),
    maxBasketItems: z.number().int().min(1).max(500).optional(),
    maxLineQuantity: z.number().int().min(1).max(500).optional(),
    freeDeliveryThreshold: z.number().min(0).max(100000).optional(),
    standardDeliveryFee: z.number().min(0).max(1000).optional(),
    stockReservationMinutes: z.number().int().min(0).max(10080).optional(),
    onPriceChange: z.enum(['warn', 'autoUpdate', 'block']).optional(),
    onOutOfStock: z.enum(['remove', 'warn', 'keep']).optional(),
    guestMerge: z.enum(['merge', 'replace', 'keepGuest']).optional(),
    basketTimeoutDays: z.number().int().min(1).max(365).optional(),
    crossSellEnabled: z.boolean().optional(),
    couponEnabled: z.boolean().optional(),
    volumeDiscount: z.object({
      enabled: z.boolean().optional(),
      threshold: z.number().min(0).max(100000).optional(),
      percent: z.number().min(0).max(90).optional(),
    }).optional(),
  }).strict().optional(),
  productRegions: z.array(z.object({
    id: z.string().regex(/^[a-z][a-z0-9-]{1,81}$/),
    name: z.string().trim().min(2).max(100),
    note: z.string().max(240),
    match: z.array(z.string().trim().min(2).max(100)).max(24),
    image: sceneImage.optional(),
  }).strict()).max(40).refine(items => new Set(items.map(item => item.id)).size === items.length),
  heroSlides: z.array(z.object({
    id: z.string().max(60).optional(),
    label: z.string().max(60).optional(),
    regionId: z.string().regex(/^(?:[a-z][a-z0-9-]{1,81})?$/).optional(),
    image: sceneImage.optional(),
    kicker: z.string().max(120).optional(),
    badge: z.string().max(60).optional(),
    title: z.string().max(160).optional(),
    accent: z.string().max(160).optional(),
    text: z.string().max(400).optional(),
    ctaText: z.string().max(60).optional(),
    ctaLink: z.string().max(300).optional(),
    secondaryText: z.string().max(60).optional(),
    secondaryLink: z.string().max(300).optional(),
    position: z.string().max(60).optional(),
  }).strict()).max(14),
  animationSpeed: z.enum(['slow', 'normal', 'fast', 'instant']),
  containerWidth: z.enum(['narrow', 'default', 'wide', 'full']),
  spacingSize: z.enum(['compact', 'medium', 'relaxed', 'spacious']),
  // Genişləndirilmiş dizayn tokenləri (null = avtomatik/brenddən törəmə)
  canvasColor: hexColor.nullable(),
  surfaceColor: hexColor.nullable(),
  inkColor: hexColor.nullable(),
  mutedColor: hexColor.nullable(),
  lineColor: hexColor.nullable(),
  fontSizeScale: z.number().min(0.8).max(1.25).nullable(),
  radiusSize: z.enum(['small', 'medium', 'large']).nullable(),
  shadowStyle: z.enum(['none', 'soft', 'medium', 'dramatic']).nullable(),
  animationEasing: z.enum(['ease', 'ease-out', 'ease-in-out', 'snappy']).nullable(),
  homeSectionLayout: z.array(z.object({ id: z.enum(homeSectionIds), visible: z.boolean(), width: z.enum(homeSectionWidths).optional(), spacing: z.enum(homeSectionSpacings).optional(), device: z.enum(homeSectionDevices).optional(), surface: z.enum(homeSectionSurfaces).optional(), columns: z.enum(homeSectionColumns).optional(), mobileColumns: z.enum(homeSectionMobileColumns).optional() }).strict())
    .max(homeSectionIds.length).refine(rows => new Set(rows.map(row => row.id)).size === rows.length),
  heroMarketTitle: z.string().max(90),
  heroMarketDescription: z.string().max(200),
  heroSliderTitle: z.string().max(90),
};
function unsafeLink(value: string) {
  const trimmed = value.trim();
  return /[\u0000-\u001f\\]/.test(trimmed) || /^(?:javascript|vbscript|data):/i.test(trimmed) || trimmed.startsWith('//');
}
export const settingsPatchSchema = z.record(z.string(), z.json()).superRefine((patch, context) => {
  const entries = Object.entries(patch);
  if (!entries.length || entries.length > 200) context.addIssue({ code: 'custom', message: '1–200 ayar göndərin', path: [] });
  if (JSON.stringify(patch).length > 500_000) context.addIssue({ code: 'custom', message: 'Ayar məlumatı çox böyükdür', path: [] });
  const inspect = (value: unknown, path: (string | number)[], depth = 0) => {
    if (depth > 12) { context.addIssue({ code: 'custom', message: 'Ayar quruluşu çox dərindir', path }); return; }
    if (typeof value === 'string' && /(?:url|link|href|^social)/i.test(String(path.at(-1))) && unsafeLink(value)) context.addIssue({ code: 'custom', message: 'Keçid yerli yol və ya etibarlı URL olmalıdır', path });
    if (Array.isArray(value)) value.forEach((child, index) => inspect(child, [...path, index], depth + 1));
    else if (value && typeof value === 'object') Object.entries(value).forEach(([key, child]) => {
      if (['__proto__','constructor','prototype'].includes(key)) context.addIssue({ code: 'custom', message: 'Ayar açarı düzgün deyil', path: [...path, key] });
      else inspect(child, [...path, key], depth + 1);
    });
  };
  for (const [key, value] of entries) {
    if (!/^[a-zA-Z][\w.-]{0,127}$/.test(key) || key.startsWith(CUSTOMER_SETTINGS_PREFIX) || ['__proto__','constructor','prototype'].includes(key)) {
      context.addIssue({ code: 'custom', message: 'Bu ayar açarı dəyişdirilə bilməz', path: [key] }); continue;
    }
    const schema = fields[key] ?? (booleanKeys.has(key) ? z.boolean() : undefined);
    if (schema) { const result = schema.safeParse(value); if (!result.success) context.addIssue({ code: 'custom', message: result.error.issues[0].message, path: [key] }); }
    if (key === 'stats' && Array.isArray(value) && value.length) context.addIssue({ code: 'custom', message: 'Statistikalar əl ilə daxil edilmir; real məlumatlardan hesablanır', path: [key] });
    inspect(value, [key]);
  }
});
