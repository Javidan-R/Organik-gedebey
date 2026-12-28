'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Grid2X2, Heart, House, Layers3, ShoppingBasket, Sprout, UserRound,
  Search, Tag, Package, Menu as MenuIcon,
  MessageCircle, Phone, X,
  Camera, ThumbsUp, Tv, AtSign, Send, Music2,
} from 'lucide-react';
import { useApp } from '@/lib/store';
import { storefrontContacts } from '@/lib/storefront-contact';
import APP_CONFIG from '@/lib/config';
import './storefront-mobile.css';

const ICONS: Record<string, typeof House> = {
  home: House, products: Grid2X2, categories: Layers3, category: Layers3,
  cart: ShoppingBasket, basket: ShoppingBasket, baskets: ShoppingBasket, account: UserRound, user: UserRound,
  search: Search, heart: Heart, wishlist: Heart, tag: Tag, package: Package, menu: MenuIcon,
};

const SOCIAL_ICONS: Record<string, typeof Camera> = {
  Instagram: Camera, Facebook: ThumbsUp, Telegram: Send, YouTube: Tv, X: AtSign, TikTok: Music2,
};

// Admin/env konfiqurasiyası boş olduqda APP_CONFIG.social default-ları fallback kimi işləyir
const FALLBACK_SOCIALS = [
  { label: 'Instagram', href: APP_CONFIG.social.instagram },
  { label: 'Facebook', href: APP_CONFIG.social.facebook },
  { label: 'Telegram', href: APP_CONFIG.social.telegram },
  { label: 'YouTube', href: APP_CONFIG.social.youtube },
  { label: 'X', href: APP_CONFIG.social.twitter },
] as const;

const fallbackLinks = [
  { href: '/', label: 'Ana səhifə', icon: House },
  { href: '/products', label: 'Məhsullar', icon: Grid2X2 },
  { href: '/categories', label: 'Kateqoriya', icon: Layers3 },
  { href: '/baskets', label: 'Səbətlər', icon: ShoppingBasket },
  { href: '/fresh-today', label: 'Təzə', icon: Sprout },
] as const;

export function StorefrontDock({ showContact = false }: { showContact?: boolean }) {
  const pathname = usePathname();
  const config = useApp(state => state.storefrontConfig);
  const configured = config.mobileDockItems;
  const { phone, links: contacts } = storefrontContacts(config);
  const [contactOpen, setContactOpen] = useState(false);
  const contactRef = useRef<HTMLDivElement>(null);
  const customLinks = configured?.length
    ? configured.filter(item => item && typeof item.href === 'string' && /^\/(?![/\\])/.test(item.href) && typeof item.label === 'string' && item.label.trim()).slice(0, 6)
        .map(item => ({ href: item.href, label: item.label, icon: ICONS[(item.icon || '').toLowerCase()] ?? House }))
    : [];
  const links = customLinks.length ? [...new Map(customLinks.map(item => [item.href, item])).values()] : fallbackLinks;

  const whatsapp = contacts.find(link => link.label === 'WhatsApp');
  const configuredLabels = new Set(contacts.map(link => link.label));
  const socials = [
    ...contacts.filter(link => link.label !== 'WhatsApp'),
    ...FALLBACK_SOCIALS.filter(link => link.href && !configuredLabels.has(link.label)),
  ];
  const hasContact = Boolean(whatsapp && config.enableWhatsappButton !== false) || Boolean(phone);

  // Panel — xarici klik, Escape və səhifə keçidində bağlanır
  useEffect(() => {
    if (!contactOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!contactRef.current?.contains(event.target as Node)) setContactOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setContactOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [contactOpen]);

  // Səhifə keçidində paneli render zamanı sıfırla (effect deyil)
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setContactOpen(false);
  }

  return (
    <>
    {showContact && hasContact && (
      <div
        ref={contactRef}
        className={`storefront-dock-contact${contactOpen ? ' is-open' : ''}`}
        role="group"
        aria-label="Sürətli əlaqə"
      >
        <div className="dock-contact-sheet" aria-hidden={!contactOpen}>
          <div className="dock-contact-actions">
            {whatsapp && config.enableWhatsappButton !== false && (
              <a
                href={whatsapp.href}
                target="_blank"
                rel="noopener noreferrer"
                className="dock-contact-link dock-contact-whatsapp"
                tabIndex={contactOpen ? 0 : -1}
              >
                <MessageCircle size={17} aria-hidden="true" />
                WhatsApp-a yaz
              </a>
            )}
            <a
              href={`tel:${phone}`}
              className="dock-contact-link dock-contact-phone"
              tabIndex={contactOpen ? 0 : -1}
            >
              <Phone size={16} aria-hidden="true" />
              Zəng et
            </a>
          </div>
          {socials.length > 0 && (
            <div className="dock-contact-socials" role="group" aria-label="Sosial şəbəkələr">
              <span className="dock-contact-socials-label">Bizi izləyin</span>
              {socials.map((link, index) => {
                const Icon = SOCIAL_ICONS[link.label] ?? MessageCircle;
                const external = /^https?:/.test(link.href);
                return (
                  <a
                    key={link.label}
                    href={link.href}
                    {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className="dock-contact-social"
                    aria-label={link.label}
                    title={link.label}
                    tabIndex={contactOpen ? 0 : -1}
                    style={{ '--si': index } as CSSProperties}
                  >
                    <Icon size={16} aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          )}
        </div>
        <button
          type="button"
          className="dock-contact-fab"
          aria-expanded={contactOpen}
          aria-label={contactOpen ? 'Əlaqə menyusunu bağla' : 'Əlaqə menyusunu aç'}
          onClick={() => setContactOpen(value => !value)}
        >
          <MessageCircle className="dock-contact-fab-icon dock-contact-fab-icon--chat" size={22} aria-hidden="true" />
          <X className="dock-contact-fab-icon dock-contact-fab-icon--close" size={20} aria-hidden="true" />
        </button>
      </div>
    )}
    <nav className="storefront-dock" aria-label="Mobil mağaza menyusu">
      {links.map(({ href, label, icon: Icon }, index) => {
        const active = pathname === href || (href !== '/' && pathname.startsWith(href + '/'));
        return <Link key={href} href={href} prefetch={['/', '/products', '/categories', '/baskets', '/fresh-today'].includes(href) ? undefined : false} aria-current={active ? 'page' : undefined} style={{ '--di': index } as CSSProperties}>
          <span className="storefront-dock-icon"><Icon size={20} aria-hidden="true" /></span>
          <span>{label}</span>
        </Link>;
      })}
    </nav>
    </>
  );
}
