'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, MessageSquareText, PackageCheck, RefreshCw, Search } from 'lucide-react';
import { OrderAmounts } from '@/components/account/OrderAmounts';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { analyticsMoney } from '@/lib/analytics/contracts';
import { fulfillmentSummary, isPickupOrder, orderDate, orderStatusLabel, paymentLabels, type OrderOverview } from '@/lib/commerce/order-view';
import { whatsappPhone } from '@/lib/whatsapp-link';
import { adminFetch } from '@/lib/fetch-admin';

type WhatsAppOrder = OrderOverview & {
  customerName: string;
  customerPhone: string;
  customerNotes: string | null;
  whatsappHandoffAt: string;
  items: { id: string; productName: string; variantName: string | null; qty: number; priceAtOrder: string; subtotal: string }[];
};

export function WhatsAppOrders({ onOpenConversation }: { onOpenConversation: (phone: string, orderId: string) => void }) {
  const { user } = useAdminAuth();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 275);
  const query = useQuery({
    queryKey: ['whatsapp-orders', user?.id, debouncedSearch, page],
    enabled: Boolean(user?.id),
    queryFn: ({ signal }) => adminFetch<{ orders: WhatsAppOrder[]; hasMore: boolean }>(
      `/api/whatsapp/orders?${new URLSearchParams({ limit: '10', page: String(page), search: debouncedSearch })}`, { signal }
    ),
    refetchInterval: 15_000,
    retry: false,
  });

  return (
    <section className="space-y-4">
      <header className="rounded-2xl bg-emerald-950 p-5 text-white">
        <h2 className="flex items-center gap-2 text-xl font-bold"><PackageCheck size={21} /> WhatsApp-a yönləndirilən sifarişlər</h2>
        <p className="mt-2 text-sm text-emerald-100">Yönləndirmə sayt sifarişi bazaya yazanda qeyd olunur. Müştərinin göndərdiyi mesaj söhbətlərdə görünür.</p>
      </header>
      <div className="flex gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-ui-sm border border-ui-line bg-ui-surface px-3">
          <Search size={17} className="text-slate-500" />
          <span className="sr-only">WhatsApp sifarişlərində axtar</span>
          <input className="w-full py-2.5 text-sm outline-none" placeholder="Sifariş nömrəsi, ad və ya telefon" value={search}
            onChange={event => { setSearch(event.target.value); setPage(1); }} />
        </label>
        <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching} aria-label="Sifarişləri yenilə" className="rounded-ui-sm border border-ui-line bg-ui-surface px-3">
          <RefreshCw size={17} className={query.isFetching ? 'animate-spin' : ''} />
        </button>
      </div>
      {query.isPending && <p role="status" className="text-sm text-slate-600">Sifarişlər yüklənir…</p>}
      {query.isError && <p role="alert" className="text-sm text-red-800">{query.error.message}</p>}
      {query.data?.orders.length === 0 && <p className="rounded-ui-sm bg-ui-surface p-4 text-sm text-ui-muted">Bu seçimdə yönləndirilmiş sifariş yoxdur.</p>}
      {query.data?.orders.map(order => {
        const contact = whatsappPhone(order.customerPhone);
        const pickup = isPickupOrder(order);
        const fulfillment = fulfillmentSummary(order);
        return (
          <details key={order.id} className="rounded-ui border border-ui-line bg-ui-surface">
            <summary className="cursor-pointer p-4">
              <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
                <strong className="text-emerald-950">{order.orderNumber}</strong>
                <span className="text-sm text-slate-700">{order.customerName}</span>
                <span className="text-xs text-slate-600">{orderDate(order.whatsappHandoffAt, true)} · {orderStatusLabel(order.status, pickup)}</span>
                <b>{analyticsMoney(order.total)}</b>
              </span>
            </summary>
            <div className="grid gap-4 border-t border-slate-100 p-4 md:grid-cols-2">
              <div className="space-y-2 text-sm">
                <p className="flex items-center gap-2 font-semibold"><MessageSquareText size={16} /> {order.customerPhone}</p>
                <p><strong>{fulfillment.label}</strong> · {fulfillment.detail || 'Məlumat yoxdur'}</p>
                {fulfillment.status && <p>{fulfillment.status}</p>}
                {order.customerNotes && <p className="whitespace-pre-wrap">Müştəri qeydi · {order.customerNotes}</p>}
                <p>{paymentLabels[order.paymentStatus] ?? order.paymentStatus}</p>
                {contact && <button type="button" onClick={() => onOpenConversation(contact, order.id)} className="mr-3 font-semibold text-emerald-800 underline">Söhbəti aç</button>}
                {user?.role !== 'SELLER' && <Link href={`/admin/orders/${order.id}`} className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline">
                  Sifariş detalı <ArrowUpRight size={15} />
                </Link>}
                <ul className="divide-y divide-slate-100">
                  {order.items.map(item => <li key={item.id} className="flex justify-between gap-3 py-2">
                    <span>{item.productName}{item.variantName && ` · ${item.variantName}`}<small className="block text-slate-600">{item.qty} × {analyticsMoney(item.priceAtOrder)}</small></span>
                    <b className="shrink-0">{analyticsMoney(item.subtotal)}</b>
                  </li>)}
                </ul>
              </div>
              <OrderAmounts order={order} pickup={pickup} />
            </div>
          </details>
        );
      })}
      {(page > 1 || query.data?.hasMore) && <nav className="flex items-center justify-between text-sm" aria-label="WhatsApp sifariş səhifələri">
        <button type="button" disabled={page === 1 || query.isFetching} onClick={() => setPage(value => value - 1)}>Əvvəlki</button>
        <span>Səhifə {page}</span>
        <button type="button" disabled={!query.data?.hasMore || query.isFetching} onClick={() => setPage(value => value + 1)}>Növbəti</button>
      </nav>}
    </section>
  );
}
