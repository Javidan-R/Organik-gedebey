'use client';
import type { Product, ID, Variant } from '@/types/products';
import { Check, Copy, Layers, Plus, Star, Trash2 } from 'lucide-react';
import { variantFinalPrice } from '@/lib/calc';
import { INPUT_BASE } from '../products/productEditorFields';
import FormGroup from '../../shared/FormGroup';
import { DecimalInput } from '../molecules/DecimalInput';

type Props = { product: Product; updateVariant: (index: number, key: keyof Variant, value: string) => void;
  addVariant: () => void; removeVariant: (id: ID) => void; setDefaultVariant: (id: ID) => void;
  duplicateVariant: (id: ID) => void; protectedIds?: ID[]; canRemoveVariants: boolean; disabled?: boolean };
const units = ['ədəd', 'kq', 'qram', 'litr', 'ml', 'qutu', 'paket', 'balon', 'meşov'];

export default function StockTab({ product, updateVariant, addVariant, removeVariant, setDefaultVariant, duplicateVariant, protectedIds, canRemoveVariants, disabled }: Props) {
  const variants = product.variants ?? [];
  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5">
      <div className="min-w-0"><h3 className="flex items-center gap-2 font-bold text-emerald-950"><Layers size={19} className="shrink-0" /> Satış variantları</h3><p className="mt-2 max-w-xl text-xs leading-6 text-emerald-800">Hər variant ayrıca satılan paketdir. Qiymət və stok həmin paketə aiddir. Əsas variantı özünüz seçin; sıralama onu dəyişmir.</p><span className="mt-2 inline-block text-xs font-semibold text-emerald-800">{variants.length}/20 variant · {variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)} satış paketi</span></div>
      <button type="button" disabled={disabled || variants.length >= 20} onClick={addVariant} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-800 px-4 text-xs font-bold text-white disabled:opacity-40"><Plus size={15} /> Variant əlavə et</button>
    </div>
    {variants.map((variant, index) => {
      const isProtected = protectedIds?.includes(variant.id);
      const sale = variantFinalPrice(product, variant);
      const cost = Number(variant.costPrice ?? 0) + Number(variant.arrivalCost ?? 0);
      return <fieldset disabled={disabled} key={variant.id} className={`min-w-0 space-y-4 rounded-2xl border p-4 sm:p-5 ${variant.isDefault ? 'border-emerald-400 bg-emerald-50/30' : 'border-slate-200 bg-white'}`}>
        <legend className="px-2 text-xs font-bold text-slate-700">{index + 1}. {variant.name || 'Adsız variant'}</legend>
        <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" aria-pressed={Boolean(variant.isDefault)} onClick={() => setDefaultVariant(variant.id)} className={`flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-semibold ${variant.isDefault ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}><Star size={14} fill={variant.isDefault ? 'currentColor' : 'none'} />{variant.isDefault ? 'Əsas variant' : 'Əsas variant et'}{variant.isDefault && <Check size={13} />}</button><div className="flex items-center gap-2"><button type="button" disabled={variants.length >= 20} onClick={() => duplicateVariant(variant.id)} className="flex min-h-11 items-center gap-1 rounded-lg bg-slate-100 px-3 text-xs text-slate-600 disabled:opacity-40"><Copy size={13} /> Kopyala</button>{isProtected ? (
            <button type="button" disabled={variant.stock === 0}
              onClick={() => updateVariant(index, 'stock', '0')}
              className="min-h-11 rounded-lg bg-amber-50 px-3 text-xs font-medium text-amber-900 disabled:opacity-50">
              {variant.stock === 0 ? 'Stok sıfırdır' : 'Stoku sıfırla'}
            </button>
          ) : (
            <button type="button" disabled={!canRemoveVariants || variants.length <= 1}
              onClick={() => removeVariant(variant.id)}
              className="flex min-h-11 items-center gap-1 rounded-lg bg-red-50 px-3 text-xs text-red-700 disabled:opacity-40">
              <Trash2 size={13} /> Sil
            </button>
          )}</div></div>
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <FormGroup label="Paket / variant adı"><input aria-label={`Variant ${index + 1} adı`} maxLength={100} className={INPUT_BASE} value={variant.name} onChange={e => updateVariant(index, 'name', e.target.value)} placeholder="Məs: Bal — 500 q şüşə qab" /></FormGroup>
          <FormGroup label="SKU (istəyə bağlı)"><input className={INPUT_BASE} value={variant.sku ?? ''} maxLength={100} onChange={e => updateVariant(index, 'sku', e.target.value)} placeholder="Unikal anbar kodu" /></FormGroup>
          {([{ key: 'price', label: 'Paketin satış qiyməti (₼)', step: '0.01' }, { key: 'stock', label: 'Stok (paket sayı)', step: '1' }, { key: 'costPrice', label: 'Paketin maya dəyəri (₼)', step: '0.01' }, { key: 'arrivalCost', label: 'Əlavə alış xərci (₼)', step: '0.01' }, { key: 'minStock', label: 'Minimum stok xəbərdarlığı', step: '1' }] as const).map(field => <FormGroup key={field.key} label={field.label}><DecimalInput aria-label={field.label} integer={field.step === '1'} max={field.step === '1' ? 10000 : 100000} value={variant[field.key] ?? 0} onValueChange={value => updateVariant(index, field.key, value)} /></FormGroup>)}
          <FormGroup label="Vahid"><select className={INPUT_BASE} value={variant.unit ?? 'ədəd'} onChange={e => updateVariant(index, 'unit', e.target.value)}>{units.map(unit => <option key={unit} value={unit}>{unit}</option>)}</select></FormGroup>
          <FormGroup label="Keyfiyyət sinfi"><select className={INPUT_BASE} value={variant.grade ?? 'A'} onChange={e => updateVariant(index, 'grade', e.target.value)}>{['A', 'B', 'C', 'Unsorted'].map(grade => <option key={grade} value={grade}>{grade === 'Unsorted' ? 'Çeşidlənməmiş' : grade}</option>)}</select></FormGroup>
          <FormGroup label="Partiya nömrəsi"><input className={INPUT_BASE} value={variant.batchNumber ?? ''} onChange={e => updateVariant(index, 'batchNumber', e.target.value)} /></FormGroup>
          <FormGroup label="Partiya tarixi"><input type="date" className={INPUT_BASE} value={variant.batchDate?.slice(0, 10) ?? ''} onChange={e => updateVariant(index, 'batchDate', e.target.value)} /></FormGroup>
          <FormGroup label="Son istifadə tarixi"><input type="date" min={variant.batchDate?.slice(0, 10)} className={INPUT_BASE} value={variant.expiryDate?.slice(0, 10) ?? ''} onChange={e => updateVariant(index, 'expiryDate', e.target.value)} /></FormGroup>
        </div>
        <div className="flex flex-wrap gap-4 rounded-ui-sm bg-ui-tint px-4 py-3 text-xs"><span>Vitrin qiyməti: <b className="text-emerald-800">{sale.toFixed(2)} ₼</b></span><span>Paket üzrə fərq: <b className={sale < cost ? 'text-red-700' : 'text-slate-800'}>{(sale - cost).toFixed(2)} ₼</b></span><span className="text-slate-500">{variant.stock > 0 ? `Stok dəyəri: ${(variant.stock * sale).toFixed(2)} ₼` : 'Hazırda satışda deyil'}</span></div>
      </fieldset>;
    })}
    {!canRemoveVariants && <p role="status" className="text-xs text-slate-500">Variantı silmək üçün əlaqəli tarixçə məlumatı yüklənməlidir.</p>}
    <p className="text-xs leading-6 text-slate-500">Sifarişdə və ya anbar tarixçəsində istifadə edilən variant silinmir. Satışı dayandırmaq üçün stokunu 0 edin. Başqa əməliyyat zamanı stok dəyişibsə, köhnə redaktə ilə üzərinə yazılmayacaq.</p>
  </div>;
}
