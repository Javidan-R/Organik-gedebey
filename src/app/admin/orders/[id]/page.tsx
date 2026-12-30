'use client';

import { type OrderStatusRequest } from '@/lib/commerce/admin-order-action';
import { usePermissions } from '@/hooks/usePermissions';
import { useState } from 'react';
import { OrderActionDialog, type OrderActionSelection } from '@/components/admin/orders/OrderActionDialog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Package, MapPin, Clock, Printer, History, UserRound, ImageOff } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { OrderProgress } from '@/components/account/OrderProgress';
import { OrderAmounts } from '@/components/account/OrderAmounts';
import { analyticsMoney } from '@/lib/analytics/contracts';
import { invalidateCommerce } from '@/lib/commerce/query-invalidation';
import { adminFetch, HttpError } from '@/lib/fetch-admin';
import { availableOrderActions, fulfillmentSummary, orderActionLabel, isPickupOrder, orderDate, orderStatusLabel, paymentLabels, pickupWindowEnded, type OrderOverview } from '@/lib/commerce/order-view';
import { WhatsAppShareButton } from '@/components/admin/WhatsAppShareButton';
import { orderShareLink } from '@/lib/whatsapp-share';
import { resolveImageUrl } from '@/utils/product';

type OrderHistoryEntry = {
  id: string;
  action: string;
  details: { previousStatus?: string; status?: string; pickupStatus?: string | null; reason?: string | null } | null;
  createdAt: string;
  user?: { firstName: string | null; lastName: string | null } | null;
};

type OrderDetail = OrderOverview & {
  userId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  customerNotes: string | null;
  cancellationReason: string | null;
  items: {
    id: string;
    productId: string | null;
    basketId: string | null;
    productName: string;
    variantName: string | null;
    qty: number; unit?: string | null;
    priceAtOrder: string;
    subtotal: string;
    product?: { images?: { url: string; displayOrder?: number | null }[] | null } | null;
    basket?: { media?: { url: string; displayOrder?: number | null }[] | null } | null;
  }[];
  history?: OrderHistoryEntry[];
  customerStats?: { totalOrders: number; deliveredOrders: number; totalSpent: string } | null;
};

export default function AdminOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const client = useQueryClient();
  const [action, setAction] = useState<OrderActionSelection | null>(null);
  const queryKey = ['orders', 'admin-detail', id] as const;
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const data = await adminFetch<{ order: OrderDetail }>(`/api/orders/${encodeURIComponent(id)}`, { signal });
      return data.order;
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const updateStatus = useMutation({
    mutationFn: (body: OrderStatusRequest) => adminFetch(
      `/api/orders/${encodeURIComponent(id)}/status`, { method: 'PATCH', body }
    ),
    onSuccess: async () => { await invalidateCommerce(client); },
    onError: async error => {
      if (error instanceof HttpError && error.status === 409) await query.refetch();
    },
  });
  const order = query.data;
  function changeStatus(status: string) {
    if (!order || updateStatus.isPending) return;
    setAction({ orders: [order], status });
  }
  const fulfillment = order && fulfillmentSummary(order);
  const pickup = Boolean(order && isPickupOrder(order));
  const MethodIcon = pickup ? Clock : MapPin;
  const { can, isDelivery } = usePermissions();
  const transitions = order && !isDelivery ? availableOrderActions(order).filter(status => can(status === 'CANCELLED' ? 'orders:cancel' : 'orders:update-status')) : [];

  return (
    <main className="admin-page-enter mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <Link href="/admin/orders" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800"><ArrowLeft size={16} /> Sifarişlərə qayıt</Link>
      {query.isPending && <p role="status">Sifariş yüklənir…</p>}
      {query.isError && <p role="alert">{query.error.message} <button onClick={() => void query.refetch()} className="underline">Yenidən yoxla</button></p>}
      {order && fulfillment && <>
        <header className="rounded-[1.75rem] bg-gradient-to-br from-[#294c39] to-[#142d21] p-5 text-white sm:p-7">
          <p className="text-sm text-emerald-200">{orderDate(order.createdAt, true)} · Bakı vaxtı</p>
          <h1 className="mt-1 text-2xl font-bold">{order.orderNumber}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-[#f1dfa9] px-3 py-1.5 text-[#233b2e]">{order.pickupStatus === 'EXPIRED' ? 'Təhvil müddəti bitib' : orderStatusLabel(order.status, pickup)}</span>
            <span className="rounded-full border border-white/30 px-3 py-1.5">{paymentLabels[order.paymentStatus] ?? order.paymentStatus}</span>
            {order && (
              <WhatsAppShareButton size="sm" label="Müştəriyə paylaş" className="!bg-white/15 !text-white !border-white/30 !shadow-none"
                href={orderShareLink({
                  orderNumber: order.orderNumber,
                  customerName: order.customerName,
                  customerPhone: order.customerPhone,
                  statusLabel: orderStatusLabel(order.status, pickup),
                  paymentLabel: paymentLabels[order.paymentStatus] ?? order.paymentStatus,
                  total: order.total,
                  items: order.items.map(i => ({ productName: i.productName, variantName: i.variantName, qty: i.qty, lineTotal: Number(i.subtotal) })),
                  deliveryAddress: order.deliveryAddressText,
                  note: order.customerNotes ?? undefined,
                }, order.customerPhone?.replace(/\D/g, '').startsWith('0') ? `994${order.customerPhone.replace(/\D/g, '').slice(1)}` : order.customerPhone?.replace(/\D/g, ''))} />
            )}
            <button type="button" onClick={() => window.print()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/30 px-3.5 text-xs font-semibold text-white transition hover:bg-white/10">
              <Printer size={14} /> Çap et
            </button>
          </div>
        </header>
        {!order.orderNumber.startsWith('POS-') && <OrderProgress dates={order} status={order.status} pickup={pickup} expired={order.pickupStatus === 'EXPIRED'} />}
        {transitions.length > 0 && (
          <section className="flex flex-wrap items-center gap-2 rounded-ui border border-ui-line bg-ui-surface p-4" aria-label="Sifariş statusu">
            <span className="mr-2 text-sm font-semibold">Statusu yenilə</span>
            {transitions.map(status => <button type="button" key={status} disabled={updateStatus.isPending} onClick={() => changeStatus(status)}
              className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${status === 'CANCELLED' ? 'border-red-200 text-red-800' : 'border-emerald-200 text-emerald-900'}`}>
              {orderActionLabel(status, pickup)}
            </button>)}
            {can('orders:cancel') && order.pickupSlotId && order.pickupStatus === 'READY' && pickupWindowEnded(order) && (
              <button type="button" disabled={updateStatus.isPending} className="min-h-11 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                onClick={() => setAction({ orders: [order], status: 'CANCELLED', expired: true })}>Təhvil müddəti bitib</button>
            )}
          </section>
        )}
        {updateStatus.isError && <p role="alert" className="text-sm text-red-800">{updateStatus.error.message}</p>}
        <div className="grid gap-4 md:grid-cols-2">
          <section className="space-y-2 rounded-ui border border-ui-line bg-ui-surface p-5">
            <h2 className="flex items-center gap-2 font-bold"><MethodIcon size={18} /> {fulfillment.label}</h2>
            <p className="text-sm text-slate-700">{fulfillment.detail || 'Məlumat qeyd edilməyib'}</p>
            {fulfillment.status && <p className="text-sm font-semibold text-emerald-800">{fulfillment.status}</p>}
            {order.customerNotes && <p className="whitespace-pre-wrap text-sm text-slate-600">{order.customerNotes}</p>}
            {order.cancellationReason && <p className="text-sm text-red-800">{order.status === 'REFUNDED' ? 'Geri ödəniş səbəbi' : 'Ləğv səbəbi'} · {order.cancellationReason}</p>}
          </section>
          <section className="space-y-2 rounded-ui border border-ui-line bg-ui-surface p-5">
            <h2 className="flex items-center gap-2 font-bold"><UserRound size={18} /> Müştəri</h2>
            {order.userId ? <Link className="text-sm font-semibold text-emerald-800 underline" href={`/admin/users/${order.userId}`}>{order.customerName}</Link> : <p className="text-sm">{order.customerName}</p>}
            <a href={`tel:${order.customerPhone.replace(/[^+\d]/g, '')}`} className="inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold text-emerald-800">{order.customerPhone} · Zəng et</a>
            {order.customerEmail && <p className="break-all text-sm text-slate-700">{order.customerEmail}</p>}
            {order.customerStats && (
              <div className="mt-2 grid grid-cols-3 gap-2 rounded-xl bg-emerald-50/70 p-3 text-center">
                <div><strong className="block text-base text-emerald-900">{order.customerStats.totalOrders}</strong><span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Sifariş</span></div>
                <div><strong className="block text-base text-emerald-900">{order.customerStats.deliveredOrders}</strong><span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Çatdırılıb</span></div>
                <div><strong className="block text-base text-emerald-900">{analyticsMoney(order.customerStats.totalSpent)}</strong><span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Ödənilib</span></div>
              </div>
            )}
          </section>
        </div>
        <section className="space-y-4 rounded-ui border border-ui-line bg-ui-surface p-5">
          <h2 className="flex items-center gap-2 font-bold"><Package size={18} /> Sifarişin tərkibi</h2>
          <ul className="divide-y divide-slate-100">
            {order.items.map(item => {
              const media = [...(item.product?.images ?? []), ...(item.basket?.media ?? [])]
                .filter(entry => typeof entry?.url === 'string' && entry.url.trim())
                .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
              const image = media[0]?.url ?? null;
              return (
                <li key={item.id} className="flex items-center gap-3 py-3 text-sm">
                  <span className="relative size-12 shrink-0 overflow-hidden rounded-xl border border-ui-line bg-ui-tint">
                    {image
                      ? <img src={resolveImageUrl(image, '/placeholder.jpg')} alt={item.productName} className="h-full w-full object-cover" loading="lazy" />
                      : <span className="grid h-full w-full place-items-center text-slate-300"><ImageOff size={18} /></span>}
                  </span>
                  <div className="min-w-0 flex-1">
                    <strong className="block truncate">
                      {item.productId
                        ? <Link href={`/admin/products/${item.productId}`} className="text-emerald-800 hover:underline">{item.productName}</Link>
                        : item.productName}
                    </strong>
                    {item.variantName && <span className="text-slate-600">{item.variantName}</span>}
                    <p className="text-slate-600">{item.qty} {item.unit || "ədəd"} × {analyticsMoney(item.priceAtOrder)}</p>
                  </div>
                  <b className="shrink-0">{analyticsMoney(item.subtotal)}</b>
                </li>
              );
            })}
          </ul>
          <OrderAmounts order={order} pickup={pickup} />
        </section>
        {(order.history?.length ?? 0) > 0 && (
          <section className="space-y-4 rounded-ui border border-ui-line bg-ui-surface p-5">
            <h2 className="flex items-center gap-2 font-bold"><History size={18} /> Status tarixçəsi</h2>
            <ol className="relative space-y-4 border-l-2 border-emerald-100 pl-5">
              {order.history!.map(entry => {
                const details = entry.details;
                const from = details?.previousStatus ? orderStatusLabel(details.previousStatus, pickup) : null;
                const to = details?.status ? orderStatusLabel(details.status, pickup) : entry.action;
                const actor = [entry.user?.firstName, entry.user?.lastName].filter(Boolean).join(' ') || 'Sistem';
                return (
                  <li key={entry.id} className="relative">
                    <span className="absolute -left-[1.42rem] top-1 size-2.5 rounded-full border-2 border-white bg-emerald-500" aria-hidden="true" />
                    <p className="text-sm font-semibold text-ui-ink">
                      {from ? `${from} → ` : ''}{to}
                    </p>
                    <p className="text-xs text-ui-muted">
                      {orderDate(entry.createdAt, true)} · {actor}
                      {details?.reason ? ` · ${details.reason}` : ''}
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </>}
      {action && <OrderActionDialog selection={action} submit={async body => { await updateStatus.mutateAsync(body); }} close={() => setAction(null)} />}
    </main>
  );
}
