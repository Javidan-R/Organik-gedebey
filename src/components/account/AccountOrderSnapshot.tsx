'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Gift, Package } from 'lucide-react';
import Link from 'next/link';
import { requestJson } from '@/lib/api/client';
import { introductoryOffer } from '@/lib/commerce/delivery';
import { fulfillmentSummary, isPickupOrder, orderStatusLabel, type OrderOverview } from '@/lib/commerce/order-view';

export function AccountOrderSnapshot({ userId }: { userId: string }) {
  const query = useQuery({
    queryKey: ['account-orders', userId, 'overview'],
    queryFn: ({ signal }) => requestJson<{ orders: OrderOverview[]; deliveredTotal?: number; pagination: { total: number } }>('/api/account/orders?limit=1', { signal, cache: 'no-store' }),
    staleTime: 15_000,
    retry: false,
  });
  if (query.isPending) return <p role="status" className="account-panel">Sifariş məlumatları yüklənir…</p>;
  if (query.isError) return <div role="alert" className="account-alert error">Sifariş məlumatları yüklənmədi.<button type="button" onClick={() => void query.refetch()}>Yenilə</button></div>;

  /* Yalnız çatdırılmış sifarişlər imtiyaz sayğacını azaldır —
     deliveredTotal API tərəfindən DELIVERED status ilə hesablanır. */
  const offer = introductoryOffer(query.data.deliveredTotal ?? 0);
  const latest = query.data.orders[0];
  const fulfillment = latest && fulfillmentSummary(latest);
  return (
    <div className="account-next-step">
      <section>
        <h2><Package size={17} /> Son sifariş</h2>
        {latest && fulfillment ? <>
          <strong>{latest.orderNumber} · {orderStatusLabel(latest.status, isPickupOrder(latest))}</strong>
          <p>{fulfillment.label}{fulfillment.detail ? ` · ${fulfillment.detail}` : ''}</p>
        </> : <p>Sifariş tarixçəniz boşdur.</p>}
        <Link href={latest ? `/account/orders#${latest.id}` : '/account/orders'}>Sifarişlərim <ArrowRight size={15} /></Link>
      </section>
      <section>
        <h2><Gift size={17} /> İlk sifarişlərə {offer.percent}% endirim</h2>
        <strong>{offer.remaining > 0 ? `${offer.remaining} endirimli sifariş qalıb` : 'İlk sifarişlər üçün endirim limiti tamamlanıb'}</strong>
        {offer.remaining > 0 && <p>Endirim səbətdə avtomatik hesablanır.</p>}
      </section>
    </div>
  );
}
