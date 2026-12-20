'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, ChevronDown, Heart, LayoutDashboard, MapPin, Settings, ShieldCheck, ShoppingBag, Gift, Leaf, Tag } from 'lucide-react';
import { useAuth } from '@/lib/auth-store';
import './account.css';

const links = [
  { href: '/account', title: 'Hesabım', icon: LayoutDashboard },
  { href: '/account/orders', title: 'Sifarişlərim', icon: ShoppingBag },
  { href: '/account/offers', title: 'Təkliflərim', icon: Tag },
  { href: '/account/wishlist', title: 'Bəyəndiklərim', icon: Heart },
  { href: '/account/addresses', title: 'Ünvanlarım', icon: MapPin },
  { href: '/account/loyalty', title: 'Xallarım', icon: Gift },
  { href: '/account/settings', title: 'Ayarlar', icon: Settings },
  { href: '/account/security', title: 'Təhlükəsizlik', icon: ShieldCheck },
];
const shortcuts = links.slice(0, 4);
const additionalLinks = links.slice(4);

export function AccountShell({ children }: { children: React.ReactNode }) {
  const { user, hasHydrated, loading, sessionError, fetchMe } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (hasHydrated && !loading && !user && !sessionError) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [hasHydrated, loading, user, pathname, router, sessionError]);

  if (sessionError && !user) return <div className="account-loading" role="alert"><ShieldCheck size={28}/><span>{sessionError}</span><button className="account-primary" disabled={loading} onClick={() => void fetchMe()}>{loading ? 'Yoxlanılır…' : 'Yenidən yoxla'}</button><Link href="/login">Giriş səhifəsinə keç</Link></div>;
  if (!hasHydrated || !user) return <div className="account-loading" role="status"><Leaf size={29} aria-hidden="true" /><span>Hesabınız hazırlanır…</span></div>;

  const current = links.find(link => pathname === link.href || (link.href !== '/account' && pathname.startsWith(link.href + '/')));
  const initials = `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`;
  const navLink = ({ href, title, icon: Icon }: typeof links[number]) => (
    <Link key={href} href={href} aria-current={current?.href === href ? 'page' : undefined}>
      <Icon size={18} aria-hidden="true" />{title}
    </Link>
  );

  return (
    <div className="account-workspace">
      <aside className="account-sidebar">
        <div className="account-mobile-navigation lg:hidden">
          <div className="account-identity-strip">
            <span aria-hidden="true">{initials}</span>
            <div><strong>{user.name}</strong><small>{user.email}</small></div>
            <Link href="/" className="grid size-11 shrink-0 place-items-center rounded-full border border-[#dee7d6] text-yaylaq-pine" aria-label="Mağazaya qayıt"><ArrowLeft size={18} aria-hidden="true" /></Link>
          </div>
          <nav className="account-mobile-shortcuts" aria-label="Əsas hesab bölmələri">{shortcuts.map(navLink)}</nav>
          <details key={pathname} open={additionalLinks.some(link => link.href === current?.href)} className="account-mobile-more">
            <summary>Hesab ayarları və digər bölmələr <ChevronDown size={16} aria-hidden="true" /></summary>
            <nav aria-label="Digər hesab bölmələri">{additionalLinks.map(navLink)}</nav>
          </details>
        </div>
        <div className="hidden lg:block">
          <Link href="/" className="account-back"><ArrowLeft size={15} aria-hidden="true" /> Mağazaya qayıt</Link>
          <div className="account-sidebar-profile"><span className="account-avatar" aria-hidden="true">{initials}</span><strong>{user.name}</strong><small>{user.email}</small></div>
          <nav aria-label="Hesab bölmələri">{links.map(navLink)}</nav>
        </div>
      </aside>
      <div className="min-w-0">
        <div className="account-context-bar"><span><Leaf size={13} aria-hidden="true" />Hesab / {current?.title ?? 'Şəxsi seçimlər'}</span><Link href="/products">Alış-verişə davam et <ShoppingBag size={13} aria-hidden="true" /></Link></div>
        <div className="account-main">{children}</div>
      </div>
    </div>
  );
}
