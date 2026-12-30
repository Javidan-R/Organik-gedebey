'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminFetch, HttpError } from '@/lib/fetch-admin';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { usePermissions } from '@/hooks/usePermissions';
import { RequirePermission } from '@/components/auth/Can';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Truck, Phone, MapPin, CheckCircle2, RotateCcw, Package,
  AlertTriangle, Clock, ChevronRight, X, Banknote,
} from 'lucide-react';

type DeliveryStatus = 'PENDING' | 'ASSIGNED' | 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED' | 'FAILED' | 'RETURNED';
type Delivery = {
  id: string; orderId: string; status: DeliveryStatus;
  scheduledDate: string | null; scheduledTimeSlot: string | null;
  courierNotes: string | null; failedReason: string | null;
  pickedUpAt: string | null; deliveredAt: string | null;
  order: { id: string; orderNumber: string; customerName: string; customerPhone: string; deliveryAddressText: string | null; total: string; status: string } | null;
  courier: { id: string; firstName: string | null; lastName: string | null; phone: string | null } | null;
};

const STATUS_META: Record<DeliveryStatus, { label: string; cls: string; icon: typeof Truck }> = {
  PENDING: { label: 'Gözləyir', cls: 'bg-slate-100 text-slate-700', icon: Clock },
  ASSIGNED: { label: 'Təyin olunub', cls: 'bg-blue-100 text-blue-800', icon: Package },
  PICKED_UP: { label: 'Yığıldı', cls: 'bg-indigo-100 text-indigo-800', icon: Package },
  IN_TRANSIT: { label: 'Yoldadır', cls: 'bg-amber-100 text-amber-800', icon: Truck },
  DELIVERED: { label: 'Çatdırıldı', cls: 'bg-emerald-100 text-emerald-800', icon: CheckCircle2 },
  FAILED: { label: 'Uğursuz', cls: 'bg-rose-100 text-rose-700', icon: AlertTriangle },
  RETURNED: { label: 'Qaytarıldı', cls: 'bg-orange-100 text-orange-800', icon: RotateCcw },
};

/* Kuryer üçün irəli keçidlər — backend COURIER_TRANSITIONS ilə eynidir */
const NEXT_ACTIONS: Partial<Record<DeliveryStatus, { status: DeliveryStatus; label: string; icon: typeof Truck; cls: string }[]>> = {
  ASSIGNED: [{ status: 'PICKED_UP', label: 'Məhsulu yığdım', icon: Package, cls: 'bg-indigo-600' }],
  PICKED_UP: [{ status: 'IN_TRANSIT', label: 'Yola çıxdım', icon: Truck, cls: 'bg-amber-600' }],
  IN_TRANSIT: [
    { status: 'DELIVERED', label: 'Çatdırıldı', icon: CheckCircle2, cls: 'bg-emerald-600' },
    { status: 'FAILED', label: 'Çatdıra bilmədim', icon: AlertTriangle, cls: 'bg-rose-600' },
  ],
  FAILED: [{ status: 'PICKED_UP', label: 'Yenidən cəhd', icon: RotateCcw, cls: 'bg-indigo-600' }],
};

const FILTERS: { key: string; label: string; statuses: DeliveryStatus[] }[] = [
  { key: 'active', label: 'Aktiv', statuses: ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] },
  { key: 'delivered', label: 'Çatdırıldı', statuses: ['DELIVERED'] },
  { key: 'issues', label: 'Problemli', statuses: ['FAILED', 'RETURNED', 'PENDING'] },
  { key: 'all', label: 'Hamısı', statuses: ['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'RETURNED'] },
];

function money(v: string | number | null | undefined) {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? `${n.toFixed(2)} ₼` : '—';
}

export default function DeliveriesPage() {
  return (
    <RequirePermission permission="delivery:read">
      <DeliveriesWorkspace />
    </RequirePermission>
  );
}

function DeliveriesWorkspace() {
  const { user } = useAdminAuth();
  const { isDelivery } = usePermissions();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('active');
  const [selected, setSelected] = useState<Delivery | null>(null);
  const [note, setNote] = useState('');
  const [failReason, setFailReason] = useState('');
  const [error, setError] = useState('');

  const statuses = FILTERS.find(f => f.key === filter)?.statuses ?? [];
  const query = useQuery({
    queryKey: ['admin-deliveries', filter, isDelivery ? user?.id : 'all'],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      // Kuryer yalnız özününküləri görür — backend də eyni filteri tətbiq edir (data-level)
      if (!isDelivery) params.set('status', filter === 'all' ? 'all' : '');
      const qs = params.toString();
      return adminFetch<{ deliveries: Delivery[] }>(`/api/deliveries${qs ? `?${qs}` : ''}`, { signal });
    },
    refetchInterval: 30_000,
  });

  const items = (query.data?.deliveries ?? []).filter(d =>
    filter === 'all' || statuses.includes(d.status));

  const update = useMutation({
    mutationFn: (body: { deliveryId: string; status?: DeliveryStatus; courierNotes?: string; failedReason?: string }) =>
      adminFetch('/api/deliveries', { method: 'PATCH', body }),
    onSuccess: () => {
      setSelected(null); setNote(''); setFailReason(''); setError('');
      void qc.invalidateQueries({ queryKey: ['admin-deliveries'] });
    },
    onError: (e) => setError(e instanceof HttpError ? e.message : 'Yeniləmə alınmadı'),
  });

  const actions = selected ? NEXT_ACTIONS[selected.status] ?? [] : [];
  const act = (status: DeliveryStatus) => {
    if (!selected) return;
    update.mutate({
      deliveryId: selected.id,
      status,
      ...(note.trim() ? { courierNotes: note.trim() } : {}),
      ...(status === 'FAILED' && failReason.trim() ? { failedReason: failReason.trim() } : {}),
    });
  };

  return (
    <div className="admin-page-enter mx-auto max-w-5xl space-y-4 p-4 pb-24 sm:p-6">
      <header className="rounded-2xl bg-gradient-to-br from-emerald-900 to-teal-950 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-white/10"><Truck className="size-6" /></span>
          <div>
            <h1 className="text-xl font-black">Çatdırılmalar</h1>
            <p className="text-xs text-white/70">
              {isDelivery ? 'Sizə təyin olunmuş sifarişlər' : 'Bütün kuryer reysləri'} · {items.length} göstərilir
            </p>
          </div>
        </div>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="tablist">
          {FILTERS.map(f => (
            <button key={f.key} role="tab" aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${filter === f.key ? 'bg-white text-emerald-950' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}>
              {f.label}
            </button>
          ))}
        </div>
      </header>

      {query.isPending && <p className="py-10 text-center text-sm text-slate-500">Yüklənir…</p>}
      {query.isError && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">Çatdırılmalar yüklənmədi. <button className="underline" onClick={() => void query.refetch()}>Yenidən cəhd</button></p>}
      {query.isSuccess && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Truck className="mx-auto size-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-600">Bu filtrdə çatdırılma yoxdur</p>
        </div>
      )}

      <ul className="space-y-3">
        {items.map(d => {
          const meta = STATUS_META[d.status];
          const Icon = meta.icon;
          return (
            <motion.li key={d.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-slate-900">{d.order?.orderNumber ?? 'Sifariş'}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${meta.cls}`}>
                      <Icon className="size-3" /> {meta.label}
                    </span>
                    <span className="text-xs font-bold text-emerald-800">{money(d.order?.total)}</span>
                  </div>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-800">{d.order?.customerName}</p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                    <MapPin className="size-3 shrink-0" /> {d.order?.deliveryAddressText ?? '—'}
                  </p>
                  {d.scheduledDate && (
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Plan: {new Date(d.scheduledDate).toLocaleDateString('az-AZ')}{d.scheduledTimeSlot ? ` · ${d.scheduledTimeSlot}` : ''}
                    </p>
                  )}
                  {d.failedReason && <p className="mt-1 text-[11px] font-semibold text-rose-600">Səbəb: {d.failedReason}</p>}
                </div>
                <ChevronRight className="mt-1 size-5 shrink-0 text-slate-300" />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                {d.order?.customerPhone && (
                  <a href={`tel:${d.order.customerPhone}`}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-50 px-3 text-xs font-bold text-emerald-800">
                    <Phone className="size-3.5" /> Zəng et
                  </a>
                )}
                {d.order?.deliveryAddressText && (
                  <a href={`https://maps.google.com/?q=${encodeURIComponent(d.order.deliveryAddressText)}`}
                    target="_blank" rel="noreferrer"
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-700">
                    <MapPin className="size-3.5" /> Xəritə
                  </a>
                )}
                <button type="button" onClick={() => { setSelected(d); setNote(d.courierNotes ?? ''); setFailReason(''); setError(''); }}
                  className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-black text-white">
                  Status yenilə <ChevronRight className="size-3.5" />
                </button>
              </div>
            </motion.li>
          );
        })}
      </ul>

      {/* Status yeniləmə modalı */}
      <AnimatePresence>
        {selected && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-end bg-black/50 p-0 sm:place-items-center sm:p-4"
            onClick={() => !update.isPending && setSelected(null)}>
            <motion.div initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-black text-slate-900">{selected.order?.orderNumber}</h2>
                  <p className="text-xs text-slate-500">{STATUS_META[selected.status].label} → yeni status</p>
                </div>
                <button type="button" onClick={() => setSelected(null)} className="grid size-9 place-items-center rounded-full bg-slate-100" aria-label="Bağla">
                  <X className="size-4" />
                </button>
              </div>

              {actions.length > 0 && (
                <div className="space-y-2">
                  {actions.map(a => (
                    <button key={a.status} type="button" disabled={update.isPending}
                      onClick={() => act(a.status)}
                      className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-black text-white ${a.cls} disabled:opacity-50`}>
                      <a.icon className="size-4" /> {a.label}
                    </button>
                  ))}
                </div>
              )}
              {actions.length === 0 && (
                <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Bu statusdan daha irəli keçid mümkün deyil.</p>
              )}

              <label className="mt-4 block text-xs font-bold text-slate-700">
                Qeyd
                <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={1000}
                  placeholder="məs. Qapı önündə təhvil verdi"
                  className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" />
              </label>
              {actions.some(a => a.status === 'FAILED') && (
                <label className="mt-2 block text-xs font-bold text-slate-700">
                  Uğursuzluq səbəbi
                  <input value={failReason} onChange={e => setFailReason(e.target.value)} maxLength={500}
                    placeholder="məs. Müştəri evdə deyildi"
                    className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" />
                </label>
              )}
              {error && <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
