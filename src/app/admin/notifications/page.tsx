'use client';

import { useState } from 'react';
import {
  Bell, BellRing, Package, PackageCheck, Truck, XCircle, RefreshCcw,
  Sparkles, AlertTriangle, MessageCircle, UserPlus, CreditCard, Tag, Warehouse, TrendingUp,
} from 'lucide-react';
import { useNotifications } from '@/contexts/NotificationContext';
import type { NotificationType } from '@/types/notification';

const TYPE_META: Record<NotificationType, { icon: typeof Bell; classes: string }> = {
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


export default function NotificationsPage() {
  const { notifications, unreadCount, isLoading, isError, markAllAsRead, markAsRead, dismiss, refetch } = useNotifications(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Bildirişlər <span className="text-base text-slate-500">({unreadCount} oxunmamış)</span></h1>
        <button className="rounded-xl border px-4 py-2 disabled:opacity-50" disabled={!unreadCount || busy} onClick={() => void act(markAllAsRead)}>Hamısını oxunmuş et</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {isLoading && <p role="status">Bildirişlər yüklənir…</p>}
      {isError && <p role="alert">Bildirişlər yüklənmədi. <button className="underline" onClick={refetch}>Yenidən yoxla</button></p>}
      {!isLoading && !isError && !notifications.length && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-10 text-center">
          <BellRing className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-semibold text-slate-700">Yeni bildiriş yoxdur</p>
          <p className="mt-1 text-sm text-slate-500">Sifariş və sistem hadisələri burada görünəcək.</p>
        </div>
      )}
      <ul className="space-y-2">
        {notifications.map((item) => {
          const meta = TYPE_META[item.type as NotificationType] ?? TYPE_META.SYSTEM;
          const Icon = meta.icon;
          return (
          <li key={item.id} className={`flex gap-3 rounded-xl border p-4 ${item.isRead ? 'bg-white' : 'bg-emerald-50 border-emerald-200'}`}>
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${meta.classes}`}>
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold flex items-center gap-2">{item.title}{!item.isRead && <span className="h-2 w-2 rounded-full bg-emerald-600" aria-label="Oxunmamış" />}</h2>
              <time className="text-sm text-slate-600" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('az-AZ', { timeZone: 'Asia/Baku' })}</time>
            </div>
            <p className="mt-2">{item.message}</p>
            <div className="mt-2 flex gap-4 text-sm">
              {!item.isRead && <button className="font-medium text-emerald-700 underline" disabled={busy} onClick={() => void act(() => markAsRead(item.id))}>Oxunmuş et</button>}
              <button className="text-slate-500 underline" disabled={busy} onClick={() => void act(() => dismiss(item.id))}>Siyahıdan çıxar</button>
            </div>
            </div>
          </li>
          );
        })}
      </ul>
    </section>
  );
}
