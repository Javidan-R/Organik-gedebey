'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, MessageSquare, PackageCheck, RefreshCw, Search, Send, Trash2 } from 'lucide-react';
import { WhatsAppOrders } from '@/components/admin/WhatsAppOrders';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { orderDate } from '@/lib/commerce/order-view';
import { adminFetch } from '@/lib/fetch-admin';
import { getPusherClient } from '@/lib/pusher/client';

type Message = {
  id: string;
  direction: 'INBOUND' | 'OUTBOUND';
  content: string | null;
  mediaUrl?: string | null;
  status: string;
  createdAt: string;
};
type Conversation = { phone: string; messages: Message[]; lastMessage: string; unreadCount: number };
type Inbox = { conversations: Conversation[]; pagination: { hasMore: boolean } };
const statuses: Record<string, string> = { QUEUED: 'Növbədə', SENT: 'Göndərilib', DELIVERED: 'Çatdırılıb', READ: 'Oxunub', FAILED: 'Uğursuz' };

function Conversations({ initialPhone, orderId }: { initialPhone: string; orderId?: string }) {
  const { user } = useAdminAuth();
  const client = useQueryClient();
  const [phone, setPhone] = useState(initialPhone);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [offset, setOffset] = useState(0);
  const prefix = ['whatsapp-chats', user?.id];
  const list = useQuery({
    queryKey: [...prefix, offset],
    queryFn: ({ signal }) => adminFetch<Inbox>(`/api/whatsapp/inbox?limit=100&offset=${offset}`, { signal }),
    refetchInterval: 15_000,
    retry: false,
  });
  const history = useQuery({
    queryKey: [...prefix, 'phone', phone],
    enabled: Boolean(phone),
    queryFn: ({ signal }) => adminFetch<Inbox>(`/api/whatsapp/inbox?${new URLSearchParams({ phone, limit: '100' })}`, { signal }),
    refetchInterval: 15_000,
    retry: false,
  });
  useEffect(() => {
    const pusher = getPusherClient();
    if (!pusher) return;
    const name = 'private-admin-whatsapp';
    const channel = pusher.subscribe(name);
    const refresh = () => void client.invalidateQueries({ queryKey: ['whatsapp-chats'] });
    channel.bind('new-message', refresh);
    channel.bind('conversation-updated', refresh);
    return () => {
      channel.unbind('new-message', refresh);
      channel.unbind('conversation-updated', refresh);
      pusher.unsubscribe(name);
    };
  }, [client]);

  const write = useMutation({
    mutationFn: ({ method, body }: { method: 'POST' | 'PATCH' | 'DELETE'; body: Record<string, string> }) =>
      adminFetch('/api/whatsapp/inbox', { method, body }),
    onSuccess: async (_data, variables) => {
      if (variables.method === 'POST') setDraft('');
      if (variables.method === 'DELETE') setPhone('');
      await client.invalidateQueries({ queryKey: ['whatsapp-chats'] });
    },
    onError: (_error, variables) => {
      if (variables.method === 'POST') void client.invalidateQueries({ queryKey: ['whatsapp-chats'] });
    },
  });
  const conversations = (list.data?.conversations ?? []).filter(conversation => conversation.phone.includes(search.trim()));
  const messages = (history.data?.conversations[0]?.messages ?? []).slice().reverse();
  const failure = write.error || list.error || history.error;

  return (
    <section className="space-y-3">
      {failure && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">{failure.message}</p>}
      <div className="wa-inbox-grid grid gap-4 lg:grid-cols-[minmax(220px,1fr)_2fr]" data-chat-open={Boolean(phone)}>
        <aside className="wa-inbox-list rounded-ui border border-ui-line bg-ui-surface p-3">
          <div className="mb-3 flex gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-ui-sm bg-ui-tint px-3"><Search size={16} /><span className="sr-only">Nömrəyə görə axtar</span>
              <input className="min-w-0 flex-1 py-2 text-sm outline-none" placeholder="Telefon nömrəsi" value={search} onChange={event => setSearch(event.target.value)} />
            </label>
            <button type="button" aria-label="Söhbətləri yenilə" className="p-2" onClick={() => void client.invalidateQueries({ queryKey: ['whatsapp-chats'] })}><RefreshCw size={16} /></button>
          </div>
          {list.isPending && <p role="status" className="p-3 text-sm">Söhbətlər yüklənir…</p>}
          {list.data && conversations.length === 0 && <p className="p-3 text-sm text-slate-600">Bu səhifədə söhbət yoxdur.</p>}
          <ul className="max-h-[64vh] overflow-y-auto">
            {conversations.map(chat => (
              <li key={chat.phone}>
                <button type="button" disabled={write.isPending} aria-pressed={phone === chat.phone}
                  onClick={() => { setPhone(chat.phone); setDraft(''); write.reset(); if (chat.unreadCount > 0) write.mutate({ method: 'PATCH', body: { phone: chat.phone } }); }}
                  className="w-full rounded-xl px-3 py-2.5 text-left hover:bg-slate-50 aria-pressed:bg-emerald-50">
                  <span className="flex justify-between gap-2 text-sm font-semibold"><span>{chat.phone}</span>{chat.unreadCount > 0 && <span className="text-emerald-800">{chat.unreadCount}</span>}</span>
                  <span className="block truncate text-xs text-slate-600">{chat.messages[0]?.content || orderDate(chat.lastMessage, true)}</span>
                </button>
              </li>
            ))}
          </ul>
          {(offset > 0 || list.data?.pagination.hasMore) && <div className="mt-3 flex justify-between text-xs">
            <button type="button" disabled={offset === 0 || list.isFetching} onClick={() => setOffset(value => value - 100)}>Əvvəlki</button>
            <button type="button" disabled={!list.data?.pagination.hasMore || list.isFetching} onClick={() => setOffset(value => value + 100)}>Növbəti</button>
          </div>}
        </aside>
        <div className="wa-inbox-chat min-h-72 rounded-ui border border-ui-line bg-ui-surface">
          {!phone ? <p className="p-6 text-sm text-slate-600">Mesajlara baxmaq üçün söhbət seçin.</p> : <>
            <header className="flex items-center justify-between gap-2 border-b border-slate-100 p-3 sm:p-4">
              <div className="flex min-w-0 items-center gap-2">
                <button type="button" aria-label="Söhbətlərə qayıt" onClick={() => setPhone('')}
                  className="wa-inbox-back -ml-1 grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600 lg:hidden">
                  <ChevronLeft size={17} />
                </button>
                <h2 className="truncate font-bold">{phone}</h2>
              </div>
              {user?.role !== 'SELLER' && <button type="button" disabled={write.isPending} aria-label="Söhbəti sil" className="rounded-lg p-2 text-red-800"
                onClick={() => { if (window.confirm('Söhbət silinsin?')) write.mutate({ method: 'DELETE', body: { phone } }); }}><Trash2 size={17} /></button>}
            </header>
            <div className="max-h-[52vh] min-h-44 space-y-3 overflow-y-auto p-4">
              {history.isPending && <p role="status" className="text-sm">Mesajlar yüklənir…</p>}
              {messages.map(message => <article key={message.id} className={`w-fit max-w-[90%] rounded-xl px-3 py-2 text-sm ${message.direction === 'OUTBOUND' ? 'ml-auto bg-emerald-50' : 'bg-slate-100'}`}>
                <p className="whitespace-pre-wrap break-words">{message.content || 'Media mesajı'}</p>
                {message.mediaUrl?.startsWith('https://') && <a href={message.mediaUrl} target="_blank" rel="noreferrer" className="text-emerald-900 underline">Fayla bax</a>}
                <small className="text-slate-600">{orderDate(message.createdAt, true)}{message.direction === 'OUTBOUND' && ` · ${statuses[message.status] ?? message.status}`}</small>
              </article>)}
            </div>
            <form className="flex items-end gap-2 border-t border-slate-100 p-4" onSubmit={event => { event.preventDefault(); if (draft.trim() && !write.isPending) write.mutate({ method: 'POST', body: { phone, message: draft.trim(), ...(phone === initialPhone && orderId ? { orderId } : {}) } }); }}>
              <label className="flex-1"><span className="sr-only">WhatsApp mesajı</span><textarea rows={2} maxLength={1600} className="w-full rounded-xl border border-ui-line p-2 text-sm" value={draft} onChange={event => setDraft(event.target.value)} placeholder="Mesaj yazın" /></label>
              <button type="submit" disabled={!draft.trim() || write.isPending} className="flex items-center gap-2 rounded-xl bg-emerald-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Send size={16} /> Göndər</button>
            </form>
          </>}
        </div>
      </div>
    </section>
  );
}

export default function WhatsAppInbox() {
  const [view, setView] = useState<'orders' | 'messages'>('orders');
  const [thread, setThread] = useState<{ phone: string; orderId?: string }>({ phone: '' });
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <h1 className="text-2xl font-bold text-emerald-950">WhatsApp</h1>
      <div role="group" aria-label="WhatsApp bölmələri" className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1 text-sm">
        <button type="button" aria-pressed={view === 'orders'} className="flex items-center gap-2 rounded-lg px-3 py-2 aria-pressed:bg-white aria-pressed:font-bold" onClick={() => setView('orders')}><PackageCheck size={17} /> Sifarişlər</button>
        <button type="button" aria-pressed={view === 'messages'} className="flex items-center gap-2 rounded-lg px-3 py-2 aria-pressed:bg-white aria-pressed:font-bold" onClick={() => setView('messages')}><MessageSquare size={17} /> Söhbətlər</button>
      </div>
      {view === 'orders' ? <WhatsAppOrders onOpenConversation={(phone, orderId) => { setThread({ phone, orderId }); setView('messages'); }} /> : <Conversations initialPhone={thread.phone} orderId={thread.orderId} />}
    </div>
  );
}
