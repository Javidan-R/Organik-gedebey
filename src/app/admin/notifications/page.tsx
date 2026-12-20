'use client';

import { useState } from 'react';
import { useNotifications } from '@/contexts/NotificationContext';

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
      {!isLoading && !isError && !notifications.length && <p>Yeni bildiriş yoxdur.</p>}
      <ul className="space-y-2">
        {notifications.map((item) => (
          <li key={item.id} className={`rounded-xl border p-4 ${item.isRead ? 'bg-white' : 'bg-emerald-50'}`}>
            <div className="flex flex-wrap justify-between gap-2">
              <h2 className="font-semibold">{item.title}</h2>
              <time className="text-sm text-slate-600" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('az-AZ', { timeZone: 'Asia/Baku' })}</time>
            </div>
            <p className="mt-2">{item.message}</p>
            <div className="mt-2 flex gap-4 text-sm">
              {!item.isRead && <button className="underline" disabled={busy} onClick={() => void act(() => markAsRead(item.id))}>Oxunmuş et</button>}
              <button className="underline" disabled={busy} onClick={() => void act(() => dismiss(item.id))}>Siyahıdan çıxar</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
