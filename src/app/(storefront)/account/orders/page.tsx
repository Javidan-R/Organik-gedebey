'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Check, ChevronLeft, ChevronRight, Clock, Copy, MapPin, Package, RefreshCw, ShoppingBag } from 'lucide-react';
import { OrderWhatsAppButton } from '@/components/account/OrderWhatsAppButton';
import { OrderProgress } from '@/components/account/OrderProgress';
import { OrderAmounts } from '@/components/account/OrderAmounts';
import { useAuth } from '@/lib/auth-store';
import { requestJson } from '@/lib/api/client';
import { fulfillmentSummary, isPickupOrder, orderDate, orderStatusLabel, paymentLabels, type OrderOverview } from '@/lib/commerce/order-view';
import { analyticsMoney } from '@/lib/analytics/contracts';

type AccountOrder = OrderOverview & {
  items: { id: string; productName: string; variantName: string | null; qty: number; priceAtOrder: string; subtotal: string }[];
};
type OrderResponse = { orders: AccountOrder[]; pagination: { page: number; total: number; totalPages: number; hasMore: boolean } };
const filters = [{ id: 'all', label: 'Hamısı' }, { id: 'active', label: 'Davam edən' }, { id: 'completed', label: 'Bitmiş' }];

function OrderCard({ order, copied, onCopy }: { order: AccountOrder; copied: boolean; onCopy: () => void }) {
  const pickup = isPickupOrder(order);
  const fulfillment = fulfillmentSummary(order);
  const MethodIcon = pickup ? Clock : MapPin;
  return (
    <article className="account-order-card scroll-mt-32" id={order.id}>
      <header>
        <span className="account-order-icon"><Package size={23} /></span>
        <div><strong>{order.orderNumber}</strong><small>{orderDate(order.createdAt, true)} · Bakı vaxtı</small></div>
        <span className="account-order-status" data-status={order.status}>{orderStatusLabel(order.status, pickup)}</span>
      </header>
      <div className="account-order-summary">
        <div className="min-w-0 space-y-1">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-900"><MethodIcon size={15} /> {fulfillment.label}</p>
          {fulfillment.detail && <p className="break-words text-xs">{fulfillment.detail}</p>}
          {fulfillment.status && <p className="text-xs font-semibold">{fulfillment.status}</p>}
        </div>
        <div className="shrink-0 text-right">
          <strong>{analyticsMoney(order.total)}</strong>
          {Number(order.discountAmount) > 0 && <p className="text-xs font-semibold text-emerald-800">−{analyticsMoney(order.discountAmount ?? 0)} endirim</p>}
        </div>
      </div>
      {order.orderNumber.startsWith('POS-') ? null : (
        <div className="pb-3"><OrderProgress compact dates={order} status={order.status} pickup={pickup} expired={order.pickupStatus === 'EXPIRED'} /></div>
      )}
      <details>
        <summary>Məhsullar və ödəniş <ChevronRight size={17} /></summary>
        <ul>
          {order.items.map(item => (
            <li key={item.id}>
              <span>{item.productName}{item.variantName && ` · ${item.variantName}`}<small>{item.qty} × {analyticsMoney(item.priceAtOrder)}</small></span>
              <b>{analyticsMoney(item.subtotal)}</b>
            </li>
          ))}
        </ul>
        <OrderAmounts order={order} pickup={pickup} />
        <p className="mt-2 text-sm text-slate-600">{paymentLabels[order.paymentStatus] ?? order.paymentStatus}</p>
      </details>
      <footer><button type="button" onClick={onCopy}>{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Kopyalandı' : 'Sifariş nömrəsini kopyala'}</button><OrderWhatsAppButton orderId={order.id} /></footer>
    </article>
  );
}

export default function OrdersPage() {
  const { user } = useAuth();
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [copied, setCopied] = useState('');
  const [copyError, setCopyError] = useState('');
  const focusedOrder = useRef('');
  const query = useQuery({
    queryKey: ['account-orders', user?.id, filter, page],
    enabled: Boolean(user?.id),
    queryFn: ({ signal }) => requestJson<OrderResponse>(`/api/account/orders?filter=${filter}&page=${page}&limit=10`, { signal, cache: 'no-store' }),
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: false,
  });

  async function copy(number: string) {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(number);
      setCopyError('');
    } catch {
      setCopyError('Nömrə kopyalanmadı. Əl ilə seçib kopyalaya bilərsiniz.');
    }
  }

  const data = query.data;
  const lastPage = data ? Math.max(1, data.pagination.totalPages) : page;
  if (page > lastPage) setPage(lastPage);
  useEffect(() => {
    if (page > lastPage) return;
    const hash = window.location.hash.slice(1);
    if (!data || !hash || focusedOrder.current === hash) return;
    const target = document.getElementById(hash);
    if (target) {
      focusedOrder.current = hash;
      target.scrollIntoView({ block: 'nearest' });
    }
  }, [data, page, lastPage]);
  return (
    <>
      <header className="account-page-heading">
        <h1>Sifarişlərim</h1>
        <p>Çatdırılma ünvanı, mağazadan təhvil vaxtı və ödəniş məlumatları.</p>
      </header>
      <div className="account-orders-toolbar">
        <div role="group" aria-label="Sifariş vəziyyəti">
          {filters.map(tab => <button type="button" key={tab.id} aria-pressed={filter === tab.id} onClick={() => { setFilter(tab.id); setPage(1); }}>{tab.label}</button>)}
        </div>
        <button type="button" aria-label="Sifarişləri yenilə" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw size={17} className={query.isFetching ? 'animate-spin' : ''} /></button>
      </div>
      {query.isError && <div role="alert" className="account-alert error">{query.error.message}<button type="button" onClick={() => void query.refetch()}>Yenidən cəhd et</button></div>}
      {copyError && <p role="status" className="account-alert error">{copyError}</p>}
      {!data ? <div className="account-panel" role="status">{query.isError ? 'Sifarişlər hazırda əlçatan deyil.' : 'Sifarişləriniz yüklənir…'}</div> : <>
        <p className="account-orders-count">{data.pagination.total} sifariş</p>
        {data.orders.length ? (
          <div className="account-orders-list">
            {data.orders.map(order => <OrderCard key={order.id} order={order} copied={copied === order.orderNumber} onCopy={() => void copy(order.orderNumber)} />)}
          </div>
        ) : <div className="account-empty"><ShoppingBag size={38} /><h2>Bu seçimdə sifariş yoxdur</h2><Link href="/products">Məhsulları kəşf et <ChevronRight size={16} /></Link></div>}
        {data.pagination.totalPages > 1 && <nav className="account-order-pagination" aria-label="Sifariş səhifələri">
          <button type="button" disabled={page <= 1 || query.isFetching} onClick={() => setPage(value => value - 1)}><ChevronLeft size={16} /> Əvvəlki</button>
          <span>{page} / {data.pagination.totalPages}</span>
          <button type="button" disabled={!data.pagination.hasMore || query.isFetching} onClick={() => setPage(value => value + 1)}>Növbəti <ChevronRight size={16} /></button>
        </nav>}
      </>}
    </>
  );
}
