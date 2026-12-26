import type { ProductRegionSetting } from '@/lib/commerce/regions';
import type { HomeEditorialSceneId, HomeSceneId } from '@/data/home-scenes';
// src/lib/types.ts

import { Product, Variant as ProductVariant, Review as ProductReview } from "@/types/products";
import { Category as ProductCategory } from "@/types/category";



export type ID = string;

export type DiscountType = 'percentage' | 'fixed' | 'PERCENTAGE' | 'FIXED' | null; 

// Re-export types from products.ts to avoid type conflicts
export type Variant = ProductVariant;
export type Review = ProductReview;
export type Category = ProductCategory;

// ————————————————————————————————————————————————————————
// Yeni Tiplər (Admin/Finance/User)
// ————————————————————————————————————————————————————————

/** İstifadəçi (müştəri və ya Admin) tərəfi. */
export type User = {
    id: ID;
    email: string;
    role: 'customer' | 'admin' | 'staff';
    name: string;
    phone?: string;
    address?: string;
    isVerified: boolean;
    createdAt: string;
};

/** Kupon və Promosyon idarəetməsi. */
export type Coupon = {
    id: ID;
    code: string;
    discountType: 'percentage' | 'fixed'; // store.ts-də istifadə olunan tip
    value: number; // Məsələn: 15 (15%) və ya 5 (5 AZN)
    expiresAt: string;
    minCartValue?: number;
    isActive: boolean;
    usageLimit?: number;
    usedCount?: number;
};

/** Admin tərəfində xərc qeydiyyatı. */
export type Expense = {
    id: ID;
    name: string;
    amount: number;
    type: 'supplier' | 'shipping' | 'marketing' | 'utility' | 'other';
    date: string; // ISO format
    notes?: string;
};

/** Admin Panelinin fərdi UI vəziyyətini yadda saxlayır. */
export type AdminUIState = {
    sidebarOpen: boolean;
    theme: 'light' | 'dark';
    lastVisited: string;
    activeTab?: string;
};

// ————————————————————————————————————————————————————————
// Mövcud Tiplərin Düzəlişi və Genişləndirilməsi
// ————————————————————————————————————————————————————————

export type HomeHeroSlide = {
  id?: string;
  label?: string;
  regionId?: string;
  image?: string;
  kicker?: string;
  badge?: string;
  title?: string;
  accent?: string;
  text?: string;
  ctaText?: string;
  ctaLink?: string;
  secondaryText?: string;
  secondaryLink?: string;
  position?: string;
};

export type HomeStoryId = 'morning' | 'gift' | 'village';
export type HomeStoryCard = {
  title?: string;
  description?: string;
  image?: string;
};

export type StorefrontConfig = {
  // Əsas
  storeName: string;            // Mağaza adı — həm UI, həm metadata
  primaryColor: string;
  secondaryColor?: string;
  accentColor?: string;
  currency: 'AZN' | 'USD' | 'EUR';
  locale: string;
  // Görünüş
  logoUrl: string;
  faviconUrl?: string;
  siteTitle: string;
  siteDescription: string;
  fontFamily?: string;
  // Ana səhifə Hero
  heroTitle: string;
  heroSubtitle: string;
  heroButtonText: string;
  heroButtonLink: string;
  heroImageUrl?: string;
  heroHighlightText?: string;
  heroPhotoStoriesEnabled?: boolean;
  heroCarouselEnabled?: boolean;
  heroSpotlightEnabled?: boolean;
  heroSlideProductIds?: Partial<Record<HomeEditorialSceneId, string>>;
  heroCarouselAutoplay?: boolean;
  heroCarouselSeconds?: number;
  heroSceneImages?: Partial<Record<Exclude<HomeSceneId, 'pasture'>, string>>;
  homeStoryCards?: Partial<Record<HomeStoryId, HomeStoryCard>>;
  homeVillageTitle?: string;
  homeVillageDescription?: string;
  homeVillageImageUrl?: string;
  heroRegionCollectionEnabled?: boolean;
  heroSliderTitle?: string;
  homeSectionLayout?: import('@/lib/storefront/home-layout').HomeSectionPlacement[];
  heroMarketTitle?: string;
  heroMarketDescription?: string;
  heroMarketProductIds?: string[];
  heroSubtitleHighlight?:string;
  /** Premium marketing slaydları — boşdursa defolt səhnələr istifadə olunur */
  heroSlides?: HomeHeroSlide[];
  productRegions?: ProductRegionSetting[];
   heroSecondaryText: string,
  heroSecondaryLink: string,
   // İtalik / rəngli hissə
  topBannerText: string;
  topBannerLink?: string;
  topBannerEnabled: boolean;
  // Hero Section Advanced Settings
  heroTableEnabled?: boolean;
  heroTableProductIds?: string[]; // Featured products to show on the table
  heroSliderEnabled?: boolean;
  heroSliderProductCount?: number; // How many products to show in slider
  heroTimelineEnabled?: boolean;
  heroTimelineSteps?: Array<{ time: string; label: string; icon: string; color: string }>;
  heroRegions?: string[]; // Harvest regions for product cards
  heroHarvestTimes?: string[]; // Harvest times for product cards
  heroLiveActivityEnabled?: boolean;
  heroWeatherEnabled?: boolean;
  heroTrustBadges?: Array<{ icon: string; title: string; description: string }>;
  heroCategoryBadges?: Array<{ icon: string; label: string; color: string }>;
  // Statistikalar (saytın alt hissəsində göstərilə bilər)
  stats: Array<{ value: string; label: string; icon?: string }>;
  // Header Banner-ləri (promo carousel)
  headerBanners: Array<{ text: string; color: string; link?: string }>;
  // Header top bar məlumatları
  headerTopBar?: {
    tagline?: string;
    location?: string;
    hours?: string;
  };
  // Naviqasiya elementləri
  navItems?: Array<{ label: string; href: string; icon?: string }>;
  // Mobile dock elementləri
  mobileDockItems?: Array<{ key: string; label: string; href: string; icon: string }>;
  // Footer
  footerCopyright: string;
  footerAboutText: string;
  footerLinks?: Array<{ label: string; href: string }>;
  footerQuickLinks?: Array<{ label: string; href: string }>;
  // Sosial media
  socialInstagram?: string;
  socialFacebook?: string;
  socialWhatsapp?: string;
  socialTelegram?: string;
  socialYoutube?: string;
  socialTwitter?: string;
  // Kontakt
  contactEmail: string;
  contactPhone: string;
  contactAddress?: string;
  deliveryInfo?: string;
  // SEO
  metaTitle?: string;
  metaDescription?: string;
  metaKeywords?: string[];
  ogImage?: string;
  twitterCard?: 'summary' | 'summary_large_image' | 'app' | 'player';
  twitterSite?: string;
  canonicalUrl?: string;
  robotsTxt?: string;
  sitemapEnabled?: boolean;
  structuredData?: string; // JSON-LD
  // Analitika
  googleAnalyticsId?: string;
  facebookPixelId?: string;
  gtmId?: string;
  // Xüsusi
  customCss?: string;
  customJs?: string;
  // Etibar badge-ləri
  trustBadges: Array<{ icon: string; title: string; description: string; link?: string }>;
  // Maliyyə
  vatRate?: number;
  working_hours?: string;
  shippingFee?: number;
  freeShippingThreshold?: number;
  deliveryPolicy?: import('./commerce/delivery').DeliveryPolicy;
  introOffer?: import('./commerce/delivery').IntroOfferSettings;
  // Layout & Spacing
  containerWidth?: 'narrow' | 'default' | 'wide' | 'full';
  spacingSize?: 'compact' | 'medium' | 'relaxed' | 'spacious';
  // Typography
  headingFont?: string;
  // Animations
  enablePageTransitions?: boolean;
  animationSpeed?: 'slow' | 'normal' | 'fast' | 'instant';
  // UI Effects
  enableHoverEffects?: boolean;
  enableShadows?: boolean;
  enableRoundedCorners?: boolean;
  enableGradients?: boolean;
  // === Genişləndirilmiş dizayn tokenləri (qabaqcıl) ===
  // Səth/mətn rəngi override-ları — boşdursa brand palitradan törəyir
  canvasColor?: string;
  surfaceColor?: string;
  inkColor?: string;
  mutedColor?: string;
  lineColor?: string;
  // Tipografika
  fontSizeScale?: number; // 0.8–1.25, 1 = standart
  // Forma və dərinlik
  radiusSize?: 'small' | 'medium' | 'large';
  shadowStyle?: 'none' | 'soft' | 'medium' | 'dramatic';
  // Hərəkət
  animationEasing?: 'ease' | 'ease-out' | 'ease-in-out' | 'snappy';
  // === Runtime genişləndirmələr (Ayarlar mərkəzi → storefront) ===
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  showAnnouncementBanner?: boolean;
  announcementText?: string;
  announcementColor?: string;
  mainNavigation?: Array<{ label: string; href: string; icon?: string }>;
  testimonials?: Array<{ name: string; role?: string; text: string; rating?: number; avatar?: string }>;
  faq?: Array<{ question: string; answer: string }>;
  // === Funksionallıq flag-ları ===
  enableWishlist?: boolean;
  enableReviews?: boolean;
  enableLiveChat?: boolean;
  enableWhatsappButton?: boolean;
  enableLowStockBadge?: boolean;
  enableVatOnPrices?: boolean;
  // === Məhsul kartı ===
  productCardConfig?: {
    layout?: 'grid' | 'list';
    showRating?: boolean;
    showDiscountBadge?: boolean;
    showStockIndicator?: boolean;
    showAddToCartButton?: boolean;
    cardStyle?: 'default' | 'compact' | 'premium';
  };
  // === Katalog görünüşü ===
  productViewMode?: string;
  productsPerPage?: string;
  defaultSort?: string;
  gridColumns?: string;
  showProductDescription?: boolean;
  showStockQuantity?: boolean;
  showAddToCartNotification?: boolean;
  // === Dinamik elementlər / widget-lar ===
  recentlyViewed?: { enabled?: boolean; maxItems?: number };
  backToTop?: { enabled?: boolean; showAfter?: number };
  stockIndicator?: { enabled?: boolean; type?: 'bar' | 'text'; threshold?: number };
  socialSharing?: { enabled?: boolean; platforms?: string[] };
  minimumOrderAmount?: { enabled?: boolean; amount?: number; message?: string };
  /** Səbət biznes qaydaları — /admin/basket-config tərəfindən idarə olunur */
  basketRules?: {
    minOrderAmount?: number;
    maxBasketItems?: number;
    maxLineQuantity?: number;
    freeDeliveryThreshold?: number;
    standardDeliveryFee?: number;
    stockReservationMinutes?: number;
    onPriceChange?: 'warn' | 'autoUpdate' | 'block';
    onOutOfStock?: 'remove' | 'warn' | 'keep';
    guestMerge?: 'merge' | 'replace' | 'keepGuest';
    basketTimeoutDays?: number;
    crossSellEnabled?: boolean;
    couponEnabled?: boolean;
    volumeDiscount?: { enabled?: boolean; threshold?: number; percent?: number };
  };
  deliveryDatePicker?: { enabled?: boolean; minDays?: number; maxDays?: number };
  cookieConsent?: { enabled?: boolean; message?: string; policyLink?: string };
  businessHours?: { open?: string; close?: string; label?: string };
  mapUrl?: string;
  // === Analitika & chat ===
  googleTagManagerId?: string;
  liveChatScript?: string;
  customAnalyticsCode?: string;
  // === Sosial şəbəkələr (geniş) ===
  socialLinks?: {
    facebook?: string; instagram?: string; twitter?: string;
    youtube?: string; tiktok?: string; whatsapp?: string;
  };
  dailyReport?: {
    budgetPercent?: number;
    marginTarget?: number;
    idleDays?: number;
    monthlySalesTarget?: number;
    expenseRatioLimit?: number;
    marginFloor?: number;
    spoilageLimit?: number;
  };
};



/** Məhsul brendi */
export type Brand = {
    id: ID;
    name: string;
    slug: string;
    logoUrl?: string;
    description?: string;
};

/** Məhsul istehsalçısı/təchizatçısı (Brenddən fərqli ola bilər) */
export type Manufacturer = {
    id: ID;
    name: string;
    contactPerson?: string;
    phone?: string;
    address?: string;
};


export type CartItem = {
    productId: ID;
    variantId?: ID;
    qty: number;
};

export type KPI = {
    totalProducts: number;
    totalOrders: number;

    // Statusa görə sifarişlər (kpis-dən gəlir)
    ordersByStatus: {
        pending: number;
        delivered: number;
        cancelled: number;
    };

    // Faktiki Maliyyə (kpis-dən gəlir)
    totals: {
        revenue: number;
        cost: number;
        profit: number;
    };

    // Keyfiyyət & Stok Metrikaları
    avgRating: number;
    lowStock: number;       // Kritik stokda olan variantların sayı
    activeDiscounts: number;
    topRated: Product[];    // Top reytinqli məhsullar

    // YENİ: Stok Vəziyyəti və Potensial Maliyyə
    totalStockCost: number;     // Bütün stokun cəmi maya dəyəri
    potentialRevenue: number;   // Bütün stok satılsa, əldə olunacaq gəlir
    potentialProfit: number;    // Potensial Gəlir - Stok Maya Dəyəri
    expiredSoon: number;        // Tezliklə vaxtı bitəcək partiyaların sayı
};
export type Notification = {
    id: ID;
    type: 'order' | 'review' | 'low_stock' | 'chat';
    refId: ID; // Referans obyektin ID-si
    text: string;
    read: boolean;
    createdAt: string;
};

export type ChatMessage = {
    id: ID;
    userId: ID; // Məhsula rəy yox, canlı chat nəzərdə tutulur
    text: string;
    isCustomer: boolean; // True - müştəri, False - admin/staff
    createdAt: string;
};

export type { Product };