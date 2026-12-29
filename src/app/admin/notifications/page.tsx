'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bell, BellRing, Package, PackageCheck, Truck, XCircle, RefreshCcw,
  Sparkles, AlertTriangle, MessageCircle, UserPlus, CreditCard, Tag, Warehouse, TrendingUp,
  ArrowRight, CheckCheck, Inbox, type LucideIcon,
} from 'lucide-react';
import { useNotifications } from '@/contexts/NotificationContext';
import type { Notification, NotificationType } from '@/types/notification';

const TYPE_META: Record<NotificationType, { icon: LucideIcon; classes: string }> = {
  ORDER_CREATED: { icon: Package, classes: 'bg-emerald-100 text-emerald-700' },
  ORDER_PAID: { icon: CreditCard, classes: 'bg-teal-100 text-teal-700' },
  ORDER_CONFIRMED: { icon: PackageCheck, classes: 'bg-sky-100 text-sky-700' },
  ORDER_SHIPPED: { icon: Truck, classes: 'bg-indigo-100 text-indigo-700' },
  ORDER_DELIVERED: { icon: PackageCheck, classes: 'bg-emerald-100 text-emerald-700' },
  ORDER_CANCELLED: { icon: XCircle, classes: 'bg-rose-100 text-rose-700' },
  ORDER_STATUS_CHANGED: { icon: RefreshCcw, classes: 'bg-slate-100 text-slate-700' },
  NEW_PRODUCT: { icon: Sparkles, classes: 'bg-amber-100 text-amber-700' },
  PRODUCT_UPDATED: { icon: Sparkles, classes: 'bg-amber-100 text-amber-700' },
  LOW_STOCK: { icon: AlertTriangle, classes: 'bg-orange-100 text-orange-700' },
  OUT_OF_STOCK: { icon: AlertTriangle, classes: 'bg-rose-100 text-rose-700' },
  STOCK_RESTOCKED: { icon: PackageCheck, classes: 'bg-emerald-100 text-emerald-700' },
  NEW_MESSAGE: { icon: MessageCircle, classes: 'bg-violet-100 text-violet-700' },
  SYSTEM: { icon: Bell, classes: 'bg-slate-100 text-slate-600' },
  PROMOTION: { icon: Tag, classes: 'bg-pink-100 text-pink-700' },
  CUSTOMER_REGISTERED: { icon: UserPlus, classes: 'bg-cyan-100 text-cyan-700' },
  DELIVERY_STARTED: { icon: Truck, classes: 'bg-indigo-100 text-indigo-700' },
  DELIVERY_COMPLETED: { icon: PackageCheck, classes: 'bg-emerald-100 text-emerald-700' },
  PAYMENT_RECEIVED: { icon: CreditCard, classes: 'bg-teal-100 text-teal-700' },
  COUPON_USED: { icon: Tag, classes: 'bg-pink-100 text-pink-700' },
  WAREHOUSE_ALERT: { icon: Warehouse, classes: 'bg-orange-100 text-orange-700' },
  PRICE_CHANGE: { icon: TrendingUp, classes: 'bg-amber-100 text-amber-700' },
};

type Filter = 'all' | 'unread';

function notificationLink(item: Notification): string | null {
  const { refType, refId } = item;
  if (refType === 'ORDER' && refId) return `/admin/orders/${refId}`;
  if (refType === 'PRODUCT' && refId) return `/admin/products/${refId}`;
  if (refType === 'MESSAGE') return '/admin/whatsapp/inbox';
  if (refType === 'USER' && refId) return `/admin/users/${refId}`;
  return null;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'İndi';
  if (minutes < 60) return `${minutes} dəq əvvəl`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} saat əvvəl`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Dünən';
  if (days < 7) return `${days} gün əvvəl`;
  return new Date(dateStr).toLocaleDateString('az-AZ', { timeZone: 'Asia/Baku', day: 'numeric', month: 'short' });
}

function SkeletonList() {
  return (
    <ul className="space-y-2" aria-hidden="true">
      {[0, 1, 2, 3].map(i => (
        <li key={i} className="admin-skeleton flex gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="admin-skeleton-line h-10 w-10 rounded-xl" />
          <div className="flex-1 space-y-2">
            <div className="admin-skeleton-line h-3 w-2/5 rounded" />
            <div className="admin-skeleton-line h-2.5 w-4/5 rounded" />
            <div className="admin-skeleton-line h-2 w-1/4 rounded" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function NotificationsPage() {
  const { notifications, unreadCount, isLoading, isError, markAllAsRead, markAsRead, dismiss, refetch } = useNotifications(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const visible = useMemo(
    () => (filter === 'unread' ? notifications.filter(item => !item.isRead) : notifications),
    [notifications, filter]
  );

  async function act(operation: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch {
      setError('Dəyişiklik saxlanmadı. Yenidən cəhd edin.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5">
      {/* Başlıq */}
      <header className="admin-movement-hero flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-950 p-4 text-white sm:p-6">
        <div>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-200">
            <BellRing className="h-4 w-4" /> Bildiriş mərkəzi
          </p>
          <h1 className="mt-1 text-xl font-black sm:text-2xl">Bildirişlər</h1>
          <p className="mt-1 text-xs text-emerald-200/80 sm:text-sm">
            {unreadCount > 0 ? `${unreadCount} oxunmamış bildiriş var` : 'Bütün bildirişlər oxunub'}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20 disabled:opacity-50"
          disabled={!unreadCount || busy}
          onClick={() => void act(markAllAsRead)}
        >
          <CheckCheck className="h-4 w-4" /> Hamısını oxunmuş et
        </button>
      </header>

      {/* Filtr tabları */}
      <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1 text-sm w-fit" role="tablist" aria-label="Bildiriş filtri">
        {([['all', `Hamısı (${notifications.length})`], ['unread', `Oxunmamış (${unreadCount})`]] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            onClick={() => setFilter(key)}
            className={`rounded-lg px-4 py-1.5 font-semibold transition ${filter === key ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {isLoading && <SkeletonList />}
      {isError && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Bildirişlər yüklənmədi.{' '}
          <button type="button" className="font-bold underline" onClick={() => void refetch()}>Yenidən yoxla</button>
        </p>
      )}
      {!isLoading && !isError && !visible.length && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-12 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
            {filter === 'unread' ? <CheckCheck className="h-7 w-7" /> : <Inbox className="h-7 w-7" />}
          </span>
          <p className="mt-3 font-bold text-slate-800">
            {filter === 'unread' ? 'Oxunmamış bildiriş yoxdur' : 'Yeni bildiriş yoxdur'}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {filter === 'unread' ? 'Bütün bildirişlər baxılıb.' : 'Sifariş və sistem hadisələri burada görünəcək.'}
          </p>
        </div>
      )}

      <ul className="space-y-2">
        {visible.map((item) => {
          const meta = TYPE_META[item.type as NotificationType] ?? TYPE_META.SYSTEM;
          const Icon = meta.icon;
          const link = notificationLink(item);
          const card = (
            <>
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${meta.classes}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className={`font-semibold flex items-center gap-2 ${item.isRead ? 'text-slate-600' : 'text-slate-900'}`}>
                    {item.title}
                    {!item.isRead && <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-600" aria-label="Oxunmamış" />}
                  </h2>
                  <time className="text-xs text-slate-500" dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString('az-AZ', { timeZone: 'Asia/Baku' })}>
                    {timeAgo(item.createdAt)}
                  </time>
                </div>
                <p className={`mt-1 text-sm leading-snug ${item.isRead ? 'text-slate-500' : 'text-slate-700'}`}>{item.message}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                  {!item.isRead && (
                    <button
                      type="button"
                      className="font-semibold text-emerald-700 underline-offset-2 hover:underline disabled:opacity-50"
                      disabled={busy}
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); void act(() => markAsRead(item.id)); }}
                    >
                      Oxunmuş et
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-slate-400 underline-offset-2 hover:text-slate-600 hover:underline disabled:opacity-50"
                    disabled={busy}
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); void act(() => dismiss(item.id)); }}
                  >
                    Siyahıdan çıxar
                  </button>
                  {link && (
                    <span className="ml-auto inline-flex items-center gap-1 font-semibold text-emerald-700">
                      Ətraflı <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              </div>
            </>
          );
          const className = `group flex gap-3 rounded-xl border p-4 transition ${
            item.isRead
              ? 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
              : 'border-emerald-200 bg-emerald-50/60 hover:border-emerald-300 hover:shadow-sm'
          }`;
          return (
            <li key={item.id}>
              {link ? (
                <Link href={link} className={className} onClick={() => { if (!item.isRead) void markAsRead(item.id).catch(() => {}); }}>
                  {card}
                </Link>
              ) : (
                <article className={className}>{card}</article>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
