'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Undo2, Search, Check, X, PackageCheck, Ban, Loader2,
  ChevronLeft, ChevronRight, MessageSquareWarning,
} from 'lucide-react';
import { adminFetch } from '@/lib/fetch-admin';
import { RETURN_STATUS_LABELS, type ReturnStatus } from '@/lib/commerce/returns';

type ReturnRow = {
  id: string;
  status: ReturnStatus;
  qty: number;
  reason: string;
  refundAmount: string | null;
  adminNote: string | null;
  createdAt: string;
  decidedAt: string | null;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  customerName: string;
  customerPhone: string | null;
  itemName: string;
  itemVariant: string | null;
  itemQty: number;
  itemPrice: string;
};

type ReturnsResponse = {
  returns: ReturnRow[];
  pendingCount: number;
  pagination: { page: number; total: number; totalPages: number; hasMore: boolean };
};

const STATUS_TABS: { id: ReturnStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'Hamısı' },
  { id: 'REQUESTED', label: 'Gözləyir' },
  { id: 'APPROVED', label: 'Təsdiqlənib' },
  { id: 'COMPLETED', label: 'Tamamlanıb' },
  { id: 'REJECTED', label: 'Rədd edilib' },
  { id: 'CANCELLED', label: 'Ləğv edilib' },
];

const STATUS_STYLES: Record<ReturnStatus, string> = {
  REQUESTED: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-sky-100 text-sky-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800',
  REJECTED: 'bg-rose-100 text-rose-800',
  CANCELLED: 'bg-slate-100 text-slate-600',
};

const dateFmt = new Intl.DateTimeFormat('az-AZ', { timeZone: 'Asia/Baku', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const money = (value: string | number | null | undefined) =>
  value == null ? '—' : `${Number(value).toLocaleString('az-AZ', { maximumFractionDigits: 2 })} ₼`;

export default function AdminReturnsPage() {
  const [status, setStatus] = useState<ReturnStatus | 'all'>('REQUESTED');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const cache = useQueryClient();

  const query = useQuery({
    queryKey: ['admin-returns', status, search, page],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (status !== 'all') params.set('status', status);
      if (search.trim()) params.set('search', search.trim());
      return adminFetch<ReturnsResponse>(`/api/admin/returns?${params}`, { signal, cache: 'no-store' });
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  const data = query.data;
  const pendingCount = data?.pendingCount ?? 0;

  async function act(id: string, action: 'APPROVE' | 'REJECT' | 'COMPLETE' | 'CANCEL', withNote = false) {
    setBusyId(id);
    try {
      await adminFetch(`/api/admin/returns/${id}`, {
        method: 'PATCH',
        body: { action, ...(withNote && note.trim() ? { note: note.trim() } : {}) },
      });
      toast.success(action === 'COMPLETE' ? 'Qaytarma tamamlandı, stok bərpa edildi' : 'Sorğu yeniləndi');
      setNoteFor(null);
      setNote('');
      await cache.invalidateQueries({ queryKey: ['admin-returns'] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Əməliyyat alınmadı');
    } finally {
      setBusyId(null);
    }
  }

  const tabs = useMemo(() => STATUS_TABS, []);

  return (
    <section className="space-y-5">
      <header className="admin-movement-hero flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-950 p-4 text-white sm:p-6">
        <div>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-200">
            <Undo2 className="h-4 w-4" /> Satış sonrası
          </p>
          <h1 className="mt-1 text-xl font-black sm:text-2xl">Geri qaytarmalar</h1>
          <p className="mt-1 text-xs text-emerald-200/80 sm:text-sm">
            {pendingCount > 0 ? `${pendingCount} sorğu qərar gözləyir` : 'Gözləyən sorğu yoxdur'}
          </p>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder="Sifariş №, məhsul və ya müştəri axtar…"
            className="w-full rounded-xl border border-ui-line bg-ui-surface py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl bg-slate-200/70 p-1 w-fit" role="tablist" aria-label="Status filtri">
        {tabs.map(tab => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={status === tab.id}
            onClick={() => { setStatus(tab.id); setPage(1); }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${status === tab.id ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {query.isError && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Sorğular yüklənmədi. <button type="button" className="font-bold underline" onClick={() => void query.refetch()}>Yenidən yoxla</button>
        </p>
      )}
      {query.isPending && (
        <ul className="space-y-2" aria-hidden="true">
          {[0, 1, 2].map(i => (
            <li key={i} className="admin-skeleton flex gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="admin-skeleton-line h-10 w-10 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="admin-skeleton-line h-3 w-1/3 rounded" />
                <div className="admin-skeleton-line h-2.5 w-2/3 rounded" />
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && !data.returns.length && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-12 text-center">
          <Undo2 className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-bold text-slate-700">Bu statusda qaytarma yoxdur</p>
        </div>
      )}

      <ul className="space-y-3">
        {data?.returns.map(row => {
          const busy = busyId === row.id;
          const actionable = row.status === 'REQUESTED' || row.status === 'APPROVED';
          return (
            <li key={row.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Undo2 className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/admin/orders?search=${encodeURIComponent(row.orderNumber)}`} className="font-bold text-emerald-800 hover:underline">
                        {row.orderNumber}
                      </Link>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLES[row.status]}`}>
                        {RETURN_STATUS_LABELS[row.status] ?? row.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">
                      <strong>{row.itemName}</strong>{row.itemVariant ? ` · ${row.itemVariant}` : ''}
                      <span className="text-slate-500"> — {row.qty} ədəd (sətirdə {row.itemQty})</span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {row.customerName}{row.customerPhone ? ` · ${row.customerPhone}` : ''} · {dateFmt.format(new Date(row.createdAt))}
                    </p>
                    <p className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-600">
                      <MessageSquareWarning className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      {row.reason}
                    </p>
                    {row.adminNote && <p className="mt-1 text-xs text-slate-500">Qeyd: {row.adminNote}</p>}
                    {noteFor === row.id && (
                      <div className="mt-2 flex gap-2">
                        <input
                          value={note}
                          onChange={e => setNote(e.target.value)}
                          placeholder="Qeyd (istəyə görə)…"
                          maxLength={500}
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                        />
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-900">{money(row.refundAmount)}</p>
                  <p className="text-[11px] text-slate-500">gözlənilən geri ödəniş</p>
                </div>
              </div>
              {actionable && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  {row.status === 'REQUESTED' && (
                    <button type="button" disabled={busy} onClick={() => void act(row.id, 'APPROVE')}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50">
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Təsdiqlə
                    </button>
                  )}
                  <button type="button" disabled={busy}
                    onClick={() => { if (noteFor === row.id) { void act(row.id, 'COMPLETE', true); } else { setNoteFor(row.id); setNote(''); } }}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PackageCheck className="h-3.5 w-3.5" />}
                    {noteFor === row.id ? 'Təsdiq et — tamamla' : 'Tamamla (stok bərpa)'}
                  </button>
                  <button type="button" disabled={busy} onClick={() => { setNoteFor(row.id); setNote(''); }}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
                    <MessageSquareWarning className="h-3.5 w-3.5" /> Qeyd əlavə et
                  </button>
                  <button type="button" disabled={busy} onClick={() => void act(row.id, 'REJECT')}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-rose-200 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                    <X className="h-3.5 w-3.5" /> Rədd et
                  </button>
                  <button type="button" disabled={busy} onClick={() => void act(row.id, 'CANCEL')}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-500 hover:text-slate-800 disabled:opacity-50">
                    <Ban className="h-3.5 w-3.5" /> Ləğv et
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {data && data.pagination.totalPages > 1 && (
        <nav className="flex items-center justify-between" aria-label="Səhifələmə">
          <button type="button" disabled={page <= 1 || query.isFetching} onClick={() => setPage(p => p - 1)}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-ui-line px-4 text-sm font-semibold disabled:opacity-50">
            <ChevronLeft size={16} /> Əvvəlki
          </button>
          <span className="text-sm text-slate-500">{page} / {data.pagination.totalPages} · {data.pagination.total} sorğu</span>
          <button type="button" disabled={!data.pagination.hasMore || query.isFetching} onClick={() => setPage(p => p + 1)}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-ui-line px-4 text-sm font-semibold disabled:opacity-50">
            Növbəti <ChevronRight size={16} />
          </button>
        </nav>
      )}
    </section>
  );
}
