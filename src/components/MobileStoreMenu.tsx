'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowRight, ArrowUpRight, ChevronDown, Grid2X2, Home, Layers3,
  LogIn, MessageCircle, Mountain, Phone, Search, ShoppingBag, Sparkles,
  Sprout, UserRound, X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-store';
import type { Category } from '@/lib/types';

const primaryLinks = [
  { key: 'home', label: 'Ana Səhifə', href: '/', icon: Home },
  { key: 'products', label: 'Məhsullar', href: '/products', icon: Grid2X2 },
  { key: 'categories', label: 'Kateqoriyalar', href: '/categories', icon: Layers3 },
  { key: 'fresh', label: 'Təzə gələnlər', href: '/fresh-today', icon: Sprout },
  { key: 'cart', label: 'Səbət', href: '/cart', icon: ShoppingBag },
] as const;

export function MobileStoreMenu({ isOpen, onClose, categories, cartCount, phone, whatsappUrl, brandName }: {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
  cartCount: number;
  phone: string;
  whatsappUrl: string;
  brandName: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const router = useRouter();
  const { user, hasHydrated } = useAuth();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const available = categories.filter(category => !category.archived && category.isActive !== false);
  const visible = expanded ? available : available.slice(0, 4);
  const openedPath = useRef(pathname);

  useEffect(() => {
    const panel = dialog.current;
    if (!panel || !isOpen) return;

    openedPath.current = pathname;
    const overflow = document.body.style.overflow;
    panel.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      if (panel.open) panel.close();
      document.body.style.overflow = overflow;
    };
    // Path changes are handled separately to close the menu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && pathname !== openedPath.current) onClose();
  }, [isOpen, pathname, onClose]);

  const initials = user ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || 'S' : '';
  const displayName = user ? (user.name || [user.firstName, user.lastName].filter(Boolean).join(' ')) : '';

  return (
    <dialog ref={dialog} id="yaylaq-mobile-menu" className="yaylaq-mobile-menu" aria-label="Mobil menyu"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      {isOpen && <div className="mobile-menu-content">
        <header className="mobile-menu-cover">
          <Image src="/images/home/yaylaq-meadow.jpg" alt="" fill sizes="520px" />
          <button type="button" autoFocus className="mobile-menu-close" onClick={onClose} aria-label="Menyunu bağla"><X size={22} /></button>
          <div className="mobile-menu-wordmark"><Mountain size={22} aria-hidden="true" /><strong>{brandName}</strong><span>Təbii dağ məhsulları</span></div>
        </header>
        <div className="mobile-menu-body">
          <form className="mobile-menu-search" role="search" onSubmit={event => {
            event.preventDefault();
            const value = query.trim();
            if (!value) return;
            onClose();
            const href = `/products?q=${encodeURIComponent(value)}`;
            router.push(href);
          }}>
            <Search size={18} aria-hidden="true" />
            <input aria-label="Məhsul axtar" placeholder="Məhsul axtar" type="search" maxLength={100} value={query} onChange={event => setQuery(event.target.value)} />
            <button aria-label="Axtar" disabled={!query.trim()}><ArrowRight size={20} /></button>
          </form>

          {/* Hesab kartı — mobil menyu daxilində premium giriş nöqtəsi */}
          <Link href={user ? '/account' : '/login?next=%2Faccount'} className="mobile-menu-account" onClick={onClose} prefetch={false}>
            <span className="mobile-menu-account-avatar" aria-hidden="true">
              {user ? initials : <UserRound size={22} />}
            </span>
            <span className="mobile-menu-account-text">
              <strong>{hasHydrated && user ? displayName : 'Hesabım'}</strong>
              <small>{hasHydrated && user ? (user.email || 'Şəxsi kabinetiniz') : 'Giriş edin və sifarişlərinizi izləyin'}</small>
            </span>
            <span className="mobile-menu-account-cta">
              {hasHydrated && user ? 'Kabinet' : <><LogIn size={15} aria-hidden="true" /> Giriş</>}
              <ArrowUpRight size={15} aria-hidden="true" />
            </span>
          </Link>

          <nav className="mobile-menu-links" aria-label="Mağaza bölmələri">
            {primaryLinks.map(({ key, label, href, icon: Icon }) => {
              const current = pathname === href || (href !== '/' && pathname.startsWith(href + '/'));
              return <Link key={key} href={href} onClick={onClose} prefetch={['/', '/products', '/categories', '/fresh-today'].includes(href) ? undefined : false} aria-current={current ? 'page' : undefined}>
                {Icon && <Icon size={19} aria-hidden="true" />}<span>{label}</span>
                {key === 'fresh'
                  ? <Sparkles size={15} className="mobile-menu-fresh-dot" aria-hidden="true" />
                  : key === 'cart' && cartCount > 0
                    ? <b>{cartCount}</b>
                    : <ArrowUpRight size={15} aria-hidden="true" />}
              </Link>;
            })}
          </nav>
          <section className="mobile-menu-categories">
            <Link href="/categories" onClick={onClose} prefetch={false}><Grid2X2 size={19} aria-hidden="true" /> Bütün kateqoriyalar <ArrowUpRight size={16} aria-hidden="true" /></Link>
            {visible.length > 0 && <div id="mobile-menu-category-links">
              {visible.map(category => <Link key={category.id} href={`/categories/${category.slug || category.id}`} prefetch={false} onClick={onClose}>{category.name}</Link>)}
            </div>}
            {available.length > 4 && <button type="button" aria-expanded={expanded} aria-controls="mobile-menu-category-links" onClick={() => setExpanded(value => !value)}>
              {expanded ? 'Daha az göstər' : 'Daha çox kateqoriya'} <ChevronDown size={17} aria-hidden="true" />
            </button>}
          </section>
        </div>
        <footer className="mobile-menu-contact">
          <a href={`tel:${phone}`}><Phone size={17} aria-hidden="true" /> Zəng et</a>
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} aria-hidden="true" /> WhatsApp</a>
        </footer>
      </div>}
    </dialog>
  );
}
