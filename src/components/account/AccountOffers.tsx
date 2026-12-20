'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Heart, RefreshCw, Tag } from 'lucide-react';
import { CardProductImage } from '@/components/ui/molecules/CardProductImage';
import { requestJson } from '@/lib/api/client';
import { formatAzeriMoney } from '@/lib/format-money';
import { categoryPhoto } from '@/lib/storefront/category-photo';
import type { AccountOffer, AccountOffersResponse } from '@/lib/commerce/account-offers';

const filters = [
  { id: 'all', label: 'Hamısı', matches: () => true },
  { id: 'sale', label: 'Endirimdə', matches: (offer: AccountOffer) => offer.discounted },
  { id: 'saved', label: 'Bəyəndiklərim', matches: (offer: AccountOffer) => offer.saved },
  { id: 'purchased', label: 'Əvvəl aldıqlarım', matches: (offer: AccountOffer) => offer.purchased },
] as const;

function OfferCard({ offer }: { offer: AccountOffer }) {
  const reason = offer.saved ? 'Bəyəndiyiniz məhsul'
    : offer.purchased ? 'Əvvəl aldığınız məhsul'
    : offer.featured ? 'Yaylaq seçimi' : undefined;
  return (
    <Link href={offer.href} prefetch={false}
      className="card-product-media group flex h-full min-w-0 flex-col overflow-hidden rounded-[1.4rem] border border-[#ded4bf] bg-[#fffcf5] text-yaylaq-pine focus-visible:outline-offset-2 motion-safe:transition motion-safe:duration-300 motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-[.98]">
      <div className="relative aspect-[4/3]">
        <CardProductImage src={offer.image} alt="" fallback={categoryPhoto({ name: offer.name })}
          sizes="(max-width: 479px) 72vw, (max-width: 1023px) 46vw, 332px" />
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-1 p-2.5">
          {offer.discounted && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#973e29] px-2.5 py-1.5 text-xs font-bold tabular-nums text-white">
              <Tag size={13} aria-hidden="true" /> −{formatAzeriMoney(offer.regularPrice - offer.price)}
            </span>
          )}
          {offer.saved && <span className="ml-auto grid size-8 place-items-center rounded-full bg-[#fff8e9] text-yaylaq-pine" title="Bəyəndiyiniz məhsul"><Heart size={15} fill="currentColor" aria-hidden="true" /></span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-3 py-3 sm:px-4">
        {reason && <span className="text-[11px] font-semibold text-[#765627]">{reason}</span>}
        <h3 className="line-clamp-2 text-sm font-bold sm:text-base">{offer.name}</h3>
        {(offer.pack || offer.region) && <p className="truncate text-xs text-[#536653]">{[offer.pack, offer.region].filter(Boolean).join(' · ')}</p>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
            <strong className="text-base">{formatAzeriMoney(offer.price)}</strong>
            {offer.discounted && <del className="text-xs text-[#666354]">{formatAzeriMoney(offer.regularPrice)}</del>}
          </span>
          <ArrowUpRight size={18} className="shrink-0" aria-hidden="true" />
        </div>
      </div>
    </Link>
  );
}

export function AccountOffers({ userId, preview = false }: { userId: string; preview?: boolean }) {
  const heading = useId();
  const [filter, setFilter] = useState<(typeof filters)[number]['id']>('all');
  const query = useQuery({
    queryKey: ['account-offers', userId],
    queryFn: ({ signal }) => requestJson<AccountOffersResponse>('/api/account/offers', { signal, cache: 'no-store' }),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const offers = query.data?.offers ?? [];
  const active = filters.find(item => item.id === filter) ?? filters[0];
  const visible = preview ? offers.slice(0, 3) : offers.filter(active.matches);

  return (
    <section aria-labelledby={heading} className="min-w-0 rounded-[1.75rem] bg-yaylaq-linen px-3 py-5 text-yaylaq-pine sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h2 id={heading} className="font-yaylaq-display text-[clamp(1.5rem,4vw,2.25rem)] leading-tight">Süfrəniz üçün təkliflər</h2>
          <p className="mt-1 text-sm text-[#536653]">Bəyəndikləriniz, əvvəlki alışlarınız və Yaylaqın cari seçimləri.</p>
        </div>
        {preview ? (
          <Link href="/account/offers" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-yaylaq-pine px-4 text-sm font-semibold text-yaylaq-ivory motion-safe:transition-transform motion-safe:active:scale-95">
            Təkliflərə bax <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        ) : (
          <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#c6b798] px-4 text-sm font-semibold disabled:opacity-60">
            <RefreshCw size={16} aria-hidden="true" className={query.isFetching ? 'motion-safe:animate-spin' : ''} /> Yenilə
          </button>
        )}
      </div>

      {!preview && offers.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Təklifləri süz">
          {filters.map(({ id, label, matches }) => (
            <button key={id} type="button" onClick={() => setFilter(id)} aria-pressed={id === filter}
              className="min-h-11 rounded-full border border-[#c6b798] bg-[#fffcf5] px-3 text-xs font-semibold aria-pressed:border-yaylaq-pine aria-pressed:bg-yaylaq-pine aria-pressed:text-yaylaq-ivory motion-safe:transition motion-safe:active:scale-95">
              {label} <span className="tabular-nums">({offers.filter(matches).length})</span>
            </button>
          ))}
        </div>
      )}

      {query.isPending ? (
        <p role="status" className="rounded-2xl bg-[#fffcf5] p-5 text-sm">Təkliflər yüklənir…</p>
      ) : query.isError ? (
        <div role="status" className="rounded-2xl bg-[#fffcf5] p-5 text-sm">
          Təkliflər yenilənmədi. <button type="button" onClick={() => void query.refetch()} className="min-h-11 font-bold underline underline-offset-4">Yenidən cəhd et</button>
        </div>
      ) : visible.length ? (
        <ul className={preview
          ? 'grid snap-x snap-mandatory grid-flow-col auto-cols-[76%] gap-3 overflow-x-auto pb-2 sm:grid-flow-row sm:auto-cols-auto sm:grid-cols-3 sm:overflow-visible'
          : 'grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-3'}>
          {visible.map(offer => <li key={offer.id} className="min-w-0 snap-start"><OfferCard offer={offer} /></li>)}
        </ul>
      ) : (
        <div className="rounded-2xl bg-[#fffcf5] p-5 text-sm">
          {filter === 'all' ? 'Hazırda yeni təklif yoxdur.' : 'Bu seçimdə məhsul yoxdur.'}
          {filter === 'all'
            ? <Link href="/products" className="ml-2 inline-flex min-h-11 items-center font-bold underline underline-offset-4">Kataloqa bax</Link>
            : <button type="button" onClick={() => setFilter('all')} className="ml-2 min-h-11 font-bold underline underline-offset-4">Hamısına bax</button>}
        </div>
      )}
    </section>
  );
}
