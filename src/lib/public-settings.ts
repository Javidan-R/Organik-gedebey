import type { StorefrontConfig } from '@/lib/types';
import { storefrontAppearanceKeys } from '@/lib/storefront/appearance';

export const homeSettingKeys = [
  'homeSectionLayout', 'heroTitle', 'heroSubtitle', 'heroButtonText', 'heroButtonLink', 'heroImageUrl',
  'heroCarouselEnabled', 'heroCarouselAutoplay', 'heroCarouselSeconds', 'heroSceneImages',
  'heroSpotlightEnabled', 'heroSlideProductIds',
  'heroSliderEnabled', 'heroSliderTitle', 'heroMarketTitle', 'heroMarketDescription', 'heroMarketProductIds', 'heroSliderProductCount', 'heroTableProductIds',
  'heroPhotoStoriesEnabled', 'heroRegionCollectionEnabled', 'heroTableEnabled', 'heroSlides', 'productRegions',
  'animationSpeed', 'enablePageTransitions',
  'heroTimelineEnabled', 'heroTimelineSteps', 'heroTrustBadges', 'homeStoryCards', 'homeVillageTitle', 'homeVillageDescription', 'homeVillageImageUrl',
] as const satisfies readonly (keyof StorefrontConfig)[];

export type HomeSettings = Partial<Pick<StorefrontConfig, (typeof homeSettingKeys)[number]>>;

/** Explicit public contract; arbitrary admin settings and credentials are never exposed. */
export const publicSettingKeys = [
  'storeName', ...storefrontAppearanceKeys, 'currency', 'locale',
  'logoUrl', 'faviconUrl', 'siteTitle', 'siteDescription',
  ...homeSettingKeys,
  'heroHighlightText', 'heroSubtitleHighlight', 'heroSecondaryText', 'heroSecondaryLink',
  'topBannerText', 'topBannerLink', 'topBannerEnabled',
  'heroRegions', 'heroHarvestTimes', 'heroLiveActivityEnabled', 'heroWeatherEnabled',
  'heroCategoryBadges', 'headerBanners', 'headerTopBar',
  'navItems', 'mobileDockItems', 'footerCopyright', 'footerAboutText', 'footerLinks', 'footerQuickLinks',
  'socialInstagram', 'socialFacebook', 'socialWhatsapp', 'socialTelegram', 'socialYoutube', 'socialTwitter',
  'contactEmail', 'contactPhone', 'contactAddress', 'working_hours', 'deliveryInfo', 'trustBadges', 'vatRate', 'shippingFee', 'freeShippingThreshold', 'deliveryPolicy', 'introOffer',
  'testimonials', 'faq',
  'enableWishlist', 'enableReviews', 'enableLiveChat', 'enableWhatsappButton',
  'enableLowStockBadge', 'enableVatOnPrices', 'productCardConfig',
  'productViewMode', 'productsPerPage', 'defaultSort', 'gridColumns',
  'showProductDescription', 'showStockQuantity', 'showAddToCartNotification',
  'recentlyViewed', 'backToTop', 'stockIndicator', 'socialSharing',
  'minimumOrderAmount', 'deliveryDatePicker', 'cookieConsent', 'basketRules',
  'businessHours', 'mapUrl', 'googleTagManagerId', 'liveChatScript',
  'customAnalyticsCode', 'socialLinks',
  'metaTitle', 'metaDescription', 'metaKeywords', 'ogImage', 'canonicalUrl',
  'robotsTxt', 'structuredData', 'googleAnalyticsId', 'facebookPixelId', 'gtmId',
] as const satisfies readonly (keyof StorefrontConfig)[];
