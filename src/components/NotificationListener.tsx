'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Volume2, VolumeX, X } from 'lucide-react';
import Link from 'next/link';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useAuthStore } from '@/lib/auth-store';
import { requestJson } from '@/lib/api/client';
import type { Notification } from '@/types/notification';
import toast from 'react-hot-toast';

export function NotificationListener() {
  const pathname = usePathname();
  return pathname.startsWith('/admin') ? <AdminNotificationListener /> : <CustomerNotificationListener />;
}

function AdminNotificationListener() {
  const { user } = useAdminAuth();
  return <NotificationMonitor admin userId={user?.id} />;
}

function CustomerNotificationListener() {
  const user = useAuthStore(state => state.user);
  return <NotificationMonitor admin={false} userId={user?.role === 'CUSTOMER' ? user.id : undefined} />;
}

/* ------------------------------------------------------------------ */
/* Yüzən bildiriş vidceti — sessiya ərzində bağlana bilir.             */
/* 이전: heç bir close düyməsi yox idi, istifadəçi "ekrandan          */
/* silinmir" deyirdi. İndi X basılanda sessionStorage-da işarələnir    */
/* və növbəti tab sessiyasında yenə görünür.                           */
/* ------------------------------------------------------------------ */
const NOTIF_WIDGET_HIDDEN_KEY = 'yaylaq-admin-notif-widget-hidden';
const NOTIF_WIDGET_EVENT = 'yaylaq-notif-widget-change';

function subscribeNotifWidget(onChange: () => void) {
  window.addEventListener(NOTIF_WIDGET_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(NOTIF_WIDGET_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}
const getNotifWidgetHidden = () => sessionStorage.getItem(NOTIF_WIDGET_HIDDEN_KEY) === '1';
const getNotifWidgetHiddenServer = () => false;

function hideNotifWidget() {
  sessionStorage.setItem(NOTIF_WIDGET_HIDDEN_KEY, '1');
  window.dispatchEvent(new Event(NOTIF_WIDGET_EVENT));
}

function NotificationMonitor({ admin, userId }: { admin: boolean; userId?: string }) {
  const client = useQueryClient();
  const context = useRef<AudioContext | null>(null);
  const seen = useRef<{ key: string; ids: Set<string> } | null>(null);
  const [sound, setSound] = useState(false);
  const key = admin ? 'admin' : 'customer';
  const canListen = Boolean(userId);
  const queryKey = [key, 'notifications', userId, 'list'] as const;
  const countQuery = useQuery({
    queryKey: [key, 'notifications', userId, 'unread'],
    enabled: canListen && admin,
    queryFn: async ({ signal }) => (await requestJson<{ count: number }>('/api/notifications/unread-count', { signal, cache: 'no-store' })).count,
    staleTime: 12_000,
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const query = useQuery({
    queryKey,
    enabled: canListen,
    queryFn: async ({ signal }) => (await requestJson<{ notifications: Notification[] }>(
      `/api/notifications?limit=50${admin ? '' : '&scope=customer'}`, { signal, cache: 'no-store' }
    )).notifications,
    staleTime: 12_000,
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
    retry: false,
  });

  useEffect(() => () => { void context.current?.close().catch(() => {}); context.current = null; }, []);

  useEffect(() => {
    if (!canListen || !userId) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    void import('@/lib/pusher/client').then(({ subscribeToNotifications }) => {
      if (!disposed) unsubscribe = subscribeToNotifications(userId, () => {
        void client.invalidateQueries({ queryKey: [key, 'notifications', userId] });
      });
    }).catch(() => {});
    return () => { disposed = true; unsubscribe?.(); };
  }, [canListen, userId, client, key]);

  function playAlert() {
    const audio = context.current;
    if (!audio || audio.state !== 'running') return;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const start = audio.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(840, start);
    oscillator.frequency.exponentialRampToValueAtTime(620, start + .18);
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(.13, start + .025);
    gain.gain.exponentialRampToValueAtTime(.0001, start + .24);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + .25);
  }

  async function toggleSound() {
    if (sound) {
      setSound(false);
      return;
    }
    try {
      context.current ??= new AudioContext();
      await context.current.resume();
      setSound(true);
      playAlert();
    } catch { toast.error('Səs aktivləşdirilmədi'); }
  }

  useEffect(() => {
    if (!canListen || !query.data) return;
    const identity = `${key}:${userId}`;
    const previous = seen.current;
    const ids = new Set(query.data.map(item => item.id));
    seen.current = { key: identity, ids };
    if (!previous || previous.key !== identity) return;
    const fresh = query.data.filter(item => !previous.ids.has(item.id) && !item.isRead);
    if (!fresh.length) return;
    for (const item of fresh.slice(0, 3)) {
      const href = item.refType === 'ORDER' && item.refId
        ? admin ? `/admin/orders/${item.refId}` : `/account/orders#${item.refId}`
        : admin ? '/admin/notifications' : '/account/orders';
      toast((t) => <div className="flex min-w-0 items-start gap-2">
        <div className="grid min-w-0 flex-1 gap-1">
          <strong className="text-sm">{item.title}</strong>
          <p className="text-xs text-slate-600">{item.message}</p>
          <Link href={href} onClick={() => toast.remove(t.id)} className="text-sm font-bold text-emerald-800">Ətraflı bax →</Link>
        </div>
        <button type="button" aria-label="Bildirişi bağla" onClick={() => toast.remove(t.id)}
          className="-mr-1 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600">
          <X size={14} />
        </button>
      </div>, { id: `notice-${item.id}`, duration: 5000, icon: <Bell size={20} /> });
    }
    if (fresh.some(item => item.refType === 'ORDER')) {
      void client.invalidateQueries({ queryKey: admin ? ['orders'] : ['account-orders'] });
    }
    if (sound) playAlert();
  }, [query.data, canListen, key, userId, admin, client, sound]);

  const widgetHidden = useSyncExternalStore(subscribeNotifWidget, getNotifWidgetHidden, getNotifWidgetHiddenServer);
  if (!canListen || !admin || widgetHidden) return null;
  const unread = countQuery.data ?? 0;
  return <div className="fixed bottom-20 right-4 lg:bottom-5 z-[70] flex items-center gap-1 rounded-xl border border-emerald-200 bg-white p-1 shadow-lg">
    <Link href="/admin/notifications" className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-bold text-emerald-900" aria-label="Bildirişlər">
      <Bell size={19} />{unread > 0 && <span className="rounded-full bg-red-700 px-2 py-1 text-xs text-white">{unread}</span>}
    </Link>
    <button type="button" aria-pressed={sound} aria-label={sound ? 'Bildiriş səsini söndür' : 'Bildiriş səsini aktivləşdir'} onClick={() => void toggleSound()} className="grid min-h-11 min-w-11 place-items-center rounded-lg bg-emerald-50 text-emerald-900">
      {sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
    </button>
    <button type="button" aria-label="Bildiriş panelini gizlət" title="Gizlət" onClick={hideNotifWidget} className="grid min-h-11 min-w-11 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600">
      <X size={16} />
    </button>
  </div>;
}
