// src/components/HeaderClient.tsx
// Production-ready, tam, qısaldılmamış versiya

'use client';

import { useShallow } from 'zustand/react/shallow';
import Link from 'next/link';
import Image from '@/components/StorefrontImage';
import CategoryImage from '@/components/StorefrontImage';
import { categoryPhoto } from '@/lib/storefront/category-photo';
import { usePathname } from 'next/navigation';
import {
  useEffect,
  useMemo,
  useState,
  useRef,
  useCallback,
} from 'react';
import {
  motion,
  AnimatePresence,
  MotionConfig,
  useReducedMotion,
} from '@/lib/motion';
import {
  Search,
  ShoppingCart,
  User,
  ChevronRight,
  ChevronDown,
  Grid2X2,
  Phone,
  MessageCircle,
  Sparkles,
  Store,
  MapPin,
  Clock,
  BadgePercent,
  Home,
  Heart,
  Package,
  Menu as MenuIcon,
  Tag,
} from 'lucide-react';

import { useApp } from '@/lib/store';
import { useBasketStore } from '@/stores/basketStore';
import { useBelowBreakpoint } from '@/hooks/useIsMobile';
import dynamic from 'next/dynamic';
import { MAIN_NAV_ITEMS } from '@/const/navigation';
import { storefrontContacts } from '@/lib/storefront-contact';
import { pickupOpeningHours } from '@/lib/commerce/pickup';
import './storefront-header.css';
import { MobileStoreMenu } from './MobileStoreMenu';
import type { Category } from '@/lib/types';

const SearchOverlay = dynamic(() => import('@/components/ui/molecules/SearchOverlay').then(module => module.SearchOverlay));

// ──────────────────────────────────────────────────────────────────
// Sub-komponentlər (təkmilləşdirilmiş)
// ──────────────────────────────────────────────────────────────────

const HEADER_NAV_ICONS: Record<string, typeof Home> = {
  home: Home, products: Grid2X2, baskets: ShoppingCart, cart: ShoppingCart,
  account: User, user: User, search: Search, heart: Heart, wishlist: Heart,
  package: Package, tag: Tag, sale: Tag, menu: MenuIcon,
};

/** Promo Banner – autoplay, pause on hover, accessibility */
type HeaderPromotion = { text?: string; color?: string; link?: string };

const promotionColors: Record<string, string> = {
  'from-emerald-600 to-teal-600': 'emerald',
  'from-orange-500 to-red-500': 'harvest',
};

function PromotionContent({ banner }: { banner: HeaderPromotion }) {
  const text = banner.text;
  const href = banner.link?.trim();
  return href && /^\/(?![/\\])/.test(href) && !/[\u0000-\u001f\\]/.test(href)
    ? <Link href={href} className="truncate underline underline-offset-2">{text}</Link>
    : <span className="truncate">{text}</span>;
}

const PromoBanner = ({
  banners,
  activeIndex,
}: {
  banners?: HeaderPromotion[];
  activeIndex?: number;
}) => {
  if (!banners?.length || activeIndex == null) return null;

  const banner = banners[activeIndex % banners.length];
  return (
    <div className="relative overflow-hidden">
      <AnimatePresence mode="wait">
        <motion.div
          key={activeIndex}
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ duration: 0.5, ease: 'easeInOut' }}
          className="yaylaq-header-promo"
          data-promotion-palette={promotionColors[banner.color ?? '']}
        >
          <div className="container-page flex items-center justify-center py-1.5 text-[11px] font-semibold tracking-wide">
            <Sparkles className="w-3.5 h-3.5 mr-2 animate-pulse" />
            <PromotionContent banner={banner} />
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

const MobilePromotions = ({ banners }: { banners: HeaderPromotion[] }) => (
  <div className="lg:hidden">
    {banners.slice(0, 2).map((banner, index) => (
      <div key={`${banner.text}-${index}`} className="yaylaq-header-promo" data-promotion-palette={promotionColors[banner.color ?? '']}>
        <div className="flex items-center justify-center px-4 py-1 text-center text-[11px] font-semibold leading-tight">
          <Sparkles className="mr-1.5 size-3 shrink-0" aria-hidden="true" />
          <PromotionContent banner={banner} />
        </div>
      </div>
    ))}
  </div>
);

/** Kateqoriya Dropdown – təkmilləşdirilmiş, scrollable, responsive */
const CategoryDropdown = ({
  categories,
  topCategories,
  moreCategories,
  isOpen,
  onToggle,
  onClose,
}: {
  categories: Category[];
  topCategories: Category[];
  moreCategories: Category[];
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}) => {
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Click outside – bağlanma
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  // ESC düyməsi ilə bağlanma
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); dropdownRef.current?.querySelector('button')?.focus(); }
    };
    if (isOpen) document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={onToggle}
        className={`relative px-4 py-2 text-[13px] font-semibold transition-all duration-200 rounded-xl flex items-center gap-1.5 group focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 ${
          isOpen
            ? 'text-white bg-gradient-to-r from-emerald-600 to-green-600 shadow-lg'
            : 'text-gray-600 hover:text-emerald-700 hover:bg-emerald-50/50'
        }`}
        aria-expanded={isOpen}
        aria-controls="header-category-panel"
      >
        <Grid2X2 className="w-4 h-4" />
        <motion.span whileHover={{ scale: 1.03 }}>Kateqoriyalar</motion.span>
        <motion.span animate={{ rotate: isOpen ? 180 : 0 }}>
          <ChevronDown className="w-3.5 h-3.5" />
        </motion.span>
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            id="header-category-panel"
            className="header-category-panel"
            style={{ maxHeight: '80vh', overflowY: 'auto' }}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-store-tint flex items-center justify-center">
                  <Grid2X2 className="w-4 h-4 text-emerald-600" />
                </div>
                <div>
                  <p className="text-sm font-black text-gray-900">Kateqoriyalar</p>
                  <p className="text-[10px] text-gray-400">{categories.length} kateqoriya</p>
                </div>
              </div>
              <Link
                href="/categories"
                onClick={onClose}
                className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1 hover:underline"
              >
                Hamısı <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="header-category-tiles">
              {topCategories.map((category, index) => (
                <motion.div key={category.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * .035 }}>
                  <Link href={`/categories/${category.slug || category.id}`} onClick={onClose} prefetch={false}>
                    <span><CategoryImage src={category.image || category.imageUrl || ''} fallback={categoryPhoto(category)} alt="" fill sizes="54px" /></span>
                    <strong>{category.name}</strong>
                  </Link>
                </motion.div>
              ))}
            </div>
            {/* Digər kateqoriyalar */}
            {moreCategories.length > 0 && (
              <div className="border-t border-gray-100 pt-3">
                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  Digər kateqoriyalar
                </p>
                <div className="grid grid-cols-2 gap-1 max-h-48 overflow-y-auto custom-scrollbar">
                  {moreCategories.map((c) => (
                    <Link
                      key={c.id}
                      href={`/categories/${c.slug}`}
                      onClick={onClose}
                      className="flex items-center gap-2 px-3 py-2 text-[13px] text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg transition-colors"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 group-hover:bg-emerald-500" />
                      <span className="truncate">{c.name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {/* Footer – açar sözlər və bütün məhsullar */}
            <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] text-gray-500">
                <span className="w-3 h-3 rounded-full bg-gray-300" />
                Məhsullar kateqoriyalara görə təsnif edilib
              </div>
              <Link
                href="/products"
                onClick={onClose}
                className="text-[11px] font-bold text-emerald-600 flex items-center gap-1 hover:underline"
              >
                Bütün məhsullar <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

function HeaderBrand({ brand, compact = false }: {
  brand: { name: string; logo: string };
  compact?: boolean;
}) {
  return (
    <Link href="/" className="yaylaq-header-brand flex min-w-0 items-center gap-2 lg:gap-3">
      <span className="shrink-0 rounded-ui border border-ui-line bg-ui-surface p-0.5 shadow-ui">
        <Image src={brand.logo} fallback="/yaylaq-mark.jpg" alt=""
          width={compact ? 32 : 56} height={compact ? 32 : 56}
          className={compact ? 'size-8 object-contain' : 'size-14 object-contain'}
          priority={!compact} />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate">{brand.name}</span>
        <span className="truncate text-[.57rem] font-bold uppercase lg:text-xs">Təbii dağ məhsulları</span>
      </span>
    </Link>
  );
}

interface HeaderClientProps {
  categories: Category[];
  brand: { name: string; logo: string };
  initialPromoBanners: HeaderPromotion[];
  navItems?: { label: string; href: string; icon?: string }[];
}

export function HeaderClient({ categories, brand, initialPromoBanners, navItems: customNavItems }: HeaderClientProps) {
  const pathname = usePathname();
  const isMobile = useBelowBreakpoint(1024);
  const reduceMotion = useReducedMotion();

  // Store məlumatları (optimallaşdırılmış)
  const storefrontConfig = useApp(useShallow(({ storefrontConfig }) => ({
    contactPhone: storefrontConfig.contactPhone,
    socialWhatsapp: storefrontConfig.socialWhatsapp,
    socialLinks: storefrontConfig.socialLinks,
    working_hours: storefrontConfig.working_hours,
  })));
  const productCount = useApp(state => state.cart.reduce((sum, item) => sum + (item.qty || 0), 0));
  const basketCount = useBasketStore(state => state.items.reduce((sum, item) => sum + item.quantity, 0));

  const desktopNavItems = useMemo(() => {
    if (!customNavItems?.length) return MAIN_NAV_ITEMS;
    return customNavItems.map((item, index) => ({
      key: `custom-${index}`,
      label: item.label,
      href: item.href,
      icon: item.icon ? HEADER_NAV_ICONS[item.icon.toLowerCase()] : undefined,
    }));
  }, [customNavItems]);
  const cartCount = productCount + basketCount;

  const { phone, links } = storefrontContacts(storefrontConfig);
  const whatsappUrl = links[0].href;
  const pickupHours = pickupOpeningHours(storefrontConfig?.working_hours);

  // The server sends the ordered list so hydration is independent of browser locale data.
  const topCategories = categories.slice(0, 8);
  const moreCategories = categories.slice(8);

  // UI state
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [activePromoIndex, setActivePromoIndex] = useState(0);
  const scrollRef = useRef<HTMLElement>(null);

  // Promo banner rotasiyası (pause on hover ilə)
  const [isPromoPaused, setIsPromoPaused] = useState(false);

  useEffect(() => {
    if (isMobile || reduceMotion || isPromoPaused || initialPromoBanners.length <= 1) return;
    const interval = setInterval(
      () => setActivePromoIndex((prev) => (prev + 1) % initialPromoBanners.length),
      5000
    );
    return () => clearInterval(interval);
  }, [initialPromoBanners.length, isPromoPaused, isMobile, reduceMotion]);

  // Scroll effekti
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Mobil kateqoriya lentində aktiv elementi mərkəzə gətir
  useEffect(() => {
    if (!scrollRef.current || !isMobile) return;
    const activeEl = scrollRef.current.querySelector('[data-active="true"]');
    if (activeEl) {
      const strip = scrollRef.current;
      const left = activeEl.getBoundingClientRect().left - strip.getBoundingClientRect().left;
      strip.scrollTo({ left: strip.scrollLeft + left - (strip.clientWidth - activeEl.clientWidth) / 2, behavior: 'instant' });
    }
  }, [pathname, topCategories, isMobile, reduceMotion]);

  // Handlerlər
  const closeCategories = useCallback(() => setCategoriesOpen(false), []);
  const closeMobile = useCallback(() => setMobileOpen(false), []);


  // ─── Desktop Layout ──────────────────────────────────────────
  const desktop = (
      <div className="storefront-header-desktop">
        <motion.header
          initial={false}
          className="yaylaq-header sticky top-0 z-50" data-scrolled={scrolled}
        >
          {/* Promo banner – pause on hover */}
          <div
            onMouseEnter={() => setIsPromoPaused(true)}
            onMouseLeave={() => setIsPromoPaused(false)}
            onFocus={() => setIsPromoPaused(true)}
            onBlur={() => setIsPromoPaused(false)}
          >
            <PromoBanner banners={initialPromoBanners} activeIndex={activePromoIndex} />
          </div>

          <div
            className={`border-b backdrop-blur-xl transition-all duration-300 ${
              scrolled
                ? 'bg-white/95 shadow-lg shadow-emerald-500/5'
                : 'bg-white/80'
            }`}
          >
            {/* Top bar (yalnız desktop) */}
            <div className="yaylaq-header-top hidden lg:flex items-center justify-between text-[11px] px-6 py-1.5">
              <div className="flex items-center gap-4 text-gray-600">
                <div className="flex items-center gap-1.5">
                  <Store className="w-3 h-3 text-emerald-600" />
                  <Link href="/about-us">Azərbaycanın kənd nemətləri</Link>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3 h-3 text-emerald-600" />
                  <Link href="/delivery">Çatdırılma və təhvil</Link>
                </div>
                {pickupHours && <div className="flex items-center gap-1.5">
                  <Clock className="w-3 h-3 text-emerald-600" />
                  <span>Mağaza · {pickupHours.startTime}–{pickupHours.endTime}</span>
                </div>}
              </div>
              <div className="flex items-center gap-4 text-gray-600">
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3 h-3 text-emerald-600" />
                  <a href={`tel:${phone}`} className="font-semibold hover:text-emerald-700">
                    {phone}
                  </a>
                </div>
                <div className="flex items-center gap-1.5">
                  <MessageCircle className="w-3 h-3 text-emerald-600" />
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="hover:text-emerald-700">
                    WhatsApp
                  </a>
                </div>
                <div className="h-4 w-px bg-gray-200" />
                <Link
                  href="/products?sale=1"
                  className="flex items-center gap-1 text-red-600 font-semibold hover:text-red-700"
                >
                  <BadgePercent className="w-3 h-3" /> Endirimlər
                </Link>
              </div>
            </div>

            {/* Əsas row – logo, nav, actions */}
            <motion.div
              animate={{ height: scrolled ? 68 : 84 }}
              transition={{ type: 'spring', stiffness: 200, damping: 26 }}
              className="flex items-center justify-center"
            >
              <div className="yaylaq-header-main container-page flex h-full items-center justify-between gap-4">
                {/* Logo */}
                <motion.div
                  initial={false}
                  className="flex items-center gap-16 shrink-0"
                >
                  <HeaderBrand brand={brand} />
                </motion.div>

                {/* Navigation (desktop) */}
                <nav className="yaylaq-header-nav hidden lg:flex items-center gap-1" aria-label="Əsas menyu">
                  {desktopNavItems.map((item) => {
                    const isActive = pathname === item.href || (item.href !== '/' && Boolean(item.href) && pathname.startsWith(`${item.href}/`));
                    return (
                      <Link
                        key={item.key}
                        href={item.href ?? '/'}
                        aria-current={isActive ? 'page' : undefined}
                        className="relative px-4 py-2 text-[13px] font-semibold transition-all duration-200 rounded-xl flex items-center gap-1.5 group focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
                      >
                        <span className="relative z-10 flex items-center gap-1.5">
                          {item.icon && (
                            <motion.span
                              whileHover={{ rotate: [0, -10, 10, 0] }}
                              transition={{ duration: 0.4 }}
                              className="inline-block"
                            >
                              <item.icon className="w-4 h-4" />
                            </motion.span>
                          )}
                          <motion.span
                            whileHover={{ scale: 1.05 }}
                            transition={{ type: 'spring', stiffness: 300 }}
                            className="relative"
                          >
                            {item.label}
                          </motion.span>
                        </span>
                        {isActive && (
                          <motion.div
                            layoutId="desktop-nav-indicator"
                            className="yaylaq-header-active absolute inset-0 rounded-xl -z-0"
                            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                          />
                        )}
                        {!isActive && (
                          <motion.div
                            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-0 h-0.5 bg-emerald-500 rounded-full group-hover:w-8 transition-all duration-300"
                            transition={{ type: 'spring', stiffness: 300 }}
                          />
                        )}
                      </Link>
                    );
                  })}
                  <CategoryDropdown
                    categories={categories}
                    topCategories={topCategories}
                    moreCategories={moreCategories}
                    isOpen={categoriesOpen}
                    onToggle={() => setCategoriesOpen((v) => !v)}
                    onClose={closeCategories}
                  />
                </nav>

                {/* Right actions */}
                <div className="yaylaq-header-tools flex items-center gap-2 shrink-0">
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setSearchOpen(true)}
                    className="relative p-2.5 rounded-xl bg-gray-50 hover:bg-gray-100 transition-all"
                    aria-label="Axtarış"
                  >
                    <Search className="w-5 h-5 text-gray-600 hover:text-emerald-600 transition-colors" />
                  </motion.button>
                  <Link href="/cart" aria-label={`Səbət, ${cartCount} məhsul`} className="relative">
                    <motion.div
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className="relative p-2.5 rounded-xl bg-store-tint hover:shadow-md transition-all"
                    >
                      <ShoppingCart className="w-5 h-5 text-store-ink" />
                      {cartCount > 0 && (
                        <motion.span
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-black min-w-[20px] h-5 px-1 rounded-full flex items-center justify-center border-2 border-white shadow-lg"
                        >
                          {cartCount > 99 ? '99+' : cartCount}
                        </motion.span>
                      )}
                    </motion.div>
                  </Link>
                  <Link href="/account" aria-label="Hesabım">
                    <motion.div
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className="p-2.5 rounded-xl bg-gray-50 hover:bg-gray-100 transition-all"
                    >
                      <User className="w-5 h-5 text-gray-600 hover:text-emerald-600" />
                    </motion.div>
                  </Link>
                </div>
              </div>
            </motion.div>
          </div>
        </motion.header>

      </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      {desktop}
      <div className="storefront-header-phone">
      <MobilePromotions banners={initialPromoBanners} />

      <motion.header
        initial={false}
        className="yaylaq-header yaylaq-header-mobile sticky top-0 z-50" data-scrolled={scrolled}
      >
        <motion.div
          className="yaylaq-mobile-header-row"
        >
          <motion.div initial={false}>
            <HeaderBrand brand={brand} compact />
          </motion.div>

          <div className="yaylaq-mobile-header-actions">
            <button type="button" onClick={() => setSearchOpen(true)} aria-label="Axtarış">
              <Search size={19} />
            </button>
            <Link href="/cart" aria-label={`Səbət, ${cartCount} məhsul`} className="relative">
              <div className="relative p-2 rounded-full bg-store-tint shadow-sm">
                <ShoppingCart className="w-4 h-4 text-store-ink" />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[9px] font-black min-w-[16px] h-4 px-0.5 rounded-full flex items-center justify-center border border-white">
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                )}
              </div>
            </Link>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => setMobileOpen(true)}
              aria-controls="yaylaq-mobile-menu"
              aria-expanded={mobileOpen}
              className="p-2 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors"
              aria-label="Menyu"
            >
              <span className="yaylaq-menu-glyph" aria-hidden="true"><i /><i /></span>
            </motion.button>
          </div>
        </motion.div>

        <nav className="header-category-rail" ref={scrollRef} aria-label="Məhsul kateqoriyaları">
          <Link href="/products" data-active={pathname === '/products'} aria-current={pathname === '/products' ? 'page' : undefined}>
            <Grid2X2 size={16} aria-hidden="true" /> Hamısı
          </Link>
          {topCategories.map(category => {
            const href = `/categories/${category.slug || category.id}`;
            const active = pathname === href;
            return <Link key={category.id} href={href} prefetch={false} data-active={active} aria-current={active ? 'page' : undefined}>
              <span className="header-rail-image relative"><CategoryImage src={categoryPhoto(category)} alt="" fill sizes="26px" /></span>
              {category.name}
            </Link>;
          })}
        </nav>
      </motion.header>

      </div>
      <MobileStoreMenu
        isOpen={mobileOpen}
        onClose={closeMobile}
        categories={categories}
        cartCount={cartCount}
        phone={phone}
        whatsappUrl={whatsappUrl}
        brandName={brand.name}
      />

      {searchOpen && <SearchOverlay open onClose={() => setSearchOpen(false)} />}


    </MotionConfig>
  );
}