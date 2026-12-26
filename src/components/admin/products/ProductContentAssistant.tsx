'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, Check, RefreshCw } from 'lucide-react';
import { adminFetch } from '@/lib/fetch-admin';
import type { Product } from '@/types/products';
import type { ProductContentDraft } from '@/lib/commerce/product-content';

type Suggestion = { source: 'ai' | 'template'; draft: ProductContentDraft };
type Props = {
  product: Product;
  setProduct: React.Dispatch<React.SetStateAction<Product>>;
};

function DraftReview({ suggestion, onApprove }: { suggestion: Suggestion; onApprove: (draft: ProductContentDraft) => void }) {
  const [draft, setDraft] = useState(suggestion.draft);
  const [approved, setApproved] = useState(false);
  return (
    <div className="space-y-3">
      <p className="text-xs text-ui-muted">{suggestion.source === 'ai' ? 'AI tərəfindən hazırlanmış yoxlanılmalı təklif' : 'AI açarı qurulmayıb. Yerli mətn şablonu göstərilir.'}</p>
      <div className="grid gap-3 md:grid-cols-2">
        {(['benefits', 'usageTips'] as const).map(field => (
          <fieldset key={field} className="min-w-0 space-y-2 rounded-ui-sm border border-ui-line p-3">
            <legend className="px-1 text-sm font-semibold">{field === 'benefits' ? 'Faydalar' : 'İstifadə məsləhətləri'}</legend>
            {draft[field].map((item, index) => (
              <div key={index} className="flex min-w-0 items-start gap-2">
                <textarea value={item} rows={2} maxLength={220} aria-label={`${field === 'benefits' ? 'Fayda' : 'Məsləhət'} ${index + 1}`}
                  className="min-w-0 flex-1 rounded-ui-sm border border-ui-line bg-ui-surface p-2 text-base sm:text-sm"
                  onChange={event => { const value = event.target.value; setApproved(false); setDraft(current => ({ ...current, [field]: current[field].map((text, i) => i === index ? value : text) })); }} />
                <button type="button" aria-label="Təklifi çıxar" className="min-h-11 shrink-0 rounded-ui-sm px-2 text-xs text-ui-muted"
                  onClick={() => { setApproved(false); setDraft(current => ({ ...current, [field]: current[field].filter((_, i) => i !== index) })); }}>Sil</button>
              </div>
            ))}
          </fieldset>
        ))}
      </div>
      <button type="button" disabled={approved || ![...draft.benefits, ...draft.usageTips].some(item => item.trim())}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-ui-sm bg-ui-brand px-4 text-sm font-semibold text-ui-on-brand disabled:opacity-50 sm:w-auto"
        onClick={() => { onApprove(draft); setApproved(true); }}>
        <Check size={17} /> {approved ? 'Redaktəyə əlavə edildi' : 'Təsdiqlə və məhsula əlavə et'}
      </button>
    </div>
  );
}

export function ProductContentAssistant({ product, setProduct }: Props) {
  const name = product.name.trim();
  const origin = (product.originRegion ?? '').trim();
  const description = (product.description ?? '').trim().slice(0, 1000);
  const ready = name.length >= 2;
  const empty = !product.benefits?.length && !product.usageTips?.length;
  const query = useQuery({
    queryKey: ['admin', 'product-content', name, origin, description],
    queryFn: ({ signal }) => adminFetch<Suggestion>('/api/admin/products/content-suggestions', {
      method: 'POST', body: { name, origin, description }, signal,
    }),
    enabled: ready && !!origin && empty,
    staleTime: 15 * 60_000,
    gcTime: 30 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const approve = (draft: ProductContentDraft) => {
    const merge = (existing: string[] | undefined, values: string[]) =>
      [...new Set([...(existing ?? []), ...values.map(value => value.trim()).filter(Boolean)])].slice(0, 30);
    setProduct(current => ({ ...current, benefits: merge(current.benefits, draft.benefits), usageTips: merge(current.usageTips, draft.usageTips) }));
  };
  return (
    <section className="min-w-0 space-y-4 rounded-ui border border-ui-line bg-ui-tint p-3 sm:p-5" aria-label="Məhsul mətn köməkçisi">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-ui-sm bg-ui-brand text-ui-on-brand"><Sparkles size={20} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-ui-ink">Məhsul mətn köməkçisi</h3>
          <p className="break-words text-xs text-ui-muted">{ready ? [name, origin].filter(Boolean).join(' · ') : 'Əsas məlumatlarda məhsul adını daxil edin.'}</p>
        </div>
        <button type="button" disabled={!ready || query.isFetching} className="flex min-h-11 items-center gap-2 rounded-ui-sm border border-ui-line bg-ui-surface px-3 text-sm disabled:opacity-40"
          onClick={() => void query.refetch()}><RefreshCw size={16} className={query.isFetching ? 'motion-safe:animate-spin' : ''} />{query.data ? 'Yeni təklif' : 'Təklif hazırla'}</button>
      </div>
      {query.isFetching && <p role="status" className="text-sm text-ui-muted">Məhsul üçün təkliflər hazırlanır…</p>}
      {query.isError && <p role="alert" className="text-sm text-red-700">{query.error.message}</p>}
      {query.data && <DraftReview key={query.dataUpdatedAt} suggestion={query.data} onApprove={approve} />}
    </section>
  );
}
