'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Grid2X2, Heart, House, Layers3, ShoppingBasket, Sprout, UserRound, Search, Tag, Package, Menu as MenuIcon } from 'lucide-react';
import { useApp } from '@/lib/store';
import './storefront-mobile.css';

const ICONS: Record<string, typeof House> = {
  home: House, products: Grid2X2, categories: Layers3, category: Layers3,
  cart: ShoppingBasket, basket: ShoppingBasket, baskets: ShoppingBasket, account: UserRound, user: UserRound,
  search: Search, heart: Heart, wishlist: Heart, tag: Tag, package: Package, menu: MenuIcon,
};

const fallbackLinks = [
  { href: '/', label: 'Ana səhifə', icon: House },
  { href: '/products', label: 'Məhsullar', icon: Grid2X2 },
  { href: '/categories', label: 'Kateqoriya', icon: Layers3 },
  { href: '/baskets', label: 'Səbətlər', icon: ShoppingBasket },
  { href: '/fresh-today', label: 'Təzə', icon: Sprout },
] as const;

export function StorefrontDock() {
  const pathname = usePathname();
  const configured = useApp(state => state.storefrontConfig.mobileDockItems);
  const customLinks = configured?.length
    ? configured.filter(item => item && typeof item.href === 'string' && /^\/(?![/\\])/.test(item.href) && typeof item.label === 'string' && item.label.trim()).slice(0, 6)
        .map(item => ({ href: item.href, label: item.label, icon: ICONS[(item.icon || '').toLowerCase()] ?? House }))
    : [];
  const links = customLinks.length ? [...new Map(customLinks.map(item => [item.href, item])).values()] : fallbackLinks;
  return (
    <nav className="storefront-dock" aria-label="Mobil mağaza menyusu">
      {links.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || (href !== '/' && pathname.startsWith(href + '/'));
        return <Link key={href} href={href} prefetch={['/', '/products', '/categories', '/baskets', '/fresh-today'].includes(href) ? undefined : false} aria-current={active ? 'page' : undefined}>
          <span className="storefront-dock-icon"><Icon size={20} aria-hidden="true" /></span>
          <span>{label}</span>
        </Link>;
      })}
    </nav>
  );
}
