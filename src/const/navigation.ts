// src/const/navigation.ts
import type { LucideIcon } from 'lucide-react';
import { Home, ShoppingCart, User, Grid2X2 } from 'lucide-react';

export interface NavItem {
  key: string;
  label: string;
  href?: string;
  icon?: LucideIcon;
  action?: string;
  badge?: number;
}

export const MAIN_NAV_ITEMS: NavItem[] = [
  { key: 'home', label: 'Ana Səhifə', href: '/', icon: Home },
  { key: 'products', label: 'Məhsullar', href: '/products', icon: Grid2X2 },
  { key: 'baskets', label: 'Səbətlər', href: '/baskets', icon: ShoppingCart },
  { key: 'account', label: 'Hesab', href: '/account', icon: User },
];

export const MOBILE_DOCK_ITEMS: NavItem[] = [
  { key: 'home', label: 'Ana', href: '/', icon: Home },
  { key: 'products', label: 'Məhsul', href: '/products', icon: Grid2X2 },
  { key: 'cart', label: 'Səbət', href: '/cart', icon: ShoppingCart, badge: 0 },
  { key: 'account', label: 'Hesab', href: '/account', icon: User },
];

export const POPULAR_SEARCHES = [
  'Dağ balı',
  'Kənd pendiri',
  'Qaymaq',
  'Ev yağı',
  'Gədəbəy şirəsi',
];
