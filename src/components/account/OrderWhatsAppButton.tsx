'use client';

import { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { requestJson } from '@/lib/api/client';

export function OrderWhatsAppButton({ orderId }: { orderId: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function open() {
    setPending(true);
    setError('');
    try {
      const { url } = await requestJson<{ url: string }>(`/api/account/orders/${encodeURIComponent(orderId)}/whatsapp`, { method: 'POST' });
      window.location.assign(url);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'WhatsApp keçidi açıla bilmədi.');
      setPending(false);
    }
  }
  return (
    <div>
      <button type="button" onClick={() => void open()} disabled={pending} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 px-4 py-2 font-semibold text-emerald-900 disabled:opacity-50">
        <MessageSquare size={16} />{pending ? 'WhatsApp açılır…' : 'WhatsApp-da yaz'}
      </button>
      {error && <p role="alert" className="mt-1 text-sm text-red-800">{error}</p>}
    </div>
  );
}
