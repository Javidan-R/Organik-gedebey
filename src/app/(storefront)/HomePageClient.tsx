'use client';

import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MotionConfig } from '@/lib/motion';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowRight, RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import { useStorefrontCatalog } from '@/hooks/useStorefrontCatalog';
import { useCatalogStoreSync } from '@/hooks/useCatalogStoreSync';
import { homeCatalogLimit } from '@/lib/data/catalog-client';
import { useRecentViewed } from '@/hooks/useRecentViewed';
import { useWishlist } from '@/hooks/useWishlist';
import type { HomeSettings } from '@/lib/public-settings';
import { useApp, type Product, type Category } from '@/lib/store';
import { selectFreshArrivals } from '@/lib/commerce/fresh-arrivals';
import { productOffer } from '@/lib/commerce/product-offer';
import { productDisplayPrice } from '@/lib/calc';
import { getFirstImageUrl } from '@/utils/product';
import { filterBreakfastProducts, filterProductsByRegion, scoreProduct } from '@/utils/storefront_home';
import { GEDEBEY_REGION_VARIANTS } from '@/const';
import { SectionBlock } from '@/components/ui/molecules/SectionBlock';
import { CategoryStrip } from '@/components/ui/molecules/CategoryStrip';
import { FreshTodayStoryBar, type FreshStoryItem } from '@/components/ui/molecules/FreshTodayStoryBar';
import { resolveHomeSections, isHomeSectionVisible, type HomeSectionId } from '@/lib/storefront/home-layout';
import { RusticProductCard } from '@/components/ui/organisms/RusticProductCard';
import { TrustAndUSPStrip } from '@/components/ui/molecules/TrustAndUSPStrip';
import { HowItWorksStrip } from '@/components/ui/molecules/HowItWorksStrip';
import { HomePhotoStories } from '@/components/ui/organisms/HomePhotoStories';
import { HomeTablePlanner, HomeDeliveryProgress, HomeVillageStory, HomeMarketFaq } from '@/components/ui/organisms/HomeMarketing';

import { BasketIdeasCatalog } from '@/components/ui/organisms/BasketIdeasCatalog';
import { HomeShoppingGuide } from './HomeShoppingGuide';
import { HomePastureCallToAction, HomeTestimonials, HomeValues } from '@/components/ui/organisms/HomePastureSections';
import { RegionCollection } from '@/components/ui/organisms/RegionCollection';
import { LazySection, RevealItem } from '@/components/ui/molecules/LazySection';
import { SocialFollow } from '@/components/storefront/SocialFollow';

const HowItWorksModal = dynamic(() => import('@/components/ui/molecules/HowItWorksModal').then(m => m.HowItWorksModal), { ssr: false });
const FreshTodayStoryModal = dynamic(() => import('@/components/ui/molecules/FreshTodayStoryModal').then(m => m.FreshTodayStoryModal), { ssr: false });
const productTabs = [
  { id: 'recommended', title: 'Sizin üçün' },
  { id: 'new', title: 'Yeni gələnlər' },
  { id: 'popular', title: 'Ən sevilənlər' },
] as const;
type Tab = typeof productTabs[number]['id'];
interface HomePageClientProps { initialData: { products: Product[]; categories: Category[] }; initialLoadFailed?: boolean; settings: HomeSettings; referenceTime: number }

const HomeProductList = memo(function HomeProductList({ products, limit }: { products: Product[]; limit?: number }) {
  const addToCart = useApp(s => s.addToCart);
  return <div className="home-product-grid">{(limit === undefined ? products : products.slice(0, limit)).map((product, index) => (
    <RevealItem key={product.id} as="div" className="home-product-reveal ui-touch-press" delay={index * 45}>
      <RusticProductCard product={product} currency="AZN" addToCart={addToCart} index={index} />
    </RevealItem>
  ))}</div>;
});

export function HomePageClient({ initialData, settings, referenceTime, initialLoadFailed = false }: HomePageClientProps) {
  const { data: liveData, isError, isFetchedAfterMount, isFetching, isLoading, refetch } = useStorefrontCatalog(initialData, homeCatalogLimit);
  const data = liveData ?? initialData;
  const products = data.products;
  const testimonials = useApp(s => s.storefrontConfig.testimonials);
  const faq = useApp(s => s.storefrontConfig.faq);
  const [wishlist] = useWishlist();
  const [recentViewed] = useRecentViewed(products);
  const [activeTab, setActiveTab] = useState<Tab>('recommended');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [storySession, setStorySession] = useState<{ items: Product[]; index: number } | null>(null);

  // Store sync — imza əsaslı dedupe (useCatalogStoreSync): eyni data ilə
  // remount/refetch-də normalize+render burst-ü olmur.
  useCatalogStoreSync('home', products, { categories: data.categories, mode: 'upsert' });

  const collections = useMemo(() => {
    const active = products.filter(p => !p.archived);
    const viewedIds = recentViewed.map(p => p.id);
    const sorted = active
      .map(product => ({ product, score: scoreProduct(product, viewedIds, wishlist) }))
      .sort((a, b) => Number(b.product.isFeatured) - Number(a.product.isFeatured) || b.score - a.score)
      .map(({ product }) => product);
    return {
      recommended: sorted,
      new: [...active].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      popular: [...active].sort((a, b) => (b.reviews?.length ?? 0) - (a.reviews?.length ?? 0)),
      discounted: active.filter(p => { const offer = productOffer(p); return offer.available && offer.discountPercent > 0; }),
      mustTry: active.filter(p => p.isFeatured || p.statusTags?.includes('mustTry')),
      featured: active.filter(p => p.isFeatured || p.featured),
      breakfast: filterBreakfastProducts(active),
      gedebey: filterProductsByRegion(active, GEDEBEY_REGION_VARIANTS),
      wishlist: active.filter(p => wishlist.includes(p.id)),
    };
  }, [products, recentViewed, wishlist]);

  const visibleProducts = useMemo(() => collections[activeTab].filter(p =>
    p.name.toLocaleLowerCase('az').includes(deferredSearch.trim().toLocaleLowerCase('az')) &&
    (!inStockOnly || productOffer(p).available)
  ).slice(0, 8), [collections, activeTab, deferredSearch, inStockOnly]);

  const newArrivals = useMemo(() => selectFreshArrivals(products, referenceTime).slice(0, 10), [products, referenceTime]);

  /* "Bu gün gələnlər" auto-modal: istifadəçi bir neçə saat ərzində
     sayta qayıdıbsa, ilk yeni məhsul story modalı kimi açılır.
     Gündə bir dəfə-ish (3 saatlıq pəncərə) avtomatik göstərilir. */
  const layout = useMemo(() => resolveHomeSections(settings.homeSectionLayout).filter(section => section.visible), [settings.homeSectionLayout]);
  const freshPlacement = layout.find(section => section.id === 'fresh');
  const autoStoryOpened = useRef(false);
  useEffect(() => {
    if (autoStoryOpened.current || newArrivals.length === 0 || !isHomeSectionVisible(freshPlacement, window.matchMedia('(max-width: 767px)').matches)) return;
    const KEY = 'yaylaq-fresh-autopen-at';
    const LAST_OPEN_GAP = 3 * 60 * 60 * 1000; // 3 saat
    try {
      const last = Number(window.localStorage.getItem(KEY) || 0);
      if (Date.now() - last < LAST_OPEN_GAP) return;

    } catch { /* storage əlçatan deyil — yenə də göstər */ }
    const timer = window.setTimeout(() => {
      if (!isHomeSectionVisible(freshPlacement, window.matchMedia('(max-width: 767px)').matches)) return;
      autoStoryOpened.current = true;
      try { window.localStorage.setItem(KEY, String(Date.now())); } catch { /* storage unavailable */ }
      setStorySession(current => current ?? { items: newArrivals, index: 0 });
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [newArrivals, freshPlacement]);
  const stories = useMemo<FreshStoryItem[]>(() => newArrivals.map(p => ({
    id: p.id, productName: p.name, farmName: p.originRegion || 'Yaylaq',
    region: p.originRegion || 'Azərbaycan', farmerInitials: (p.originRegion || 'Yaylaq').slice(0, 2).toLocaleUpperCase('az'),
    imageSrc: getFirstImageUrl(p), imageEmoji: '🌿',
    pricePerUnit: `${productDisplayPrice(p).toFixed(2)} ₼`,
    description: p.shortDescription || p.description,
    isNew: p.isNewArrival, isBestSeller: p.isFeatured,
  })), [newArrivals]);

  const shown = new Set(layout.map(section => section.id));
  const sections: Record<HomeSectionId, ReactNode> = {
    values: <HomeValues />,
    shopping: <HomeShoppingGuide showTable={settings.heroTableEnabled !== false && shown.has('table')} showCatalogAnchor={shown.has('catalog')} />,
    fresh: (
      <FreshTodayStoryBar title="Kənddən yeni gələnlər" stories={stories} onOpenStory={index => setStorySession({ items: newArrivals, index })} />
    ),
    categories: (
      <CategoryStrip categories={data.categories}
      loading={isLoading}
      failed={isError || (initialLoadFailed && !isFetchedAfterMount)}
      retry={() => void refetch()} />
    ),
    delivery: (
      <HomeDeliveryProgress />
    ),
    stories: (
      settings.heroPhotoStoriesEnabled !== false && (
        <LazySection minHeight={320}><HomePhotoStories settings={settings} /></LazySection>
      )
    ),
    featured: (
      collections.featured.length > 0 && <SectionBlock id="featured" title="Seçilmiş məhsullar" subtitle="Kənd incilərindən seçilən məhsullar" href="/products" badge="⭐ Seçim"> <HomeProductList products={collections.featured} limit={4} /></SectionBlock>
    ),
    catalog: (
      <SectionBlock id="tabbed" title="Məhsul seçimləri" subtitle="Kəndin sevilən dadları, zövqünüzə uyğun seçimlər" badge="✨ Sizin üçün" href="/products">
        <div className="home-shop-toolbar">
          <div className="home-product-tabs" role="tablist" aria-label="Məhsul seçimləri"
            onKeyDown={event => {
              const index = productTabs.findIndex(tab => tab.id === activeTab);
              const count = productTabs.length;
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1
                : event.key === 'ArrowLeft' ? (index - 1 + count) % count
                : event.key === 'ArrowRight' ? (index + 1) % count : -1;
              if (next < 0) return;
              event.preventDefault();
              setActiveTab(productTabs[next].id);
              event.currentTarget.querySelectorAll('button')[next]?.focus();
            }}>
            {productTabs.map(tab => (
              <button type="button" key={tab.id} role="tab" id={`home-tab-${tab.id}`} tabIndex={activeTab === tab.id ? 0 : -1}
                aria-selected={activeTab === tab.id} aria-controls="home-tab-panel" onClick={() => setActiveTab(tab.id)}>
                {tab.title}
              </button>
            ))}
          </div>
          <button type="button" className="home-refresh ui-icon-button" onClick={() => void refetch()} disabled={isFetching} aria-label="Məhsulları yenilə"><RefreshCw size={18} className={isFetching ? 'animate-spin' : ''} /></button>
        </div>
        <div className="home-search-row">
          <label className="home-product-search ui-field"><Search size={19} /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Hansı kənd dadını axtarırsınız?" aria-label="Ana səhifədəki məhsullarda axtar" /></label>
          <label className="home-stock-filter"><SlidersHorizontal size={17} /><input type="checkbox" checked={inStockOnly} onChange={e => setInStockOnly(e.target.checked)} /> Yalnız stokda olanlar</label>
        </div>
        <div id="home-tab-panel" role="tabpanel" aria-labelledby={`home-tab-${activeTab}`}>
          {visibleProducts.length ? <HomeProductList products={visibleProducts} /> : <div className="home-empty"><span aria-hidden="true">🧺</span><h3>Bu seçimdə məhsul tapılmadı</h3><p>Axtarış sözünü və ya stok filtrini dəyişin.</p><button onClick={() => { setSearch(''); setInStockOnly(false); }}>Seçimləri sıfırla</button></div>}
        </div>
        <Link href={search.trim() ? `/products?${new URLSearchParams({ q: search.trim() })}` : '/products'} className="home-catalog-link">
          {search.trim() ? 'Bütün kataloqda axtar' : 'Bütün kənd nemətlərini kəşf et'} <ArrowRight size={17} /></Link>
      </SectionBlock>
    ),
    regions: (
      settings.heroRegionCollectionEnabled !== false && (
        <LazySection minHeight={640}><RegionCollection showcase regionSettings={settings.productRegions} /></LazySection>
      )
    ),
    table: (
      settings.heroTableEnabled !== false && (
        <LazySection minHeight={420}><HomeTablePlanner products={products} /></LazySection>
      )
    ),
    gifts: (
      <LazySection minHeight={380}><BasketIdeasCatalog variant="preview" /></LazySection>
    ),
    wishlist: (
      collections.wishlist.length > 0 && <SectionBlock id="wishlist" title="💝 Bəyəndiklərin" subtitle="Sevimli dadlarınıza yenidən baxın" href="/account/wishlist"><HomeProductList products={collections.wishlist} limit={4} /></SectionBlock>
    ),
    deals: (
      collections.discounted.length > 0 && <SectionBlock id="discounted" title="⚡ Dağ məhsullarında endirim" subtitle="Hazırda endirimdə olan məhsullar" href="/products?sale=1" badge="Sərfəli seçim"><HomeProductList products={collections.discounted} limit={4} /></SectionBlock>
    ),
    breakfast: (
      <SectionBlock id="breakfast" title="Səhər süfrəsi" subtitle="Bal, qaymaq, pendir — doğma kənd səhərlərinin dadı" href="/products?tag=səhər%20yeməyi" badge="🌅 Süfrə hazırdır">
      <HomeProductList products={(collections.breakfast.length ? collections.breakfast : collections.recommended.filter(p => /bal|qaymaq|pendir|yağ|yumurta|qatıq/i.test(p.name))).slice(0, 4)} />
      {!collections.breakfast.length && !collections.recommended.some(p => /bal|qaymaq|pendir|yağ|yumurta|qatıq/i.test(p.name)) && <Link className="home-catalog-link" href="/products">Səhər süfrəsi üçün məhsul seç <ArrowRight size={16} /></Link>}
    </SectionBlock>
    ),
    gedebey: (
      collections.gedebey.length > 0 && <SectionBlock id="gedebey" title="Gədəbəy eksklüziv" subtitle="Dağ kəndlərindən süfrənizə gələn dadlar" href="/products" badge="⛰️ Dağ kəndi"><HomeProductList products={collections.gedebey} limit={4} /></SectionBlock>
    ),
    mustTry: (
      collections.mustTry.length > 0 && <SectionBlock id="must-try" title="Mütləq dadılmalı" subtitle="Kənd süfrəsi üçün seçilən xüsusi dadlar" href="/products?tag=mustTry" badge="💚 Favoritlər"><HomeProductList products={collections.mustTry} limit={4} /></SectionBlock>
    ),
    village: (
      <LazySection minHeight={460}><HomeVillageStory settings={settings} /></LazySection>
    ),
    trust: (
      <LazySection minHeight={180}><TrustAndUSPStrip /></LazySection>
    ),
    popular: (
      <SectionBlock id="popular" title="Ən çox sevilənlər" subtitle="Müştəri rəylərinə görə önə çıxan kənd dadları" href="/products?sort=rating"><HomeProductList products={collections.popular} limit={4} /></SectionBlock>
    ),
    recent: (
      recentViewed.length > 0 && <SectionBlock id="recent-viewed" title="Son baxdıqlarınız" subtitle="Bəyəndiyiniz dadlara qaldığınız yerdən davam edin"><HomeProductList products={recentViewed} limit={4} /></SectionBlock>
    ),
    testimonials: (
      <LazySection minHeight={340}><HomeTestimonials items={testimonials} /></LazySection>
    ),
    invitation: (
      <LazySection minHeight={380}><HomePastureCallToAction /></LazySection>
    ),
    faq: (
      <LazySection minHeight={300}><HomeMarketFaq items={faq} /></LazySection>
    ),
    guide: (
      <LazySection minHeight={200}><HowItWorksStrip onLearnMore={() => setShowHowItWorks(true)} /></LazySection>
    ),
  };

  return <MotionConfig reducedMotion="user">
    {(isError || (initialLoadFailed && !products.length)) && <div role="status" className="home-update-notice">Məhsullar yenilənmədi. Yenidən yoxlamaq üçün <button onClick={() => void refetch()}>cəhd edin</button>.</div>}
    {layout.map(({ id, width, spacing, device }) => sections[id] && (
      <div key={id} className="home-section-placement" data-width={width} data-spacing={spacing} data-device={device}>
        {sections[id]}
      </div>
    ))}
    <SocialFollow />
    {storySession && <FreshTodayStoryModal open initialIndex={storySession.index} onClose={() => setStorySession(null)} items={storySession.items} />}
    {showHowItWorks && <HowItWorksModal open onClose={() => setShowHowItWorks(false)} />}
  </MotionConfig>;
}
