'use client';
import { useState } from 'react';
import { Download, FileJson, ShieldCheck } from 'lucide-react';
import { requestJson } from '@/lib/api/client';
export function AccountDataExport() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function download() {
    if (pending) return;
    setPending(true); setError('');
    try {
      const data = await requestJson('/api/account/export', { cache: 'no-store' });
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = 'yaylaq-profilim.json'; document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Fayl hazırlanmadı.'); }
    finally { setPending(false); }
  }
  return <section className="account-export-panel"><span><FileJson size={26}/></span><div><h2>Məlumatlarınız sizdə qalsın</h2><p>Profilinizi və çatdırılma ünvanlarınızı JSON faylı kimi endirin.</p><small><ShieldCheck size={12}/>Şifrə və giriş açarları fayla daxil edilmir.</small>{error && <p role="alert" className="account-alert error">{error}</p>}</div><button type="button" disabled={pending} onClick={() => void download()}><Download size={16}/>{pending ? 'Hazırlanır…' : 'Profilimi endir'}</button></section>;
}
