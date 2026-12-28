// src/components/HeaderClient.tsx
// Production-ready, tam, qısaldılmamış versiya

'use client';

import { useShallow } from 'zustand/react/shallow';
import Link from 'next/link';
import Image from '@/components/StorefrontImage';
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
  MotionConfig,
  useReducedMotion,
} from '@/lib/motion';
import {
  Search,
  ShoppingCart,
  User,
  ChevronDown,
  Grid2X2,
  Phone,
  MessageCircle,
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
import { openCommandPalette } from '@/lib/command-palette';
import { MAIN_NAV_ITEMS } from '@/const/navigation';
import { storefrontContacts } from '@/lib/storefront-contact';
import { pickupOpeningHours } from '@/lib/commerce/pickup';
import './storefront-header.css';
import { MobileStoreMenu } from './MobileStoreMenu';
import { CategoryDirectory } from '@/components/storefront/navigation/CategoryDirectory';
import type { Category } from '@/lib/types';

// Axtarış indi qlobal CommandPalette-lə işləyir (⌘K) — `yaylaq:open-cmdk` event-i onu açır

// ──────────────────────────────────────────────────────────────────
// Sub-komponentlər (təkmilləşdirilmiş)
// ──────────────────────────────────────────────────────────────────

const HEADER_NAV_ICONS: Record<string, typeof Home> = {
  home: Home, products: Grid2X2, baskets: ShoppingCart, cart: ShoppingCart,
  account: User, user: User, search: Search, heart: Heart, wishlist: Heart,
  package: Package, tag: Tag, sale: Tag, menu: MenuIcon,
};

/** Kateqoriya Dropdown – təkmilləşdirilmiş, scrollable, responsive */
function CategoryDropdown({ categories, isOpen, onToggle, onClose, pathname }: {
  categories: Category[];
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  pathname: string;
}) {
  const dropdownRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const outside = (event: MouseEvent) => {
      if (!dropdownRef.current?.contains(event.target as Node)) onClose();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        dropdownRef.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [isOpen, onClose]);

  return (
    <div className="header-category-anchor" ref={dropdownRef}>
      <button
        type="button"
        className="header-category-trigger"
        onClick={onToggle}
        aria-expanded={isOpen}
        data-current={pathname.startsWith("/categories")}
        aria-controls="header-category-panel"
      >
        <Grid2X2 size={19} aria-hidden="true" />
        <span>Kateqoriyalar</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {isOpen && (
        <div id="header-category-panel" className="header-category-panel">
          <CategoryDirectory categories={categories} pathname={pathname} onNavigate={onClose} />
        </div>
      )}
    </div>
  );
}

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
  navItems?: { label: string; href: string; icon?: string }[];
}

export function HeaderClient({ categories, brand, navItems: customNavItems }: HeaderClientProps) {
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
  const topCategories = useMemo(() => categories.slice(0, 8), [categories]);

  // UI state
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const scrollRef = useRef<HTMLElement>(null);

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

  const showCategoryRail = pathname === '/' || pathname === '/products' || pathname.startsWith('/categories');

  const renderCategoryRail = (withRef = false) => (
    <nav className="header-category-rail" ref={withRef ? scrollRef : undefined} aria-label="Məhsul kateqoriyaları">
      <Link href="/categories" data-active={pathname === '/categories'} aria-current={pathname === '/categories' ? 'page' : undefined}>
        <Grid2X2 size={16} aria-hidden="true" /> Bütün kateqoriyalar
      </Link>
      {topCategories.slice(0, 4).map(category => {
        const href = `/categories/${category.slug || category.id}`;
        const active = pathname === href;
        return <Link key={category.id} href={href} prefetch={false} data-active={active} aria-current={active ? 'page' : undefined}>
          {category.name}
        </Link>;
      })}
      {categories.length > 4 && (
        <button
          type="button"
          onClick={isMobile ? () => setMobileOpen(true) : () => setCategoriesOpen(true)}
          aria-label="Daha çox kateqoriya"
          aria-expanded={isMobile ? mobileOpen : categoriesOpen}
          aria-controls={isMobile ? 'yaylaq-mobile-menu' : 'header-category-panel'}
          className="category-rail-more"
        >
          Daha çox kateqoriya <ChevronDown size={14} aria-hidden="true" />
        </button>
      )}
    </nav>
  );

  // ─── Desktop Layout ──────────────────────────────────────────
  const desktop = (
      <div className="storefront-header-desktop">
        <motion.header
          initial={false}
          className="yaylaq-header sticky top-0 z-50" data-scrolled={scrolled}
        >
          <div className="yaylaq-header-bar border-b transition-colors duration-300">
            {/* Top bar (yalnız desktop) — meşə zolağı + qızıl aksent */}
            <div className="yaylaq-header-top hidden lg:flex items-center justify-between text-[11px] px-6 py-1.5">
              <div className="flex items-center gap-4 text-emerald-100/75">
                <div className="flex items-center gap-1.5">
                  <Store className="w-3 h-3 text-amber-300/90" />
                  <Link href="/about-us" className="hover:text-amber-200 transition-colors">Azərbaycanın kənd nemətləri</Link>
                </div>
                <span className="yaylaq-top-divider" aria-hidden="true" />
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3 h-3 text-amber-300/90" />
                  <Link href="/delivery" className="hover:text-amber-200 transition-colors">Çatdırılma və təhvil</Link>
                </div>
                {pickupHours && <>
                  <span className="yaylaq-top-divider" aria-hidden="true" />
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3 h-3 text-amber-300/90" />
                    <span className="flex items-center gap-1.5">
                      Mağaza · {pickupHours.startTime}–{pickupHours.endTime}
                      <span className="yaylaq-open-dot" aria-hidden="true" />
                    </span>
                  </div>
                </>}
              </div>
              <div className="flex items-center gap-4 text-emerald-100/75">
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3 h-3 text-amber-300/90" />
                  <a href={`tel:${phone}`} className="font-semibold text-amber-100/95 hover:text-amber-200 transition-colors">
                    {phone}
                  </a>
                </div>
                <span className="yaylaq-top-divider" aria-hidden="true" />
                <div className="flex items-center gap-1.5">
                  <MessageCircle className="w-3 h-3 text-amber-300/90" />
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="hover:text-amber-200 transition-colors">
                    WhatsApp-a yaz
                  </a>
                </div>
                <span className="yaylaq-top-divider" aria-hidden="true" />
                <Link
                  href="/products?sale=1"
                  className="yaylaq-sale-chip"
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
                  className="flex items-center shrink-0"
                >
                  <HeaderBrand brand={brand} />
                </motion.div>

                <CategoryDropdown
                  categories={categories}
                  pathname={pathname}
                  isOpen={categoriesOpen}
                  onToggle={() => setCategoriesOpen(value => !value)}
                  onClose={closeCategories}
                />
                {/* Navigation (desktop) */}
                <nav className="yaylaq-header-nav hidden lg:flex items-center gap-1" aria-label="Əsas menyu">
                  {desktopNavItems.filter(item => item.href !== "/categories").map((item) => {
                    const isActive = pathname === item.href || (item.href !== '/' && Boolean(item.href) && pathname.startsWith(`${item.href}/`));
                    return (
                      <Link
                        key={item.key}
                        href={item.href ?? '/'}
                        aria-current={isActive ? 'page' : undefined}
                        className="relative px-4 py-2 text-[13px] font-semibold transition-all duration-200 rounded-xl flex items-center gap-1.5 group focus:outline-none focus:ring-2 focus:ring-[#e7d9a4]/70 focus:ring-offset-2 focus:ring-offset-[#0d2719]"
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
                            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-0 h-0.5 bg-[#e7d9a4] rounded-full group-hover:w-8 transition-all duration-300"
                            transition={{ type: 'spring', stiffness: 300 }}
                          />
                        )}
                      </Link>
                    );
                  })}
                </nav>

                {/* Right actions */}
                <div className="yaylaq-header-tools flex items-center gap-2 shrink-0">
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={openCommandPalette}
                    className="relative p-2.5 rounded-xl bg-white/10 border border-white/10 hover:bg-white/15 transition-all"
                    aria-label="Axtarış"
                  >
                    <Search className="w-5 h-5 text-[#e9dfc6] transition-colors" />
                  </motion.button>
                  <Link href="/cart" aria-label={`Səbət, ${cartCount} məhsul`} className="relative">
                    <motion.div
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className="relative p-2.5 rounded-xl bg-white/10 border border-white/10 hover:bg-white/15 hover:shadow-md transition-all"
                    >
                      <ShoppingCart className="w-5 h-5 text-[#f0dfae]" />
                      {cartCount > 0 && (
                        <motion.span
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          className="absolute -top-1.5 -right-1.5 bg-[#e7d9a4] text-[#22392a] text-[10px] font-black min-w-[20px] h-5 px-1 rounded-full flex items-center justify-center border-2 border-[#122f22] shadow-lg"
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
                      className="p-2.5 rounded-xl bg-white/10 border border-white/10 hover:bg-white/15 transition-all"
                    >
                      <User className="w-5 h-5 text-[#e9dfc6]" />
                    </motion.div>
                  </Link>
                </div>
              </div>
            </motion.div>

            {/* Alt menyu — əlaqə düymələri + kateqoriya zolağı */}
            {showCategoryRail && (
              <div className="yaylaq-header-submenu">
                <div className="container-page yaylaq-header-submenu-inner">
                  {renderCategoryRail()}
                </div>
              </div>
            )}
          </div>
        </motion.header>

      </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      {desktop}
      <div className="storefront-header-phone">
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
            <button type="button" onClick={openCommandPalette} aria-label="Axtarış">
              <Search size={19} />
            </button>
            <Link href="/cart" aria-label={`Səbət, ${cartCount} məhsul`} className="relative">
              <div className="relative p-2 rounded-full bg-white/10 border border-white/10 shadow-sm">
                <ShoppingCart className="w-4 h-4 text-[#f0dfae]" />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-[#e7d9a4] text-[#22392a] text-[9px] font-black min-w-[16px] h-4 px-0.5 rounded-full flex items-center justify-center border border-[#122f22]">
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
              className="p-2 rounded-full bg-white/10 border border-white/10 hover:bg-white/20 transition-colors"
              aria-label="Menyu"
            >
              <span className="yaylaq-menu-glyph" aria-hidden="true"><i /><i /></span>
            </motion.button>
          </div>
        </motion.div>

      </motion.header>
      {showCategoryRail && (
        <div className="yaylaq-header-submenu yaylaq-header-submenu--mobile">
          {renderCategoryRail(true)}
        </div>
      )}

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


    </MotionConfig>
  );
}