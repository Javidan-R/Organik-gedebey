'use client';

import Link from 'next/link';
import { ArrowUpRight, Heart, Trash2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-store';
import { useAccountWishlist } from '@/hooks/useAccountWishlist';
import { CardProductImage } from '@/components/ui/molecules/CardProductImage';
import { categoryPhoto } from '@/lib/storefront/category-photo';

export default function WishlistPage() {
  const { user } = useAuth();
  const wishlist = useAccountWishlist(user?.id);
  const items = wishlist.items.filter(item => item.product && !item.product.archived);

  return (
    <>
      <header className="account-page-heading">
        <h1>Bəyəndiklərim</h1>
        <p>Saxladığınız məhsulları və seçdiyiniz variantları yenidən kəşf edin.</p>
      </header>
      {wishlist.isPending ? <p className="account-panel" role="status">Məhsullar yüklənir…</p>
        : wishlist.isError ? <div className="account-alert error" role="alert">Siyahı yüklənmədi. <button type="button" onClick={() => void wishlist.refetch()}>Yenidən cəhd et</button></div>
        : items.length === 0 ? (
          <section className="account-panel">
            <h2 className="flex items-center gap-2"><Heart size={18} aria-hidden="true" /> Siyahınız hələ boşdur</h2>
            <p>Məhsul səhifəsində ürək düyməsinə toxunub sevdiyiniz dadı saxlayın.</p>
            <Link href="/products" className="account-primary mt-4">Kataloqa bax <ArrowUpRight size={16} aria-hidden="true" /></Link>
          </section>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map(item => {
              const href = `/products/${encodeURIComponent(item.product.slug)}${item.variantId ? `?variant=${encodeURIComponent(item.variantId)}` : ''}`;
              return (
                <li key={item.id} className="relative overflow-hidden rounded-[1.4rem] border border-[#ded4bf] bg-[#fffcf5]">
                  <Link href={href} prefetch={false} className="card-product-media block text-yaylaq-pine">
                    <div className="relative aspect-[4/3]">
                      <CardProductImage src={item.product.images[0]?.url ?? ''} fallback={categoryPhoto({ name: item.product.name })} alt="" sizes="(max-width: 639px) 94vw, (max-width: 1023px) 46vw, 330px" />
                    </div>
                    <span className="flex min-h-12 items-center justify-between gap-2 p-4 text-sm font-bold">{item.product.name}<ArrowUpRight size={17} aria-hidden="true" /></span>
                  </Link>
                  <button type="button" onClick={() => wishlist.change.mutate({ productId: item.productId, saved: false })}
                    disabled={wishlist.change.isPending} aria-label={`${item.product.name} siyahıdan çıxarılsın`}
                    className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-yaylaq-ivory text-yaylaq-pine shadow-sm disabled:opacity-50 motion-safe:transition-transform motion-safe:active:scale-90">
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      {wishlist.change.isError && <p role="alert" className="account-alert error">Məhsul siyahıdan çıxarılmadı. Yenidən cəhd edin.</p>}
    </>
  );
}
