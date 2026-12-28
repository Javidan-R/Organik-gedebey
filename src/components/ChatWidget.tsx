'use client';

import { useStoredText } from '@/hooks/useBrowserValue';
import { useHydrated } from '@/hooks/useHydrated';
import { browserUuid } from '@/lib/browser-uuid';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { ArrowUpRight, Check, ChevronDown, Leaf, Loader2, MessageCircle, Phone, RotateCcw, Send, ShoppingBasket, Truck, X } from 'lucide-react';
import { guideAnswer, type GuideAnswer } from '@/lib/chat/guide';
import { storefrontContacts } from '@/lib/storefront-contact';
import { useApp } from '@/lib/store';
import { requestJson } from '@/lib/api/client';
import './chat-widget.css';

type Message = { id: string; text: string; from: 'user' | 'guide' | 'agent'; createdAt: string;
  status?: 'sending' | 'sent' | 'failed'; link?: GuideAnswer['link'] };
type ServerMessage = { id: string; text: string; isCustomer: boolean; createdAt: string };
const HISTORY = 'yaylaq-chat-history-v2';
const SESSION = 'yaylaq-chat-session-id';
const SHORTCUTS = [{ text: 'Çatdırılma necədir?', icon: Truck }, { text: 'Səbət hazırlayaq', icon: ShoppingBasket }, { text: 'Sifarişimi izləyim', icon: MessageCircle }];

function readHistory(raw: string): Message[] {
  try {
    const rows: unknown = JSON.parse(raw || '[]');
    return Array.isArray(rows) ? rows.filter((m): m is Message => m && typeof m.id === 'string' && typeof m.text === 'string' &&
      m.text.length <= 4000 && ['user', 'guide', 'agent'].includes(m.from) && Number.isFinite(Date.parse(m.createdAt))).slice(-50) : [];
  } catch { return []; }
}
export function SupportPanel({ inline = false }: { inline?: boolean }) {
  const [open, setOpen] = useState(inline);
  const config = useApp(state => state.storefrontConfig);
  const whatsapp = storefrontContacts(config).links[0].href;
  const storedHistory = useStoredText(HISTORY);
  const history = useMemo(() => readHistory(storedHistory), [storedHistory]);
  const [draftMessages, setDraftMessages] = useState<Message[]>();
  const messages = draftMessages ?? history;
  const setMessages = useCallback((next: React.SetStateAction<Message[]>) => {
    setDraftMessages(current => typeof next === 'function' ? next(current ?? history) : next);
  }, [history]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const loaded = useHydrated();
  const [deliveryError, setDeliveryError] = useState(false);
  const session = useRef('');
  const pendingDeliveries = useRef(0);
  const deliveryQueue = useRef<Promise<void>>(Promise.resolve());
  const controller = useRef<AbortController | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const epoch = useRef(0);
  const previouslyOpen = useRef(false);
  const [sessionRevision, setSessionRevision] = useState(0);
  const cancelSessionRequests = useCallback(() => {
    epoch.current++;
    controller.current?.abort();
    controller.current = null;
  }, []);

  useEffect(() => {
    let stored: string | null = null;
    try { stored = localStorage.getItem(SESSION); } catch {}
    session.current = stored && /^[0-9a-f-]{36}$/i.test(stored) ? stored : browserUuid();
    try { localStorage.setItem(SESSION, session.current); } catch {}
    return cancelSessionRequests;
  }, [cancelSessionRequests]);
  useEffect(() => { if (loaded && draftMessages) try { localStorage.setItem(HISTORY, JSON.stringify(draftMessages.slice(-50))); } catch {} }, [draftMessages, loaded]);
  useEffect(() => { if (open && list.current) list.current.scrollTop = list.current.scrollHeight; }, [messages, open]);
  useEffect(() => {
    if (previouslyOpen.current && !open) launcher.current?.focus();
    previouslyOpen.current = open;
    if (!open || inline) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', key);
    const focus = setTimeout(() => {
      if (window.matchMedia('(min-width: 768px)').matches) input.current?.focus();
      else panel.current?.focus();
    }, 50);
    return () => { clearTimeout(focus); window.removeEventListener('keydown', key); };
  }, [open, inline]);
  useEffect(() => {
    if (!open || inline) return;
    const viewport = window.visualViewport;
    const update = () => {
      const height = viewport?.height ?? window.innerHeight;
      document.documentElement.style.setProperty('--yaylaq-chat-viewport', `${height}px`);
      document.documentElement.style.setProperty('--yaylaq-chat-keyboard', `${Math.max(0, window.innerHeight - height - (viewport?.offsetTop ?? 0))}px`);
    };
    update(); viewport?.addEventListener('resize', update); viewport?.addEventListener('scroll', update); window.addEventListener('resize', update);
    return () => { viewport?.removeEventListener('resize', update); viewport?.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, [open, inline]);
  const mergeServerMessages = useEffectEvent((messages: ServerMessage[]) => {
    setMessages(previous => {
      const all = new Map(previous.map(message => [message.id, message]));
      for (const message of messages) all.set(message.id, { ...message, from: message.isCustomer ? 'user' : 'agent', status: 'sent' });
      return [...all.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)).slice(-50);
    });
  });

  useEffect(() => {
    if (!open || !loaded) return;
    const abort = new AbortController();
    const current = epoch.current;
    const poll = async () => {
      try {
        const data = await requestJson<{ messages: ServerMessage[] }>(`/api/chat?sessionId=${encodeURIComponent(session.current)}`, { signal: abort.signal, cache: 'no-store' });
        if (epoch.current !== current || abort.signal.aborted) return;
        mergeServerMessages(data.messages);
      } catch { /* A local guide and WhatsApp remain available if the inbox is offline. */ }
    };
    void poll(); const timer = setInterval(poll, 15000);
    return () => { abort.abort(); clearInterval(timer); };
  }, [open, loaded, sessionRevision]);

  const deliverOne = useCallback(async (message: Message) => {
    const current = epoch.current;
    const abort = new AbortController(); controller.current = abort;
    setMessages(previous => previous.map(m => m.id === message.id ? { ...m, status: 'sending' } : m));
    const timeout = setTimeout(() => abort.abort(), 12000);
    try {
      await requestJson('/api/chat', { method: 'POST', signal: abort.signal, body: { id: message.id, text: message.text, sessionId: session.current } });
      if (epoch.current === current) setMessages(previous => previous.map(m => m.id === message.id ? { ...m, status: 'sent' } : m));
    } catch {
      if (epoch.current === current) { setDeliveryError(true); setMessages(previous => previous.map(m => m.id === message.id ? { ...m, status: 'failed' } : m)); }
    } finally {
      clearTimeout(timeout);
      if (controller.current === abort) controller.current = null;
    }
  }, [setMessages]);
  const deliver = useCallback((message: Message) => {
    pendingDeliveries.current += 1;
    setBusy(true);
    deliveryQueue.current = deliveryQueue.current
      .then(() => deliverOne(message))
      .catch(() => {})
      .finally(() => {
        pendingDeliveries.current -= 1;
        if (pendingDeliveries.current === 0) setBusy(false);
      });
  }, [deliverOne]);
  const send = (value = text) => {
    const trimmed = value.trim();
    if (!loaded || !trimmed || trimmed.length > 2000) return;
    const answer = guideAnswer(trimmed);
    const message: Message = { id: browserUuid(), text: trimmed, from: 'user', createdAt: new Date().toISOString(), status: 'sending' };
    setMessages(previous => [...previous, message, { id: browserUuid(), text: answer.text, link: answer.link, from: 'guide' as const, createdAt: new Date().toISOString() }].slice(-50));
    setText(''); void deliver(message);
  };
  const clear = () => {
    cancelSessionRequests();
    pendingDeliveries.current = 0;
    deliveryQueue.current = Promise.resolve();
    setBusy(false);
    setDeliveryError(false);
    setMessages([]);
    session.current = browserUuid();
    try { localStorage.setItem(SESSION, session.current); localStorage.removeItem(HISTORY); } catch {}
    setSessionRevision(revision => revision + 1);
  };

  if (!open) return <button type="button" ref={launcher} className="yaylaq-chat-launcher" onClick={() => setOpen(true)} aria-label="Yaylaq köməkçisini aç" aria-expanded={false} aria-controls="yaylaq-chat-panel"><span className="yaylaq-chat-launcher-copy"><strong>Bir sualınız var?</strong><small>Birlikdə seçək.</small></span><span className="yaylaq-chat-launcher-icon"><MessageCircle size={24} /><i /></span></button>;
  return <aside id="yaylaq-chat-panel" ref={panel} tabIndex={-1} className={`yaylaq-chat-panel${inline ? " yaylaq-chat-panel-inline" : ""}`} role={inline ? "region" : "dialog"} aria-labelledby="yaylaq-chat-title" aria-describedby="yaylaq-chat-description">
    <header className="yaylaq-chat-heading"><span className="yaylaq-chat-avatar"><Leaf size={23} /></span><div><h2 id="yaylaq-chat-title">Yaylaq köməkçisi</h2><p id="yaylaq-chat-description">Avtomatik bələdçi · komandaya mesaj</p></div>{!inline && <><button type="button" onClick={() => setOpen(false)} aria-label="Söhbəti kiçilt"><ChevronDown size={20} /></button><button type="button" onClick={() => setOpen(false)} aria-label="Söhbəti bağla"><X size={19} /></button></>}</header>
    <div className="yaylaq-chat-messages" ref={list} role="log" aria-live="polite" aria-relevant="additions" aria-label="Söhbət mesajları">
      <div className="yaylaq-chat-welcome"><span>🌿</span><small>YAYLAQ-A XOŞ GƏLDİNİZ</small><h3>Süfrənizə nə yaraşar?</h3><p>Məhsul seçək, səbət quraq, sualınıza yol tapaq. Avtomatik cavab üçün aşağıdan bir mövzu seçin.</p></div>
      {messages.map(message => <div key={message.id} className={`yaylaq-chat-message is-${message.from}`}><small>{message.from === 'guide' ? 'Avtomatik bələdçi' : message.from === 'agent' ? 'Yaylaq komandası' : 'Siz'}</small><p>{message.text}</p>{message.link?.href.startsWith('/') && !message.link.href.startsWith('//') && <Link href={message.link.href}>{message.link.label}<ArrowUpRight size={14} /></Link>}<span className="yaylaq-chat-message-meta">{new Date(message.createdAt).toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit' })}{message.status === 'sending' && <Loader2 size={11} className="animate-spin" />}{message.status === 'sent' && <Check size={12} />}{message.status === 'failed' && <button type="button" disabled={busy} onClick={() => void deliver(message)}><RotateCcw size={11} /> Yenidən göndər</button>}</span></div>)}
    </div>
    <div className="yaylaq-chat-shortcuts">{SHORTCUTS.map(({ text: shortcut, icon: Icon }) => <button key={shortcut} type="button" disabled={busy} onClick={() => send(shortcut)}><Icon size={13} />{shortcut}</button>)}</div>
    {deliveryError && <p className="yaylaq-chat-error" role="status">Avtomatik cavab hazırdır, amma mesajınız komandaya çatmadı. Yenidən göndərin və ya WhatsApp ilə yazın.</p>}
    <form className="yaylaq-chat-compose" onSubmit={event => { event.preventDefault(); send(); }}><label className="sr-only" htmlFor="yaylaq-chat-text">Mesajınız</label><textarea id="yaylaq-chat-text" ref={input} value={text} maxLength={2000} rows={1} placeholder="Bir sualınız, bir istəyiniz…" onChange={event => setText(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); } }} /><button type="submit" disabled={!loaded || !text.trim()} aria-label="Mesajı göndər">{busy ? <Loader2 size={19} className="animate-spin" /> : <Send size={19} />}</button></form>
    <footer className="yaylaq-chat-footer"><a href={whatsapp} target="_blank" rel="noopener noreferrer"><Phone size={13} /> Əməkdaşımıza yazın <ArrowUpRight size={13} /></a><button type="button" onClick={clear} aria-label="Bu cihazdakı söhbəti təmizlə">Tarixçəni təmizlə</button></footer>
  </aside>;
}
export default function ChatWidget() {
  const mounted = useHydrated();
  return mounted ? createPortal(<SupportPanel />, document.body) : null;
}
