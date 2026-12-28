'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';
import { useApp } from '@/lib/store';
import type { StorefrontConfig } from '@/lib/types';
import { resolveHomeSections } from '@/lib/storefront/home-layout';
import { HomeLayoutSettings } from '../hero/HomeLayoutSettings';
import Link from 'next/link';
import { ArrowLeft, Save } from 'lucide-react';

const key = ['admin', 'home-layout'] as const;

export default function HomeLayoutPage() {
  const client = useQueryClient();
  const updateStorefrontConfig = useApp(state => state.updateStorefrontConfig);
  const query = useQuery({
    queryKey: key, queryFn: ({ signal }) => adminFetch<{ settings: Partial<StorefrontConfig> }>('/api/admin/settings', { signal }),
    staleTime: 0, retry: false, refetchOnWindowFocus: false,
  });
  const [draft, setDraft] = useState<Partial<StorefrontConfig>>({});
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const base = query.data?.settings ?? {};
  const settings = { ...base, ...draft };
  const hasChanges = Object.entries(draft).some(([field, value]) => JSON.stringify(value) !== JSON.stringify(base[field as keyof StorefrontConfig]));
  async function save() {
    if (saving || !query.data || !hasChanges) return;
    setSaving(true); setError(''); setStatus('');
    try {
      await adminFetch('/api/admin/settings', { method: 'POST', body: draft });
      updateStorefrontConfig(draft);
      client.setQueryData(key, { settings });
      setDraft(current => current === draft ? {} : current);
      setStatus('Düzülüş saxlandı və vitrində yayımlandı.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Düzülüş saxlanmadı.'); }
    finally { setSaving(false); }
  }
  return <div className="min-w-0 mx-auto max-w-7xl space-y-4">
    <Link href="/admin/settings" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"><ArrowLeft size={17}/> Ayarlar</Link>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-ui border border-ui-line bg-ui-surface p-3 sm:p-5">
      <div><h1 className="text-xl font-bold sm:text-2xl">Storefront · Ana səhifə</h1><p className="text-sm text-ui-muted">{hasChanges ? 'Saxlanmamış dəyişikliklər var' : 'Yayım ayarları'}</p></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!hasChanges || saving} onClick={() => { setDraft({}); setStatus(''); }} className="min-h-11 rounded-ui-sm border border-ui-line px-3 disabled:opacity-40">Ləğv et</button>
        <Link href="/admin/settings/hero" className="inline-flex min-h-11 items-center rounded-ui-sm border border-ui-line px-3 text-sm">Vitrin məzmunu</Link>
        <button type="button" disabled={!hasChanges || saving || !query.data} onClick={() => void save()} className="inline-flex min-h-11 items-center gap-2 rounded-ui-sm bg-emerald-800 px-4 text-sm font-bold text-white disabled:opacity-40"><Save size={17}/>{saving ? 'Saxlanılır…' : 'Yadda saxla'}</button>
      </div>
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {status && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-900">{status}</p>}
    {query.isError ? <div role="alert" className="rounded-ui bg-ui-surface p-4">{query.error.message} <button onClick={() => void query.refetch()} className="underline">Yenilə</button></div>
      : !query.data ? <p role="status">Düzülüş yüklənir…</p> : <div className="rounded-ui border border-ui-line bg-ui-surface">
        <HomeLayoutSettings value={settings.homeSectionLayout} settings={settings}
          onChange={homeSectionLayout => setDraft(current => ({ ...current, homeSectionLayout: resolveHomeSections(homeSectionLayout) }))}
          onEnableFeature={field => setDraft(current => ({ ...current, [field]: true }))}/>
      </div>}
    {hasChanges && <div className="sticky bottom-20 z-20 flex flex-wrap items-center justify-between gap-2 rounded-ui border border-emerald-200 bg-emerald-50 p-3 shadow-md lg:bottom-4">
      <span className="text-sm text-emerald-900">Dəyişikliklər yayımlanmayıb.</span>
      <button type="button" disabled={saving} onClick={() => void save()} className="min-h-11 rounded-ui-sm bg-emerald-800 px-4 text-white disabled:opacity-50">Yadda saxla</button>
    </div>}
  </div>;
}
