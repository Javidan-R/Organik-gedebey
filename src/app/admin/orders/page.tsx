// src/app/admin/orders/page.tsx
// Admin orders management page - Full control and error handling

'use client';

import { csvCell, downloadBlob } from '@/lib/utils/download';
import { confirmOrderAction } from '@/lib/commerce/admin-order-action';
import { adminFetch, adminRequest, HttpError } from '@/lib/fetch-admin';
import { useQueryClient } from '@tanstack/react-query';
import { invalidateCommerce } from '@/lib/commerce/query-invalidation';
import { fulfillmentSummary, allowedOrderTransitions, orderActionLabel, orderHasPayment, orderStatusLabel, orderDate, isPickupOrder, paymentLabels, type OrderOverview } from '@/lib/commerce/order-view';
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
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { useDebounce } from '@/hooks/useDebounce';
import { buildOrderSearch, settleInBatches } from '@/lib/commerce/admin-orders';
import { Button } from '@/components/atoms/button';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { WhatsAppIconButton } from '@/components/admin/WhatsAppShareButton';
import { orderWhatsappText } from '@/lib/whatsapp-share';

type Order = OrderOverview & {
  userId: string | null;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string;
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
  const customerId = useSearchParams().get('userId');
  const [fulfillment, setFulfillment] = useState('all');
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
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [pageState, setPageState] = useState({ scope: "", page: 1 });
  const [totalPages, setTotalPages] = useState(1);
  const [selectedOrders, setSelectedOrders] = useState<Set<string>>(new Set());
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorOrder, setErrorOrder] = useState<Order | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [bulkPending, setBulkPending] = useState(false);
  const debouncedSearch = useDebounce(searchQuery, 300);
  const scope = JSON.stringify([debouncedSearch, statusFilter, paymentFilter, dateFilter, customerId, fulfillment]);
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
    try {
      const params = buildOrderSearch({ search: debouncedSearch, status: statusFilter, paymentStatus: paymentFilter, dateRange: dateFilter, page });
      if (customerId) params.set('userId', customerId);
      params.set('fulfillment', fulfillment);
      params.set('view', 'summary');
      const response = await adminRequest(`/api/orders?${params}`, { signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Sifarişlər yüklənmədi');
      if (sequence !== requestSequence.current) return;
      setRequestError('');
      setOrders((data.orders || []).map((o: Order & { items?: unknown[] }) => ({ ...o, _count: { items: o.items?.length ?? 0 } })));
      if (data.statistics) setStatistics(data.statistics);
      const lastPage = Math.max(1, data.pagination?.totalPages || 1);
      setTotalPages(lastPage);
      if (page > lastPage) setPage(lastPage);
    } catch (error) {
      if (!controller.signal.aborted && sequence === requestSequence.current) {
        setRequestError(error instanceof Error ? error.message : 'Sifarişlər yüklənmədi');
      }
    } finally {
      if (sequence === requestSequence.current && !controller.signal.aborted) {
        setLoading(false); setIsRefreshing(false);
      }
    }
  }, [debouncedSearch, statusFilter, paymentFilter, dateFilter, page, customerId, fulfillment, setPage, setRequestError, setOrders, setStatistics, setTotalPages, setLoading, setIsRefreshing]);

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


  function exportVisibleOrders() {
    const heading = ['Sifariş', 'Müştəri', 'Telefon', 'Təhvil üsulu', 'Status', 'Ödəniş', 'Məbləğ (AZN)', 'Tarix'];
    const rows = orders.map(order => [
      order.orderNumber, order.customerName, order.customerPhone,
      fulfillmentSummary(order).label, orderStatusLabel(order.status, isPickupOrder(order)),
      paymentLabels[order.paymentStatus] ?? order.paymentStatus, order.total, orderDate(order.createdAt, true),
    ]);
    downloadBlob(new Blob(['\uFEFF', [heading, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'yaylaq-sifarisler.csv');
  }

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchOrders();
  };

  const pullToRefresh = usePullToRefresh(handleRefresh);

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    if (busy.current.has(orderId) || bulkBusy.current) return;
    const order = orders.find(entry => entry.id === orderId);
    const action = order && confirmOrderAction(order, newStatus);
    if (!action) return;
    busy.current.add(orderId); setPending(new Set(busy.current));
    try {
      await adminFetch(`/api/orders/${encodeURIComponent(orderId)}/status`, { method: 'PATCH', body: action });
      await invalidateCommerce(queryClient);
      await fetchOrders();
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) await fetchOrders();
      setErrorOrder(orders.find(o => o.id === orderId) || null);
      setShowErrorModal(true);
      setRequestError(error instanceof Error ? error.message : 'Status yenilənmədi');
    } finally { busy.current.delete(orderId); setPending(new Set(busy.current)); }
  };

  const handleBulkStatusChange = async (newStatus: string) => {
    if (!selectedOrders.size || bulkBusy.current || busy.current.size) return;
    const reason = ['CANCELLED', 'REFUNDED'].includes(newStatus) ? window.prompt('Səbəbi daxil edin') : undefined;
    if (reason === null || (reason !== undefined && !reason.trim())) return;
    bulkBusy.current = true; setBulkPending(true); setRequestError('');
    try {
      const ids = Array.from(selectedOrders).filter(id => {
        const order = orders.find(entry => entry.id === id);
        return order && allowedOrderTransitions(order.status, isPickupOrder(order)).includes(newStatus)
          && (newStatus !== 'CANCELLED' || (!orderHasPayment(order) && order.status !== 'OUT_FOR_DELIVERY'));
      });
      if (!ids.length) {
        setRequestError('Bu seçimdə toplu əməliyyata uyğun sifariş yoxdur. Ödənişli və yolda olan sifarişləri ayrı-ayrı ləğv edin.');
        return;
      }
      const results = await settleInBatches(ids, async id => {
        const response = await adminRequest(`/api/orders/${id}/status`, { method: 'PATCH', body: { status: newStatus, cancellationReason: reason } });
        if (!response.ok) { const data = await response.json(); throw new Error(data.error || 'Status yenilənmədi'); }
      }, 4);
      const failedIds = [...Array.from(selectedOrders).filter(id => !ids.includes(id)),
        ...ids.filter((_, index) => results[index].status === 'rejected')];
      setSelectedOrders(new Set(failedIds));
      if (failedIds.length) setRequestError(`${failedIds.length} sifariş yenilənmədi. Təkrar cəhd üçün seçili saxlanıldı.`);
      await invalidateCommerce(queryClient);
      await fetchOrders();
    } finally { bulkBusy.current = false; setBulkPending(false); }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      PENDING: 'bg-yellow-100 text-yellow-700 border-yellow-200',
      CONFIRMED: 'bg-blue-100 text-blue-700 border-blue-200',
      PROCESSING: 'bg-purple-100 text-purple-700 border-purple-200',
      SHIPPED: 'bg-indigo-100 text-indigo-700 border-indigo-200',
      DELIVERED: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      CANCELLED: 'bg-red-100 text-red-700 border-red-200',
    };
    return colors[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  };

  const getPaymentStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      UNPAID: 'bg-red-100 text-red-700',
      PENDING: 'bg-yellow-100 text-yellow-700',
      PAID: 'bg-emerald-100 text-emerald-700',
      REFUNDED: 'bg-orange-100 text-orange-700',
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
              const params = buildOrderSearch({ search: debouncedSearch, status: statusFilter, paymentStatus: paymentFilter, dateRange: dateFilter, page: 1 });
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

      {/* Statistics Cards — mobil-də üfüqi snap rail */}
      <div className="admin-stats-rail">
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <p className="text-xs text-slate-600 mb-1">Cəmi</p>
          <p className="text-2xl font-bold text-slate-900">{statistics.total}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <p className="text-xs text-slate-600 mb-1">Gözləyir</p>
          <p className="text-2xl font-bold text-yellow-600">{statistics.pending}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <p className="text-xs text-slate-600 mb-1">Təsdiqləndi</p>
          <p className="text-2xl font-bold text-blue-600">{statistics.confirmed}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <p className="text-xs text-slate-600 mb-1">Hazırlanır</p>
          <p className="text-2xl font-bold text-purple-600">{statistics.processing}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <p className="text-xs text-slate-600 mb-1">Yoldadır</p>
          <p className="text-2xl font-bold text-indigo-600">{statistics.shipped}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <p className="text-xs text-slate-600 mb-1">Çatdırıldı</p>
          <p className="text-2xl font-bold text-emerald-600">{statistics.delivered}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <p className="text-xs text-slate-600 mb-1">Ləğv edildi</p>
          <p className="text-2xl font-bold text-red-600">{statistics.cancelled}</p>
        </div>
        <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
          <p className="text-xs text-slate-600 mb-1">Gəlir</p>
          <p className="text-2xl font-bold text-emerald-600">{Number(statistics.totalRevenue || 0).toFixed(2)} ₼</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-ui-surface rounded-ui-sm p-4 border border-ui-line shadow-ui">
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="flex-1">
            <input
              type="text"
              placeholder="Sifariş nömrəsi, ad və ya telefon"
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

      {/* Bulk Actions */}
      {selectedOrders.size > 0 && (
        <div className="admin-sticky-bulk bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-emerald-800">
            {selectedOrders.size} sifariş seçildi
          </p>
          <div className="flex gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={bulkPending || pending.size > 0}
              onClick={() => void handleBulkStatusChange('CONFIRMED')}
            >
              Təsdiqlə
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={bulkPending || pending.size > 0}
              onClick={() => void handleBulkStatusChange('CANCELLED')}
            >
              Ləğv et
            </Button>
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
            const pickup = isPickupOrder(order);
            const transitions = allowedOrderTransitions(order.status, pickup).filter(s => s !== 'REFUNDED' || orderHasPayment(order));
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
              <div className="mt-2 flex items-center gap-2 pl-12">
                <select
                  value={order.status}
                  disabled={pending.has(order.id) || bulkPending}
                  aria-busy={pending.has(order.id)}
                  aria-label={`${order.orderNumber} statusu`}
                  onChange={(e) => void handleStatusChange(order.id, e.target.value)}
                  className={`min-h-11 flex-1 rounded-xl border px-3 text-xs font-semibold ${getStatusColor(order.status)}`}
                >
                  <option value={order.status}>{order.pickupStatus === 'EXPIRED' ? 'Təhvil müddəti bitib' : orderStatusLabel(order.status, pickup)}</option>
                  {transitions.map(status => (
                    <option key={status} value={status}>{orderActionLabel(status, pickup)}</option>
                  ))}
                </select>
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
                const pickup = isPickupOrder(order);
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
                    <select
                      value={order.status}
                      disabled={pending.has(order.id) || bulkPending}
                      aria-busy={pending.has(order.id)}
                      onChange={(e) => void handleStatusChange(order.id, e.target.value)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${getStatusColor(order.status)}`}
                    >
                      <option value={order.status}>{orderStatusLabel(order.status, pickup)}</option>
                      {allowedOrderTransitions(order.status, isPickupOrder(order)).filter(status => status !== 'REFUNDED' || orderHasPayment(order)).map(status => (
                        <option key={status} value={status}>{orderActionLabel(status, pickup)}</option>
                      ))}
                    </select>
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
                    <div className="flex items-center justify-end gap-2">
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

      {/* Error Modal */}
      {showErrorModal && errorOrder && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-ui-surface rounded-ui p-6 max-w-md w-full shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                <AlertCircle className="w-5 h-5 text-red-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Xəta baş verdi</h3>
            </div>
            <p className="text-slate-600 mb-4">
              Sifariş #{errorOrder.orderNumber} statusu yenilənərkən xəta baş verdi.
            </p>
            <div className="space-y-2 mb-4">
              <p className="text-sm text-slate-600">
                <strong>Müştəri:</strong> {errorOrder.customerName}
              </p>
              <p className="text-sm text-slate-600">
                <strong>Status:</strong> {errorOrder.status}
              </p>
            </div>
            <div className="flex gap-3">
              <Button
                variant="secondary"
                onClick={() => setShowErrorModal(false)}
                fullWidth
              >
                Bağla
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setShowErrorModal(false);
                  router.push(`/admin/orders/${errorOrder.id}`);
                }}
                fullWidth
              >
                Təfərrüfat et
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
