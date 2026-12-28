// src/app/admin/orders/page.tsx
// Admin orders management page - Full control and error handling

'use client';

import { bulkOrderEligible, type OrderStatusRequest } from '@/lib/commerce/admin-order-action';
import { adminFetch, adminRequest } from '@/lib/fetch-admin';
import { useQueryClient } from '@tanstack/react-query';
import { invalidateCommerce } from '@/lib/commerce/query-invalidation';
import { fulfillmentSummary, orderActionLabel, orderStatusLabel, orderDate, isPickupOrder, paymentLabels, type OrderOverview } from '@/lib/commerce/order-view';
import { analyticsMoney } from '@/lib/analytics/contracts';
import { Suspense, useState, useEffect, useRef, useCallback, type CSSProperties } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ClipboardList,
  Plus,
  Package,
  RefreshCw,
  Download,
  Eye,
  ChevronRight,
  MessageCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { useDebounce } from '@/hooks/useDebounce';
import { buildOrderSearch, parseOrderListFilters, settleInBatches } from '@/lib/commerce/admin-orders';
import { Button } from '@/components/atoms/button';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { WhatsAppIconButton } from '@/components/admin/WhatsAppShareButton';
import { OrderStatusSelect } from '@/components/admin/orders/OrderStatusSelect';
import { OrderActionDialog, type OrderActionSelection } from '@/components/admin/orders/OrderActionDialog';
import { orderWhatsappText } from '@/lib/whatsapp-share';

type Order = OrderOverview & {
  userId: string | null;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string;
  whatsappHandoffAt?: string | null;
  _count: { items: number };
};

type Statistics = {
  total: number;
  pending: number;
  confirmed: number;
  processing: number;
  shipped: number;
  delivered: number;
  cancelled: number;
  totalRevenue: string;
};

function orderShareText(order: Order): string {
  return orderWhatsappText({
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    statusLabel: orderStatusLabel(order.status, isPickupOrder(order)),
    paymentLabel: paymentLabels[order.paymentStatus] ?? order.paymentStatus,
    total: order.total,
    items: [],
    deliveryAddress: order.deliveryAddressText,
    note: `${order._count.items} məhsul · detallar admin paneldə`,
  });
}

export default function AdminOrdersPage() {
  return <Suspense fallback={<p role="status">Sifarişlər yüklənir…</p>}><AdminOrders /></Suspense>;
}

function AdminOrders() {
  const router = useRouter();
  const urlParams = useSearchParams();
  const customerId = urlParams.get('userId');
  const filters = parseOrderListFilters(urlParams);
  const { fulfillment, attention, from, to, search: searchQuery, status: statusFilter, paymentStatus: paymentFilter, dateRange: dateFilter } = filters;
  function updateFilter(name: string, value: string) {
    const url = new URL(window.location.href);
    if (!value || value === 'all') url.searchParams.delete(name);
    else url.searchParams.set(name, value);
    if (name === 'dateRange' && value !== 'custom') { url.searchParams.delete('from'); url.searchParams.delete('to'); }
    window.history.replaceState(null, '', url);
  }
  const setSearchQuery = (value: string) => updateFilter('search', value);
  const setStatusFilter = (value: string) => updateFilter('status', value);
  const setPaymentFilter = (value: string) => updateFilter('paymentStatus', value);
  const setDateFilter = (value: string) => updateFilter('dateRange', value);
  const setFulfillment = (value: string) => updateFilter('fulfillment', value);
  const [stageCounts, setStageCounts] = useState<{ status: string; count: number }[]>([]);
  const [action, setAction] = useState<OrderActionSelection | null>(null);
  const queryClient = useQueryClient();

  const [orders, setOrders] = useState<Order[]>([]);
  const [statistics, setStatistics] = useState<Statistics>({
    total: 0,
    pending: 0,
    confirmed: 0,
    processing: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
    totalRevenue: '0',
  });
  const [loading, setLoading] = useState(true);
  const [pageState, setPageState] = useState({ scope: "", page: 1 });
  const [totalPages, setTotalPages] = useState(1);
  const [selectedOrders, setSelectedOrders] = useState<Set<string>>(new Set());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [listFetching, setListFetching] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [bulkPending, setBulkPending] = useState(false);
  const debouncedSearch = useDebounce(searchQuery, 300);
  const scope = JSON.stringify([debouncedSearch, statusFilter, paymentFilter, dateFilter, customerId, fulfillment, from, to, attention]);
  const page = pageState.scope === scope ? pageState.page : 1;
  const [selectionScope, setSelectionScope] = useState({ scope, page });
  if (selectionScope.scope !== scope || selectionScope.page !== page) {
    setSelectionScope({ scope, page });
    setSelectedOrders(new Set());
  }
  const setPage = useCallback((next: number | ((current: number) => number)) => {
    setPageState(previous => ({
      scope,
      page: typeof next === 'function' ? next(previous.scope === scope ? previous.page : 1) : next,
    }));
  }, [scope, setPageState]);
  const requestController = useRef<AbortController | null>(null);
  const busy = useRef(new Set<string>());
  const bulkBusy = useRef(false);

  const requestSequence = useRef(0);
  const fetchOrders = useCallback(async () => {
    const sequence = ++requestSequence.current;
    requestController.current?.abort();
    const controller = new AbortController();
    requestController.current = controller;
    setListFetching(true);
    try {
      const params = buildOrderSearch({ search: debouncedSearch, status: statusFilter, paymentStatus: paymentFilter, dateRange: dateFilter, page, from, to, attention });
      if (customerId) params.set('userId', customerId);
      params.set('fulfillment', fulfillment);
      params.set('view', 'summary');
      const response = await adminRequest(`/api/orders?${params}`, { signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Sifarişlər yüklənmədi');
      if (sequence !== requestSequence.current) return;
      setRequestError('');
      setOrders((data.orders || []).map((o: Order & { items?: unknown[] }) => ({ ...o, _count: { items: o._count?.items ?? o.items?.length ?? 0 } })));
      if (data.statistics) setStatistics(data.statistics);
      setStageCounts(data.stageCounts ?? []);
      const lastPage = Math.max(1, data.pagination?.totalPages || 1);
      setTotalPages(lastPage);
      if (page > lastPage) setPage(lastPage);
    } catch (error) {
      if (!controller.signal.aborted && sequence === requestSequence.current) {
        setRequestError(error instanceof Error ? error.message : 'Sifarişlər yüklənmədi');
      }
    } finally {
      if (sequence === requestSequence.current && !controller.signal.aborted) {
        requestController.current = null;
        setLoading(false); setIsRefreshing(false); setListFetching(false);
      }
    }
  }, [debouncedSearch, statusFilter, paymentFilter, dateFilter, page, customerId, fulfillment, from, to, attention, setPage, setRequestError, setOrders, setStatistics, setTotalPages, setLoading, setIsRefreshing]);

  useEffect(() => {
    let subscribed = true;
    queueMicrotask(() => {
      if (subscribed) void fetchOrders();
    });
    return () => {
      subscribed = false;
      requestController.current?.abort();
    };
  }, [fetchOrders]);


  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !requestController.current && !bulkBusy.current && !busy.current.size) void fetchOrders();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [fetchOrders]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchOrders();
  };

  const pullToRefresh = usePullToRefresh(handleRefresh);

  const handleStatusChange = (orderId: string, status: string) => {
    if (action || listFetching || busy.current.has(orderId) || bulkBusy.current) return;
    const order = orders.find(entry => entry.id === orderId);
    if (order) setAction({ orders: [order], status });
  };

  const handleBulkStatusChange = (status: string) => {
    if (action || listFetching || !selectedOrders.size || bulkBusy.current || busy.current.size) return;
    const eligible = orders.filter(order => selectedOrders.has(order.id) && bulkOrderEligible(order, status));
    if (!eligible.length) {
      setRequestError('Bu seçimdə uyğun sifariş yoxdur. Ödənişli və yolda olan sifarişləri ayrıca idarə edin.');
      return;
    }
    setAction({ orders: eligible, status });
  };

  async function submitAction(payload: OrderStatusRequest) {
    if (!action) return;
    const ids = action.orders.map(order => order.id);
    const bulk = ids.length > 1;
    if (bulkBusy.current || ids.some(id => busy.current.has(id))) throw new Error('Əməliyyat artıq icra olunur.');
    bulkBusy.current = bulk;
    setBulkPending(bulk);
    for (const id of ids) busy.current.add(id);
    setPending(new Set(busy.current));
    setRequestError('');
    try {
      const results = await settleInBatches(ids, id => adminFetch(`/api/orders/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: payload }), 4);
      const successful = ids.filter((_, index) => results[index].status === 'fulfilled');
      const failures = results.filter(result => result.status === 'rejected');
      setSelectedOrders(current => new Set([...current].filter(id => !successful.includes(id))));
      await invalidateCommerce(queryClient);
      await fetchOrders();
      if (failures.length && !bulk) throw (failures[0] as PromiseRejectedResult).reason;
      if (failures.length) setRequestError(`${successful.length} uğurlu · ${failures.length} uğursuz. Uğursuz sifarişlər seçili qaldı.`);
    } finally {
      for (const id of ids) busy.current.delete(id);
      setPending(new Set(busy.current));
      bulkBusy.current = false; setBulkPending(false);
    }
  }

  const getPaymentStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      UNPAID: 'bg-red-100 text-red-700',
      PENDING: 'bg-yellow-100 text-yellow-700',
      PAID: 'bg-emerald-100 text-emerald-700',
      REFUNDED: 'bg-orange-100 text-orange-700',
      PARTIALLY_REFUNDED: 'bg-amber-100 text-amber-800',
    };
    return colors[status] || 'bg-slate-100 text-slate-700';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="admin-page-enter space-y-6">
      {pullToRefresh.element}
      {listFetching && <p role="status" className="text-sm text-emerald-800">Sifariş siyahısı yenilənir…</p>}
      {requestError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{requestError} <button type="button" className="underline" onClick={handleRefresh}>Yenidən cəhd et</button></div>}
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950 p-4 sm:gap-4 sm:p-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Sifarişlər</h1>
          <p className="text-slate-300 mt-1 text-sm sm:text-base">Təsdiq, hazırlıq və təhvil</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto sm:gap-3">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Download className="w-4 h-4" />}
            onClick={() => {
              const params = buildOrderSearch({ search: debouncedSearch, status: statusFilter, paymentStatus: paymentFilter, dateRange: dateFilter, page: 1, from, to, attention });
              if (customerId) params.set('userId', customerId);
              params.set('fulfillment', fulfillment);
              params.set('format', 'csv');
              window.open(`/api/admin/orders/export?${params.toString()}`, '_blank');
            }}
          >
            İxrac
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => router.push('/admin/orders/new')}
          >
            Yeni Sifariş
          </Button>
        </div>
      </div>

      <div className="admin-stage-strip" role="group" aria-label="Sifariş mərhələsi">
        {[['all','Hamısı'], ['PENDING','Gözləyir'], ['CONFIRMED','Təsdiqləndi'], ['PREPARING','Hazırlanır'], ['READY_FOR_DELIVERY','Hazır'], ['OUT_FOR_DELIVERY','Yoldadır'], ['DELIVERED','Təhvil verilib'], ['CANCELLED','Ləğv edilib'], ['REFUNDED','Geri ödəniş']] .map(([status,label]) =>
          <button type="button" key={status} aria-pressed={statusFilter === status} onClick={() => setStatusFilter(status)}>
            <span>{label}</span><strong>{status === 'all' ? stageCounts.reduce((sum,row) => sum + row.count, 0) : stageCounts.find(row => row.status === status)?.count ?? 0}</strong>
          </button>)}
      </div>
      <div className="rounded-ui-sm border border-ui-line bg-ui-surface p-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm">Seçilmiş filtr · {statistics.total} sifariş</span>
        <strong className="text-emerald-800 tabular-nums">{analyticsMoney(statistics.totalRevenue)} tam ödənilmiş sifariş məbləği</strong>
      </div>

      {/* Filters */}
      <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="flex-1">
            <input
              type="text"
              placeholder="Sifariş nömrəsi, ad və ya telefon"
              maxLength={100}
              aria-label="Sifariş axtar"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-slate-300 bg-ui-surface text-ui-ink focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(v => !v)}
              aria-expanded={mobileFiltersOpen}
              className="admin-chip md:hidden"
              data-active={mobileFiltersOpen}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filtrlər
              {(statusFilter !== 'all' || paymentFilter !== 'all' || dateFilter !== 'all' || fulfillment !== 'all') && (
                <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-bold text-amber-950">
                  !
                </span>
              )}
            </button>
            <div className={`${mobileFiltersOpen ? 'flex' : 'hidden'} w-full flex-wrap gap-3 md:flex md:w-auto`}>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-ui-surface text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Bütün Statuslar</option>
              <option value="PENDING">Gözləyir</option>
              <option value="CONFIRMED">Təsdiqləndi</option>
              <option value="PREPARING">Hazırlanır</option>
              <option value="READY_FOR_DELIVERY">Təhvilə hazırdır</option>
              <option value="REFUNDED">Geri qaytarıldı</option>
              <option value="OUT_FOR_DELIVERY">Yoldadır</option>
              <option value="DELIVERED">Çatdırıldı</option>
              <option value="CANCELLED">Ləğv edildi</option>
            </select>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-ui-surface text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Bütün Ödənişlər</option>
              <option value="UNPAID">Ödənilməyib</option>
              <option value="PAID">Ödənildi</option>
              <option value="PARTIALLY_REFUNDED">Qismən qaytarıldı</option>
              <option value="REFUNDED">Geri qaytarıldı</option>
            </select>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-4 py-2.5 rounded-lg border border-slate-300 bg-ui-surface text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Bütün Tarixlər</option>
              <option value="today">Bugün</option>
              <option value="week">Bu həftə</option>
              <option value="month">Bu ay</option>
              <option value="custom">Tarix aralığı</option>
            </select>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />}
              onClick={handleRefresh}
              disabled={isRefreshing}
            >
              Yenilə
            </Button>
            </div>
          </div>
        </div>
      </div>

      {dateFilter === 'custom' && <div className="flex flex-wrap gap-3 rounded-lg border border-ui-line bg-ui-surface p-3">
        <label className="grid gap-1 text-sm">Başlanğıc<input type="date" value={from} max={to || undefined} onChange={event => updateFilter('from', event.target.value)} className="min-h-11 rounded-lg border border-ui-line px-2"/></label>
        <label className="grid gap-1 text-sm">Son tarix<input type="date" value={to} min={from || undefined} onChange={event => updateFilter('to', event.target.value)} className="min-h-11 rounded-lg border border-ui-line px-2"/></label>
      </div>}
      <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">İş növbəsi
        <select value={attention} onChange={event => updateFilter('attention', event.target.value)} className="min-h-11 rounded-lg border border-ui-line bg-ui-surface px-3">
          <option value="all">Bütün sifarişlər</option><option value="stale">60 dəqiqədir gözləyən</option>
          <option value="unassigned">Kuryer təyinatı gözləyən</option><option value="unpaid">Təhvil verilib, ödəniş gözləyən</option>
        </select>
      </label>

      {/* Bulk Actions */}
      {selectedOrders.size > 0 && (
        <div className="admin-sticky-bulk bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-emerald-800">
            {selectedOrders.size} sifariş seçildi
          </p>
          <div className="flex flex-wrap gap-2">
            {['CONFIRMED','PREPARING','READY_FOR_DELIVERY','OUT_FOR_DELIVERY','CANCELLED'].map(status => {
              const eligible = orders.filter(order => selectedOrders.has(order.id) && bulkOrderEligible(order, status)).length;
              if (!eligible) return null;
              return <Button key={status} variant={status === 'CANCELLED' ? 'danger' : 'primary'} size="sm"
                disabled={listFetching || bulkPending || pending.size > 0} onClick={() => handleBulkStatusChange(status)}>
                {orderActionLabel(status, false)} ({eligible})
              </Button>;
            })}
            <button type="button" onClick={() => setSelectedOrders(new Set())} disabled={bulkPending} className="min-h-11 rounded-lg border border-emerald-200 px-3 text-sm">Seçimi sil</button>
          </div>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold">
          Təhvil üsulu
          <select value={fulfillment} onChange={event => setFulfillment(event.target.value)} className="rounded-lg border border-ui-line bg-ui-surface px-3 py-2">
            <option value="all">Hamısı</option>
            <option value="delivery">Ünvana çatdırılma</option>
            <option value="pickup">Mağazadan təhvil</option>
            <option value="pos">Mağaza satışı</option>
          </select>
        </label>
        {customerId && <div className="flex items-center gap-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900"><Link href={`/admin/users/${encodeURIComponent(customerId)}`}>Seçilmiş müştəri</Link><Link className="underline" href="/admin/orders">Filtri sil</Link></div>}
      </div>
      {/* Orders Table */}
      <div className="bg-ui-surface rounded-ui-sm border border-ui-line shadow-ui overflow-hidden">
        <div className="space-y-2 p-3 md:hidden">
          {orders.map((order, orderIndex) => {
            return (
            <article key={order.id} className="admin-order-card admin-card-enter" style={{ '--admin-i': orderIndex % 8 } as CSSProperties}>
              <div className="flex items-center justify-between gap-2">
                <label className="grid size-11 shrink-0 place-items-center">
                  <input type="checkbox" aria-label={`Sifariş ${order.orderNumber}`} checked={selectedOrders.has(order.id)}
                    onChange={event => {
                      const checked = event.target.checked;
                      setSelectedOrders(previous => {
                        const next = new Set(previous);
                        if (checked) next.add(order.id);
                        else next.delete(order.id);
                        return next;
                      });
                    }} />
                </label>
                <Link href={`/admin/orders/${encodeURIComponent(order.id)}`} className="inline-flex min-h-11 min-w-0 flex-1 items-center gap-2 font-semibold text-emerald-950">
                  <Package size={17} aria-hidden="true" /><span className="break-all">{order.orderNumber}</span>
                </Link>
                <span className="shrink-0 text-[10px] font-medium text-slate-400">{orderDate(order.createdAt)}</span>
              </div>
              <p className="break-words pl-12 text-sm text-slate-700">{order.customerName} · {fulfillmentSummary(order).label}</p>
              <p className="pl-12 text-xs text-slate-500">{order._count.items} məhsul{order.customerPhone ? ` · ${order.customerPhone}` : ''}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${getPaymentStatusColor(order.paymentStatus)}`}>
                  {paymentLabels[order.paymentStatus] ?? order.paymentStatus}
                </span>
                <strong className="ml-auto tabular-nums text-emerald-950">{analyticsMoney(order.total)}</strong>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 pl-1 sm:pl-12">
                <OrderStatusSelect order={order} disabled={listFetching || pending.has(order.id) || bulkPending} busy={pending.has(order.id)}
                  className="basis-full sm:basis-auto sm:flex-1" onSelect={status => handleStatusChange(order.id, status)}/>
                <Link href={`/admin/orders/${encodeURIComponent(order.id)}`} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-900">
                  Detallar <ChevronRight size={15} aria-hidden="true" />
                </Link>
                <WhatsAppIconButton label={`Sifariş ${order.orderNumber} paylaş`} text={orderShareText(order)} />
              </div>
            </article>
            );
          })}
        </div>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full">
            <thead className="bg-ui-tint border-b border-ui-line">
              <tr>
                <th className="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    aria-label="Bu səhifədəki sifarişləri seç"
                    checked={selectedOrders.size === orders.length && orders.length > 0}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedOrders(new Set(orders.map(o => o.id)));
                      } else {
                        setSelectedOrders(new Set());
                      }
                    }}
                    className="rounded border-slate-300"
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  Sifariş
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  Müştəri
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  Ödəniş
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  Cəmi
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase">
                  Tarix
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600 uppercase">
                  Əməliyyatlar
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {orders.map(order => {
                const fulfillment = fulfillmentSummary(order);
                return (
                <tr key={order.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label={`Sifariş ${order.orderNumber}`}
                      checked={selectedOrders.has(order.id)}
                      onChange={(e) => {
                        const newSet = new Set(selectedOrders);
                        if (e.target.checked) {
                          newSet.add(order.id);
                        } else {
                          newSet.delete(order.id);
                        }
                        setSelectedOrders(newSet);
                      }}
                      className="rounded border-slate-300"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-semibold text-slate-900">#{order.orderNumber}</p>
                      <p className="text-xs text-slate-500">{order._count.items} məhsul</p>
                      {order.whatsappHandoffAt && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          <MessageCircle size={10} /> WhatsApp
                        </span>
                      )}
                      <p className="mt-1 text-xs font-semibold text-emerald-800">{fulfillment.label}</p>
                      <p className="max-w-60 text-xs text-slate-600">{fulfillment.detail}</p>
                      {fulfillment.status && <p className="text-xs text-slate-600">{fulfillment.status}</p>}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      {order.userId ? <Link className="font-medium text-emerald-800 hover:underline" href={`/admin/users/${order.userId}`}>{order.customerName}</Link> : <p className="font-medium text-slate-900">{order.customerName}</p>}
                      {order.customerPhone && <a href={`tel:${order.customerPhone.replace(/[^+\d]/g, "")}`} className="block text-xs text-emerald-900 hover:underline">{order.customerPhone}</a>}
                      <p className="text-xs text-slate-400">{order.customerEmail}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <OrderStatusSelect order={order} disabled={listFetching || pending.has(order.id) || bulkPending} busy={pending.has(order.id)}
                      onSelect={status => handleStatusChange(order.id, status)}/>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getPaymentStatusColor(order.paymentStatus)}`}>
                      {paymentLabels[order.paymentStatus] ?? order.paymentStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">{analyticsMoney(order.total)}</p>
                    {Number(order.discountAmount) > 0 && <p className="text-xs text-emerald-800">−{analyticsMoney(order.discountAmount ?? 0)} endirim</p>}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-sm text-slate-600">{orderDate(order.createdAt, true)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <WhatsAppIconButton label={`Sifariş ${order.orderNumber} paylaş`} text={orderShareText(order)} />
                      <Link href={`/admin/orders/${order.id}`} aria-label={`${order.orderNumber} detallarına bax`} className="inline-flex rounded-lg p-2 text-emerald-800 hover:bg-emerald-50">
                        <Eye size={18} />
                      </Link>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {orders.length === 0 && (
          <div className="p-6 sm:p-12">
            <AdminEmptyState
              icon={ClipboardList}
              title="Sifariş tapılmadı"
              description="Bu filtrə uyğun sifariş yoxdur. Filtrləri dəyişin və ya yeni sifariş yaradın."
            />
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between">
            <p className="text-sm text-slate-600">
              Səhifə {page} / {totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                Əvvəlki
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                Növbəti
              </Button>
            </div>
          </div>
        )}
      </div>

      {action && <OrderActionDialog key={action.orders.map(order => order.id).join(',') + action.status} selection={action} submit={submitAction} close={() => setAction(null)} />}
    </div>
  );
}
