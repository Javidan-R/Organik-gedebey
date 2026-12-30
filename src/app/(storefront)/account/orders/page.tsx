'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Check, ChevronLeft, ChevronRight, Clock, Copy, MapPin, Package, RefreshCw, ShoppingBag } from 'lucide-react';
import { OrderWhatsAppButton } from '@/components/account/OrderWhatsAppButton';
import { OrderReturnsPanel } from '@/components/account/OrderReturnsPanel';
import { OrderProgress } from '@/components/account/OrderProgress';
import { OrderNotificationInbox } from '@/components/account/OrderNotificationInbox';
import { OrderAmounts } from '@/components/account/OrderAmounts';
import { useDebounce } from '@/hooks/useDebounce';
import { useAuth } from '@/lib/auth-store';
import { requestJson } from '@/lib/api/client';
import { fulfillmentSummary, isPickupOrder, orderDate, orderStatusLabel, paymentLabels, type OrderOverview } from '@/lib/commerce/order-view';
import { analyticsMoney } from '@/lib/analytics/contracts';

type AccountReturn = {
  id: string; orderItemId: string; qty: number;
  status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'COMPLETED' | 'CANCELLED';
  reason: string; createdAt: string;
};
type AccountOrder = OrderOverview & {
  items: { id: string; productName: string; variantName: string | null; qty: number; unit?: string | null; priceAtOrder: string; subtotal: string; image?: string | null }[];
  returns?: AccountReturn[];
};
type OrderResponse = { orders: AccountOrder[]; pagination: { page: number; total: number; totalPages: number; hasMore: boolean } };
const subscribeHash = (callback: () => void) => {
  window.addEventListener('hashchange', callback);
  window.addEventListener('popstate', callback);
  return () => { window.removeEventListener('hashchange', callback); window.removeEventListener('popstate', callback); };
};
const hashSnapshot = () => window.location.hash.slice(1);
const serverHash = () => '';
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
          <p className="text-xs font-semibold text-slate-600">{paymentLabels[order.paymentStatus] ?? order.paymentStatus}</p>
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
            <li key={item.id} className="flex items-center gap-3">
              <span className="relative size-9 shrink-0 overflow-hidden rounded-lg bg-emerald-50">
                {item.image
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={item.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                  : <Package size={15} className="absolute inset-0 m-auto text-emerald-300" />}
              </span>
              <span className="min-w-0 flex-1">{item.productName}{item.variantName && ` · ${item.variantName}`}<small>{item.qty} {item.unit || "ədəd"} × {analyticsMoney(item.priceAtOrder)}</small></span>
              <b>{analyticsMoney(item.subtotal)}</b>
            </li>
          ))}
        </ul>
        <OrderAmounts order={order} pickup={pickup} />
        <OrderReturnsPanel order={order} />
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
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const hash = useSyncExternalStore(subscribeHash, hashSnapshot, serverHash);
  const orderId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(hash) ? hash : '';
  const clearFocus = () => {
    if (!orderId) return;
    const url = new URL(window.location.href); url.hash = '';
    window.history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };
  const [copied, setCopied] = useState('');
  const [copyError, setCopyError] = useState('');
  const focusedOrder = useRef('');
  const query = useQuery({
    queryKey: ['account-orders', user?.id, orderId ? 'all' : filter, orderId ? 1 : page, orderId ? '' : debouncedSearch, orderId],
    enabled: Boolean(user?.id),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ filter: orderId ? 'all' : filter, page: String(orderId ? 1 : page), limit: '10',
        ...(orderId ? { orderId } : debouncedSearch ? { search: debouncedSearch } : {}) });
      return requestJson<OrderResponse>(`/api/account/orders?${params}`, { signal, cache: 'no-store' });
    },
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
    if (!data || !orderId || focusedOrder.current === orderId) return;
    const target = document.getElementById(orderId);
    if (target) {
      focusedOrder.current = orderId;
      target.scrollIntoView({ block: 'nearest' });
    }
  }, [data, page, lastPage, orderId]);
  return (
    <>
      <header className="account-page-heading">
        <h1>Sifarişlərim</h1>
        <p>Çatdırılma ünvanı, mağazadan təhvil vaxtı və ödəniş məlumatları.</p>
      </header>
      <OrderNotificationInbox />
      <div className="account-orders-toolbar">
        <div role="group" aria-label="Sifariş vəziyyəti">
          {filters.map(tab => <button type="button" key={tab.id} aria-pressed={filter === tab.id} onClick={() => { clearFocus(); setFilter(tab.id); setPage(1); }}>{tab.label}</button>)}
        </div>
        <button type="button" aria-label="Sifarişləri yenilə" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw size={17} className={query.isFetching ? 'animate-spin' : ''} /></button>
      </div>
      {orderId ? <button type="button" className="min-h-11 rounded-xl border border-ui-line px-4 font-semibold" onClick={() => { clearFocus(); setPage(1); }}>Bütün sifarişlərə bax</button>
        : <label className="grid gap-1 text-sm font-semibold">Sifariş nömrəsi<input type="search" value={search} maxLength={100}
          onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Sifariş nömrəsini yazın" className="min-h-11 w-full rounded-xl border border-ui-line bg-ui-surface px-3 text-base"/></label>}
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
