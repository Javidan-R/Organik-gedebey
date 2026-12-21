import { useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import type { StorefrontConfig } from '@/lib/types';

type ProductPickerItem = { id: string; name: string };
const maxSelectedProducts = 50;

export function HeroProductSelection({ config, updateConfig, products }: {
  config: StorefrontConfig;
  updateConfig: (updates: Partial<StorefrontConfig>) => void;
  products: ProductPickerItem[];
}) {
  const [destination, setDestination] = useState<'market' | 'table'>('market');
  const [search, setSearch] = useState('');
  const market = destination === 'market';
  const ids = market ? config.heroMarketProductIds ?? config.heroTableProductIds ?? [] : config.heroTableProductIds ?? [];
  const byId = new Map(products.map(product => [product.id, product]));
  const query = search.trim().toLocaleLowerCase('az');
  const results = products.filter(product => product.name.toLocaleLowerCase('az').includes(query) || product.id.includes(query));
  const full = ids.length >= maxSelectedProducts;

  function toggle(productId: string) {
    const alreadySelected = ids.includes(productId);
    if (!alreadySelected && full) return;
    const nextIds = alreadySelected ? ids.filter(id => id !== productId) : [...ids, productId];
    updateConfig(market ? { heroMarketProductIds: nextIds } : { heroTableProductIds: nextIds });
  }

  function reorder(index: number, step: number) {
    const next = index + step;
    if (next < 0 || next >= ids.length) return;
    const reordered = [...ids];
    [reordered[index], reordered[next]] = [reordered[next], reordered[index]];
    updateConfig({ heroMarketProductIds: reordered });
  }

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Məhsulların göstərildiyi bölmə">
        {(['market', 'table'] as const).map(value => (
          <button type="button" key={value} onClick={() => setDestination(value)} aria-pressed={destination === value}
            className="min-h-11 rounded-lg border px-4 text-sm font-semibold aria-pressed:border-emerald-700 aria-pressed:bg-emerald-50">
            {value === 'market' ? 'Mağaza seçimi' : 'Süfrə planlayıcısı'}
          </button>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="hero-admin-selected" className="min-w-0 space-y-3">
          <h3 id="hero-admin-selected" className="font-semibold">Seçilən məhsullar · {ids.length}/{maxSelectedProducts}</h3>
          {market && config.heroMarketProductIds === undefined && config.heroTableProductIds?.length ? (
            <p className="text-sm text-slate-600">Hazırda süfrə planlayıcısının siyahısı istifadə olunur. Burada etdiyiniz dəyişikliklər mağaza seçimi üçün ayrıca saxlanır.</p>
          ) : <p className="text-sm text-slate-600">{market ? 'Siyahı boşdursa, vitrin stokdakı önə çıxarılan məhsulları seçir.' : 'Seçim bu bölmənin məhsul siyahısını müəyyən edir.'}</p>}
          {market && (
            <button type="button" className="min-h-11 rounded-lg border px-3 text-sm font-semibold"
              onClick={() => updateConfig({ heroMarketProductIds: [] })}>Avtomatik seçimə keç</button>
          )}
          <ol className="max-h-[28rem] space-y-2 overflow-y-auto">
            {ids.map((id, index) => {
              const name = byId.get(id)?.name || 'Kataloqda görünməyən məhsul';
              return (
                <li key={id} className="flex items-center gap-2 rounded-lg border bg-ui-tint p-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium" title={name}>{name}</span>
                  {market && (
                    <>
                      <button type="button" className="size-9 rounded border disabled:opacity-30" disabled={index === 0}
                        aria-label={`${name} yuxarı`} onClick={() => reorder(index, -1)}>↑</button>
                      <button type="button" className="size-9 rounded border disabled:opacity-30" disabled={index === ids.length - 1}
                        aria-label={`${name} aşağı`} onClick={() => reorder(index, 1)}>↓</button>
                    </>
                  )}
                  <button type="button" className="grid size-9 place-items-center rounded border text-red-700"
                    aria-label={`${name} sil`} onClick={() => toggle(id)}><Trash2 size={15} aria-hidden="true" /></button>
                </li>
              );
            })}
          </ol>
        </section>
        <section aria-labelledby="hero-admin-products" className="min-w-0 space-y-3">
          <h3 id="hero-admin-products" className="font-semibold">Kataloqdan seç</h3>
          <label className="grid gap-1 text-sm font-medium">
            Məhsulun adı və ya kodu
            <input type="search" value={search} onChange={event => setSearch(event.target.value)} className="min-h-11 rounded-lg border px-3" />
          </label>
          {results.length > 50 && <p className="text-sm text-slate-600">İlk 50 nəticə göstərilir. Siyahını daraltmaq üçün axtarış sözünü dəqiqləşdirin.</p>}
          {results.length === 0 && <p className="text-sm text-slate-600">Uyğun məhsul tapılmadı.</p>}
          <ul className="max-h-[28rem] space-y-2 overflow-y-auto">
            {results.slice(0, 50).map(product => {
              const selected = ids.includes(product.id);
              return (
                <li key={product.id}>
                  <button type="button" aria-pressed={selected} disabled={full && !selected}
                    onClick={() => toggle(product.id)}
                    className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border px-3 text-left text-sm aria-pressed:border-emerald-600 aria-pressed:bg-emerald-50 disabled:opacity-50">
                    {product.name}
                    {selected ? <CheckCircle2 size={17} className="shrink-0 text-emerald-700" aria-hidden="true" /> : <Plus size={17} className="shrink-0" aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
