'use client';

import Link from 'next/link';
import { ArrowUpRight, Gift, Heart } from 'lucide-react';
import { useAuth } from '@/lib/auth-store';
import { AccountOffers } from '@/components/account/AccountOffers';

export default function AccountOffersPage() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <>
      <header className="account-page-heading">
        <h1>Yaylaq təkliflərim</h1>
        <p>Sevimli dadlarınıza qayıdın və hazırda endirimdə olan məhsulları kəşf edin.</p>
      </header>
      <AccountOffers key={user.id} userId={user.id} />
      <nav aria-label="Hesab üstünlükləri" className="account-shortcuts">
        <Link href="/account/loyalty"><Gift size={22} aria-hidden="true" /><div><h3>Xal balansım</h3><p>Sadiqlik səviyyənizə baxın</p></div><ArrowUpRight size={17} aria-hidden="true" /></Link>
        <Link href="/account/wishlist"><Heart size={22} aria-hidden="true" /><div><h3>Bəyəndiklərim</h3><p>Yadda saxladığınız məhsulları idarə edin</p></div><ArrowUpRight size={17} aria-hidden="true" /></Link>
      </nav>
    </>
  );
}
