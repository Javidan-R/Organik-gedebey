// Basic tab

import { matchesRegion, productRegions, type ProductRegionSetting } from '@/lib/commerce/regions';
import { useQuery } from '@tanstack/react-query';
import { requestJson } from '@/lib/api/client';
import { Category } from "@/lib/types";
import { Product } from "@/types/products";
import { Package, Layers, Globe, Info, FileText } from "lucide-react";
import { getInputClass, INPUT_BASE, TEXTAREA_BASE } from "../products/productEditorFields";
import FormGroup from "../../shared/FormGroup";

type BasicTabProps = {
  product: Product;
  setProduct: React.Dispatch<React.SetStateAction<Product>>;
  categories: Category[];
  submitted: boolean;
  generateSlug: () => void;
};

function BasicTab({
  product,
  setProduct,
  categories,
  submitted,
  generateSlug,
}: BasicTabProps) {
  // Dinamik bölgələr — DB-dəki about_us_regions kataloqu + atlas fallback
  const { data: regionsResponse } = useQuery({
    queryKey: ['public-regions'],
    queryFn: ({ signal }) => requestJson<{ regions: Array<{ id: string; name: string; description?: string | null }> }>('/api/regions', { signal }),
    staleTime: 60_000,
  });
  const { data: originSettings } = useQuery({
    queryKey: ['product-region-settings'],
    queryFn: ({ signal }) => requestJson<{ productRegions?: ProductRegionSetting[] }>('/api/settings', { signal }),
    staleTime: 30_000,
  });
  const regions = productRegions(originSettings?.productRegions);
  const dbRegions = regionsResponse?.regions ?? [];
  const origin = (product.originRegion ?? '').trim();
  const originLower = origin.toLocaleLowerCase('az');
  // Birləşmiş seçim siyahısı: DB regionları (aktif) + atlas-da olub DB-də olmayanlar
  const selectableRegions = (() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; name: string; db: boolean }> = [];
    for (const r of dbRegions) {
      const key = r.name.trim().toLocaleLowerCase('az');
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push({ id: `db-${r.id}`, name: r.name.trim(), db: true });
    }
    for (const r of regions) {
      if (seen.has(r.name.toLocaleLowerCase('az'))) continue;
      seen.add(r.name.toLocaleLowerCase('az'));
      list.push({ id: r.id, name: r.name, db: false });
    }
    return list;
  })();
  const atlasRegions = regions.filter(region => matchesRegion(origin, region.id, regions));
  const matchedDb = dbRegions.find(r => r.name.trim().toLocaleLowerCase('az') === originLower);
  const nameValid = product.name.trim().length > 0;
  const categoryValid = !!product.categoryId;

  return (
    <div className="grid gap-6 rounded-ui bg-ui-surface p-4 shadow-inner md:grid-cols-[1.3fr,1.7fr]">
      <div className="space-y-4">
        <FormGroup label="Məhsul adı" icon={<Package />} required>
          <input
            type="text"
            className={getInputClass(nameValid || !submitted)}
            placeholder="Məs: Gədəbəy balı"
            value={product.name}
            onChange={(e) =>
              setProduct((s) => ({ ...s, name: e.target.value }))
            }
            onBlur={generateSlug}
          />
          {!nameValid && submitted && (
            <p className="mt-0.5 text-xs text-red-500">
              Məhsul adı mütləq doldurulmalıdır.
            </p>
          )}
        </FormGroup>

        <FormGroup
          label="Kateqoriya"
          icon={<Layers />}
          description="Məs: Bal, Süd məhsulları, Tərəvəz və s."
          required
        >
          <select
            className={`${getInputClass(
              categoryValid || !submitted,
            )} appearance-none`}
            value={product.categoryId}
            onChange={(e) =>
              setProduct((s) => ({ ...s, categoryId: e.target.value }))
            }
          >
            <option value="">Kateqoriya seçin...</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {!categoryValid && submitted && (
            <p className="mt-0.5 text-xs text-red-500">
              Kateqoriya seçmək vacibdir.
            </p>
          )}
        </FormGroup>

        <FormGroup
          label="Mənşə / Region"
          icon={<Globe />}
          description="Rayonun adını yazın və ya xəritədəki bölgələrdən birini seçin."
        >
          <a className="mb-2 inline-block text-sm font-semibold text-emerald-700 underline" href="/admin/settings/hero#product-region-catalog" target="_blank" rel="noopener noreferrer">Məhsul bölgələrini idarə et</a>
          <input
            type="text"
            className={INPUT_BASE}
            list="yaylaq-product-origins"
            maxLength={100}
            placeholder="Məs: Gədəbəy"
            value={product.originRegion ?? ''}
            onChange={(e) =>
              setProduct((s) => ({ ...s, originRegion: e.target.value }))
            }
          />
          <datalist id="yaylaq-product-origins">{selectableRegions.map(region => <option key={region.id} value={region.name} />)}</datalist>
          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Mənşə bölgələri">
            {selectableRegions.map(region => {
              const active = originLower === region.name.toLocaleLowerCase('az');
              return <button key={region.id} type="button" aria-pressed={active}
                title={region.db ? 'DB bölgəsi (/admin/about-us-dən idarə olunur)' : 'Dad xəritəsi bölgəsi'}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${active ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm' : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-400 hover:text-emerald-800'}`}
                onClick={() => setProduct(current => ({ ...current, originRegion: region.name }))}>{region.name}</button>;
            })}
          </div>
          <p className="mt-2 text-xs text-slate-600" role="status">
            {atlasRegions.length
              ? `Dad xəritəsində ${atlasRegions.map(region => region.name).join(', ')} bölməsində görünür.`
              : matchedDb
                ? `“${matchedDb.name}” ümumi bölgə siyahısındadır. Məhsul kataloquna qoşmaq üçün məhsul bölgələrində uyğun rayon adını əlavə edin.`
                : origin
                  ? 'Mənşə tanınmış bölgələrdən heç birinə uyğun gəlmir — sərbəst rayon adı da olar.'
                  : 'Bölgə seçin və ya öz rayon adınızı yazın.'}
          </p>
        </FormGroup>

        <FormGroup
          label="Qısa mənşə mətni"
          icon={<Info />}
          description="Məs: Azərbaycanda istehsal olunub"
        >
          <input
            type="text"
            className={INPUT_BASE}
            placeholder="Məs: Azərbaycanda istehsal olunub"
            value={product.origin ?? ''}
            onChange={(e) =>
              setProduct((s) => ({ ...s, origin: e.target.value }))
            }
          />
        </FormGroup>
      </div>

      <FormGroup
        label="Ətraflı təsvir"
        icon={<FileText />}
        description="Məhsul haqqında insan oxunaqlı, satış yönümlü təsvir yazın."
      >
        <textarea
          className={`${TEXTAREA_BASE} min-h-[260px]`}
          placeholder="Məhsulun dadı, tərkibi, istifadə sahələri, saxlanma qaydaları və s..."
          value={product.description}
          onChange={(e) =>
            setProduct((s) => ({ ...s, description: e.target.value }))
          }
        />
      </FormGroup>
    </div>
  );
}

export default BasicTab;