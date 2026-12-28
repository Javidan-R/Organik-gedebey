'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useAuthStore } from '@/lib/auth-store';
import { requestJson } from '@/lib/api/client';
import type { Notification } from '@/types/notification';

export function OrderNotificationInbox() {
  const userId = useAuthStore(s => s.user?.id);
  const client = useQueryClient();
  const queryKey = ['customer', 'notifications', userId, 'list'] as const;
  const query = useQuery({
    queryKey, enabled: Boolean(userId),
    queryFn: async ({ signal }) => (await requestJson<{ notifications: Notification[] }>('/api/notifications?scope=customer&limit=50', { signal, cache: 'no-store' })).notifications,
    staleTime: 12_000,
  });
  const notices = (query.data ?? []).filter(n => n.refType === 'ORDER');
  const unread = notices.filter(n => !n.isRead).length;
  async function markRead(id: string) {
    await requestJson(`/api/notifications/${id}/read?scope=customer`, { method: 'POST' });
    await client.invalidateQueries({ queryKey });
  }
  if (!notices.length) return null;
  return <details className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-emerald-950">
    <summary className="flex min-h-11 cursor-pointer items-center gap-3 font-bold">
      <Bell size={21} /> Sifariş bildirişləri
      {unread > 0 && <span className="rounded-full bg-emerald-800 px-2 py-1 text-xs text-white">{unread} yeni</span>}
    </summary>
    <ul className="mt-3 grid gap-2">
      {notices.slice(0, 10).map(n => <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-white p-3">
        <Link href={`/account/orders#${n.refId}`} className="min-w-0 flex-1">
          <strong className="text-sm">{n.title}</strong>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.message}</p>
          <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">Sifarişə bax <ChevronRight size={13} /></span>
        </Link>
        {!n.isRead && <button type="button" onClick={() => void markRead(n.id).catch(() => client.invalidateQueries({ queryKey }))} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-emerald-200" aria-label="Oxundu kimi işarələ"><Check size={18} /></button>}
      </li>)}
    </ul>
  </details>;
}
