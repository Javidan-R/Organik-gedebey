'use client';

import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { MotionConfig } from '@/lib/motion';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowRight, RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import { useStorefrontCatalog } from '@/hooks/useStorefrontCatalog';
import { useCatalogStoreSync } from '@/hooks/useCatalogStoreSync';
import { homeCatalogLimit } from '@/lib/data/catalog-client';
import { useRecentViewed } from '@/hooks/useRecentViewed';
import { useBelowBreakpoint } from '@/hooks/useIsMobile';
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
import { resolveHomeSections, homeSectionEnabled, isHomeSectionVisible, type HomeSectionId } from '@/lib/storefront/home-layout';
import { RusticProductCard } from '@/components/ui/organisms/RusticProductCard';
import { TrustAndUSPStrip } from '@/components/ui/molecules/TrustAndUSPStrip';
import { HowItWorksStrip } from '@/components/ui/molecules/HowItWorksStrip';
import {
  HomeDeliveryProgress,
  HomeVillageStory,
  HomeMarketFaq,
} from '@/components/ui/organisms/HomeMarketing';
import { HomeTablePlanner } from '@/components/storefront/table/HomeTablePlanner';
import { HomeShoppingGuide } from './HomeShoppingGuide';
import { HomePastureCallToAction, HomeTestimonials, HomeValues } from '@/components/ui/organisms/HomePastureSections';
import { LazySection, RevealItem } from '@/components/ui/molecules/LazySection';
import { HomePageIntro } from './HomePageIntro';
import { HomeSectionFrame } from '@/components/storefront/home/HomeSectionFrame';
import { SocialFollow } from '@/components/storefront/SocialFollow';

const HomePhotoStories = dynamic(
  () => import('@/components/ui/organisms/HomePhotoStories').then(m => m.HomePhotoStories),
  { ssr: false, loading: () => <div className="home-lazy-placeholder" style={{ minHeight: 320 }} role="status">Hekayələr yüklənir…</div> },
);
const BasketIdeasCatalog = dynamic(
  () => import('@/components/ui/organisms/BasketIdeasCatalog').then(m => m.BasketIdeasCatalog),
  { ssr: false, loading: () => <div className="home-lazy-placeholder" style={{ minHeight: 380 }} role="status">Səbətlər yüklənir…</div> },
);
const RegionCollection = dynamic(
  () => import('@/components/ui/organisms/RegionCollection').then(m => m.RegionCollection),
  { ssr: false, loading: () => <div className="home-lazy-placeholder" style={{ minHeight: 640 }} role="status">Bölgələr yüklənir…</div> },
);
const HowItWorksModal = dynamic(
  () => import('@/components/ui/molecules/HowItWorksModal').then(m => m.HowItWorksModal),
  { ssr: false },
);
const FreshTodayStoryModal = dynamic(
  () => import('@/components/ui/molecules/FreshTodayStoryModal').then(m => m.FreshTodayStoryModal),
  { ssr: false },
);

const productTabs = [
  { id: 'recommended', title: 'Sizin üçün' },
  { id: 'new', title: 'Yeni gələnlər' },
  { id: 'popular', title: 'Ən sevilənlər' },
] as const;

type Tab = typeof productTabs[number]['id'];

interface HomePageClientProps {
  initialData: { products: Product[]; categories: Category[] };
  initialLoadFailed?: boolean;
  leadingHero?: boolean;
  settings: HomeSettings;
  referenceTime: number;
}

// ── Expert Rendering: Tək atomik UI state maşını ──
interface HomeUIState {
  activeTab: Tab;
  search: string;
  inStockOnly: boolean;
  showHowItWorks: boolean;
  storySession: { items: Product[]; index: number } | null;
}

type HomeUIAction =
  | { type: 'SET_TAB'; tab: Tab }
  | { type: 'SET_SEARCH'; value: string }
  | { type: 'SET_IN_STOCK'; checked: boolean }
  | { type: 'RESET_FILTERS' }
  | { type: 'SET_HOW_IT_WORKS'; open: boolean }
  | { type: 'OPEN_STORY'; session: { items: Product[]; index: number } }
  | { type: 'CLOSE_STORY' };

const initialUIState: HomeUIState = {
  activeTab: 'recommended',
  search: '',
  inStockOnly: false,
  showHowItWorks: false,
  storySession: null,
};

function homeUIReducer(state: HomeUIState, action: HomeUIAction): HomeUIState {
  switch (action.type) {
    case 'SET_TAB':
      return state.activeTab === action.tab ? state : { ...state, activeTab: action.tab };
    case 'SET_SEARCH':
      return state.search === action.value ? state : { ...state, search: action.value };
    case 'SET_IN_STOCK':
      return state.inStockOnly === action.checked ? state : { ...state, inStockOnly: action.checked };
    case 'RESET_FILTERS':
      return state.search === '' && !state.inStockOnly ? state : { ...state, search: '', inStockOnly: false };
    case 'SET_HOW_IT_WORKS':
      return state.showHowItWorks === action.open ? state : { ...state, showHowItWorks: action.open };
    case 'OPEN_STORY':
      return state.storySession ? state : { ...state, storySession: action.session };
    case 'CLOSE_STORY':
      return state.storySession === null ? state : { ...state, storySession: null };
    default:
      return state;
  }
}

const BREAKFAST_FALLBACK_RE = /bal|qaymaq|pendir|yağ|yumurta|qatıq/i;

const HomeProductList = memo(function HomeProductList({
  products,
  limit,
}: {
  products: Product[];
  limit?: number;
}) {
  const addToCart = useApp(s => s.addToCart);
  const items = useMemo(
    () => (limit === undefined ? products : products.slice(0, limit)),
    [products, limit],
  );

  return (
    <div className="home-product-grid grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4 lg:gap-5">
      {items.map((product, index) => (
        <RevealItem key={product.id} as="div" className="home-product-reveal min-w-0" index={index}>
          <RusticProductCard product={product} currency="AZN" addToCart={addToCart} index={index} />
        </RevealItem>
      ))}
    </div>
  );
});

export function HomePageClient({
  initialData,
  settings,
  referenceTime,
  initialLoadFailed = false,
  leadingHero = false,
}: HomePageClientProps) {
  const { data: liveData, isError, isFetchedAfterMount, isFetching, isLoading, refetch } =
    useStorefrontCatalog(initialData, homeCatalogLimit);

  const data = liveData ?? initialData;
  const products = data.products;
  const testimonials = useApp(s => s.storefrontConfig.testimonials);
  const faq = useApp(s => s.storefrontConfig.faq);

  const [wishlist] = useWishlist();
  const [recentViewed] = useRecentViewed(products);
  const [ui, dispatch] = useReducer(homeUIReducer, initialUIState);
  const deferredSearch = useDeferredValue(ui.search);

  useCatalogStoreSync('home', products, { categories: data.categories, mode: 'upsert' });

  const collections = useMemo(() => {
    const active = products.filter(p => !p.archived);
    const viewedIds = recentViewed.map(p => p.id);
    const recommended = active
      .map(product => ({ product, score: scoreProduct(product, viewedIds, wishlist) }))
      .sort((a, b) => Number(Boolean(b.product.isFeatured)) - Number(Boolean(a.product.isFeatured)) || b.score - a.score)
      .map(({ product }) => product);

    const breakfast = filterBreakfastProducts(active);

    return {
      recommended,
      new: [...active].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      popular: [...active].sort((a, b) => (b.reviews?.length ?? 0) - (a.reviews?.length ?? 0)),
      discounted: active.filter(p => {
        const offer = productOffer(p);
        return offer.available && offer.discountPercent > 0;
      }),
      mustTry: active.filter(p => p.isFeatured || p.statusTags?.includes('mustTry')),
      featured: active.filter(p => p.isFeatured || p.featured),
      breakfast: (breakfast.length ? breakfast : recommended.filter(p => BREAKFAST_FALLBACK_RE.test(p.name))).slice(0, 4),
      hasBreakfastMatch: breakfast.length > 0 || recommended.some(p => BREAKFAST_FALLBACK_RE.test(p.name)),
      gedebey: filterProductsByRegion(active, GEDEBEY_REGION_VARIANTS),
      wishlist: active.filter(p => wishlist.includes(p.id)),
    };
  }, [products, recentViewed, wishlist]);

  const visibleProducts = useMemo(() => {
    const query = deferredSearch.trim().toLocaleLowerCase('az');
    return collections[ui.activeTab]
      .filter(p =>
        (!query || p.name.toLocaleLowerCase('az').includes(query)) &&
        (!ui.inStockOnly || productOffer(p).available),
      )
      .slice(0, 8);
  }, [collections, ui.activeTab, deferredSearch, ui.inStockOnly]);

  const newArrivals = useMemo(
    () => selectFreshArrivals(products, referenceTime).slice(0, 10),
    [products, referenceTime],
  );

  const layout = useMemo(
    () => resolveHomeSections(settings.homeSectionLayout).filter(section => section.visible && homeSectionEnabled(section.id, settings)),
    [settings],
  );
  const mobile = useBelowBreakpoint(768);
  const shown = useMemo(() => new Set(layout.filter(section => isHomeSectionVisible(section, mobile)).map(section => section.id)), [layout, mobile]);
  const freshPlacement = useMemo(() => layout.find(section => section.id === 'fresh'), [layout]);

  const autoStoryOpened = useRef(false);

  useEffect(() => {
    if (
      autoStoryOpened.current ||
      !newArrivals.length ||
      !isHomeSectionVisible(freshPlacement, false) ||
      window.matchMedia('(max-width: 767px)').matches ||
      window.location.hash ||
      window.scrollY > 40
    ) {
      return;
    }

    const key = 'yaylaq-fresh-autopen-at';
    try {
      const last = Number(window.localStorage.getItem(key) || 0);
      if (Date.now() - last < 3 * 60 * 60 * 1000) return;
    } catch {
      return;
    }

    const timer = window.setTimeout(() => {
      if (document.hidden || window.location.hash || window.scrollY > 40 || window.matchMedia('(max-width: 767px)').matches) {
        return;
      }
      autoStoryOpened.current = true;
      try {
        window.localStorage.setItem(key, String(Date.now()));
      } catch { /* Optional storage */ }
      dispatch({ type: 'OPEN_STORY', session: { items: newArrivals, index: 0 } });
    }, 1600);

    const cancel = () => window.clearTimeout(timer);
    window.addEventListener('pointerdown', cancel, { once: true, passive: true });
    window.addEventListener('keydown', cancel, { once: true });
    window.addEventListener('scroll', cancel, { once: true, passive: true });
    return () => {
      cancel();
      window.removeEventListener('pointerdown', cancel);
      window.removeEventListener('keydown', cancel);
      window.removeEventListener('scroll', cancel);
    };
  }, [newArrivals, freshPlacement]);

  const stories = useMemo<FreshStoryItem[]>(
    () =>
      newArrivals.map(p => ({
        id: p.id,
        productName: p.name,
        farmName: p.originRegion || 'Yaylaq',
        region: p.originRegion || 'Azərbaycan',
        farmerInitials: (p.originRegion || 'Yaylaq').slice(0, 2).toLocaleUpperCase('az'),
        imageSrc: getFirstImageUrl(p),
        imageEmoji: '🌿',
        pricePerUnit: `${productDisplayPrice(p).toFixed(2)} ₼`,
        description: p.shortDescription || p.description,
        isNew: p.isNewArrival,
        isBestSeller: p.isFeatured,
      })),
    [newArrivals],
  );

  const handleOpenStory = useCallback(
    (index: number) => dispatch({ type: 'OPEN_STORY', session: { items: newArrivals, index } }),
    [newArrivals],
  );
  const handleCloseStory = useCallback(() => dispatch({ type: 'CLOSE_STORY' }), []);
  const handleOpenHowItWorks = useCallback(() => dispatch({ type: 'SET_HOW_IT_WORKS', open: true }), []);
  const handleCloseHowItWorks = useCallback(() => dispatch({ type: 'SET_HOW_IT_WORKS', open: false }), []);
  const handleRefetch = useCallback(() => void refetch(), [refetch]);

  const handleTabKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const idx = productTabs.findIndex(tab => tab.id === ui.activeTab);
      const count = productTabs.length;
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? count - 1
            : event.key === 'ArrowLeft'
              ? (idx - 1 + count) % count
              : event.key === 'ArrowRight'
                ? (idx + 1) % count
                : -1;
      if (next < 0) return;
      event.preventDefault();
      dispatch({ type: 'SET_TAB', tab: productTabs[next].id });
      event.currentTarget.querySelectorAll('button')[next]?.focus();
    },
    [ui.activeTab],
  );

  const sections: Record<HomeSectionId, ReactNode> = {
    hero: leadingHero ? null : layout[0]?.id === 'hero' ? <HomePageIntro settings={settings} /> : <LazySection minHeight={680}><HomePageIntro settings={settings} /></LazySection>,
    social: <SocialFollow />,
    values: <HomeValues />,
    shopping: (
      <HomeShoppingGuide
        showTable={settings.heroTableEnabled !== false && shown.has('table')}
        showCatalogAnchor={shown.has('catalog')}
      />
    ),
    fresh: (
      <FreshTodayStoryBar
        title="Kənddən yeni gələnlər"
        stories={stories}
        onOpenStory={handleOpenStory}
      />
    ),
    categories: (
      <CategoryStrip
        categories={data.categories}
        loading={isLoading || (isFetching && !data.categories.length)}
        failed={isError || (initialLoadFailed && !isFetchedAfterMount)}
        retry={handleRefetch}
      />
    ),
    delivery: <HomeDeliveryProgress />,
    stories:
      settings.heroPhotoStoriesEnabled !== false && (
        <LazySection minHeight={320}>
          <HomePhotoStories settings={settings} />
        </LazySection>
      ),
    featured:
      collections.featured.length > 0 && (
        <SectionBlock
          id="featured"
          title="Seçilmiş məhsullar"
          subtitle="Kənd incilərindən seçilən məhsullar"
          href="/products"
          badge="Seçim"
        >
          <HomeProductList products={collections.featured} limit={4} />
        </SectionBlock>
      ),
    catalog: (
      <SectionBlock
        id="tabbed"
        title="Məhsul seçimləri"
        subtitle="Kəndin sevilən dadları, zövqünüzə uyğun seçimlər"
        badge="Sizin üçün"
        href="/products"
      >
        <div className="home-shop-toolbar">
          <div
            className="home-product-tabs"
            role="tablist"
            aria-label="Məhsul seçimləri"
            onKeyDown={handleTabKeyDown}
          >
            {productTabs.map(tab => (
              <button
                type="button"
                key={tab.id}
                role="tab"
                id={`home-tab-${tab.id}`}
                tabIndex={ui.activeTab === tab.id ? 0 : -1}
                aria-selected={ui.activeTab === tab.id}
                aria-controls="home-tab-panel"
                onClick={() => dispatch({ type: 'SET_TAB', tab: tab.id })}
              >
                {tab.title}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="home-refresh ui-icon-button"
            onClick={handleRefetch}
            disabled={isFetching}
            aria-label="Məhsulları yenilə"
          >
            <RefreshCw size={18} className={isFetching ? 'animate-spin' : ''} />
          </button>
        </div>

        <div className="home-search-row">
          <label className="home-product-search ui-field">
            <Search size={19} />
            <input
              type="search"
              value={ui.search}
              onChange={e => dispatch({ type: 'SET_SEARCH', value: e.target.value })}
              placeholder="Hansı kənd dadını axtarırsınız?"
              aria-label="Ana səhifədəki məhsullarda axtar"
            />
          </label>
          <label className="home-stock-filter">
            <SlidersHorizontal size={17} />
            <input
              type="checkbox"
              checked={ui.inStockOnly}
              onChange={e => dispatch({ type: 'SET_IN_STOCK', checked: e.target.checked })}
            />{' '}
            Yalnız stokda olanlar
          </label>
        </div>

        <div id="home-tab-panel" role="tabpanel" aria-labelledby={`home-tab-${ui.activeTab}`}>
          {!products.length && isFetching ? (
            <p role="status" className="home-empty">Məhsullar yüklənir…</p>
          ) : visibleProducts.length ? (
            <HomeProductList products={visibleProducts} />
          ) : (
            <div className="home-empty">
              <span aria-hidden="true">🧺</span>
              <h3>Bu seçimdə məhsul tapılmadı</h3>
              <p>Axtarış sözünü və ya stok filtrini dəyişin.</p>
              <button onClick={() => dispatch({ type: 'RESET_FILTERS' })}>Seçimləri sıfırla</button>
            </div>
          )}
        </div>

        <Link
          href={ui.search.trim() ? `/products?${new URLSearchParams({ q: ui.search.trim() })}` : '/products'}
          className="home-catalog-link"
        >
          {ui.search.trim() ? 'Bütün kataloqda axtar' : 'Bütün kənd nemətlərini kəşf et'} <ArrowRight size={17} />
        </Link>
      </SectionBlock>
    ),
    regions:
      settings.heroRegionCollectionEnabled !== false && (
        <LazySection minHeight={640}>
          <RegionCollection showcase regionSettings={settings.productRegions} />
        </LazySection>
      ),
    table:
      settings.heroTableEnabled !== false && (
        <HomeTablePlanner products={products} />
      ),
    gifts: (
      <LazySection minHeight={380}>
        <BasketIdeasCatalog variant="preview" />
      </LazySection>
    ),
    wishlist:
      collections.wishlist.length > 0 && (
        <SectionBlock
          id="wishlist"
          title="Bəyəndiklərin"
          subtitle="Sevimli dadlarınıza yenidən baxın"
          href="/account/wishlist"
        >
          <HomeProductList products={collections.wishlist} limit={4} />
        </SectionBlock>
      ),
    deals:
      collections.discounted.length > 0 && (
        <SectionBlock
          id="discounted"
          title="Dağ məhsullarında endirim"
          subtitle="Hazırda endirimdə olan məhsullar"
          href="/products?sale=1"
          badge="Sərfəli seçim"
        >
          <HomeProductList products={collections.discounted} limit={4} />
        </SectionBlock>
      ),
    breakfast: (
      <SectionBlock
        id="breakfast"
        title="Səhər süfrəsi"
        subtitle="Bal, qaymaq, pendir — doğma kənd səhərlərinin dadı"
        href="/products?tag=səhər%20yeməyi"
        badge="Süfrə hazırdır"
      >
        <HomeProductList products={collections.breakfast} />
        {!collections.hasBreakfastMatch && (
          <Link className="home-catalog-link" href="/products">
            Səhər süfrəsi üçün məhsul seç <ArrowRight size={16} />
          </Link>
        )}
      </SectionBlock>
    ),
    gedebey:
      collections.gedebey.length > 0 && (
        <SectionBlock
          id="gedebey"
          title="Gədəbəy eksklüziv"
          subtitle="Dağ kəndlərindən süfrənizə gələn dadlar"
          href="/products"
          badge="Dağ kəndi"
        >
          <HomeProductList products={collections.gedebey} limit={4} />
        </SectionBlock>
      ),
    mustTry:
      collections.mustTry.length > 0 && (
        <SectionBlock
          id="must-try"
          title="Mütləq dadılmalı"
          subtitle="Kənd süfrəsi üçün seçilən xüsusi dadlar"
          href="/products?tag=mustTry"
          badge="Favoritlər"
        >
          <HomeProductList products={collections.mustTry} limit={4} />
        </SectionBlock>
      ),
    village: (
      <LazySection minHeight={460}>
        <HomeVillageStory settings={settings} />
      </LazySection>
    ),
    trust: (
      <LazySection minHeight={180}>
        <TrustAndUSPStrip />
      </LazySection>
    ),
    popular: (
      <SectionBlock
        id="popular"
        title="Ən çox sevilənlər"
        subtitle="Müştəri rəylərinə görə önə çıxan kənd dadları"
        href="/products?sort=rating"
      >
        <HomeProductList products={collections.popular} limit={4} />
      </SectionBlock>
    ),
    recent:
      recentViewed.length > 0 && (
        <SectionBlock
          id="recent-viewed"
          title="Son baxdıqlarınız"
          subtitle="Bəyəndiyiniz dadlara qaldığınız yerdən davam edin"
        >
          <HomeProductList products={recentViewed} limit={4} />
        </SectionBlock>
      ),
    testimonials: (
      <LazySection minHeight={340}>
        <HomeTestimonials items={testimonials} />
      </LazySection>
    ),
    invitation: (
      <LazySection minHeight={380}>
        <HomePastureCallToAction />
      </LazySection>
    ),
    faq: (
      <LazySection minHeight={300}>
        <HomeMarketFaq items={faq} />
      </LazySection>
    ),
    guide: (
      <LazySection minHeight={200}>
        <HowItWorksStrip onLearnMore={handleOpenHowItWorks} />
      </LazySection>
    ),
  };

  return (
    <MotionConfig reducedMotion="user">
      {(isError || (initialLoadFailed && !products.length)) && (
        <div role="status" className="home-update-notice">
          Məhsullar yenilənmədi. Yenidən yoxlamaq üçün <button onClick={handleRefetch}>cəhd edin</button>.
        </div>
      )}
      {layout.map((placement, index) => <HomeSectionFrame key={placement.id} placement={placement} index={index}>{sections[placement.id]}</HomeSectionFrame>)}
      {ui.storySession && (
        <FreshTodayStoryModal
          open
          initialIndex={ui.storySession.index}
          onClose={handleCloseStory}
          items={ui.storySession.items}
        />
      )}
      {ui.showHowItWorks && <HowItWorksModal open onClose={handleCloseHowItWorks} />}
    </MotionConfig>
  );
}