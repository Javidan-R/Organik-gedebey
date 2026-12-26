'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ArrowUpRight, Check, Copy, Eye, EyeOff, ImagePlus, Layers, LoaderCircle, Package, Plus, Save, Search, ShoppingBasket, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import StorefrontImage from '@/components/StorefrontImage';
import { yaylaqPhotography } from '@/data/yaylaq-photography';
import { YaylaqPhotoPicker } from '@/components/admin/media/YaylaqPhotoPicker';
import toast from 'react-hot-toast';
import { useAdminBasketTemplates } from '@/hooks/useBasketTemplates';
import { useProducts } from '@/hooks/useProducts';
import { adminRequest } from '@/lib/fetch-admin';
import { announceCatalogChange } from '@/lib/catalog-events';
import { productOffer } from '@/lib/commerce/product-offer';
import { getFirstImageUrl } from '@/utils/product';
import type { TableTemplate } from '@/lib/validations/tableTemplate';
import './basket-studio.css';

type ComponentItem = TableTemplate['config']['products'][number];
const freshDraft = (): TableTemplate => ({ id: '', name: '', slug: '', description: '', type: 'custom', basePrice: '0', marginPercent: 30,
  isPublic: true, isActive: true, displayOrder: 0, image: yaylaqPhotography.table, tags: [],
  config: { placement: 'home-table', occasion: 'breakfast', products: [] } });
const slugify = (name: string) => name.toLocaleLowerCase('az').replace(/[əğıöşçü]/g, c => ({ ə: 'e', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ç: 'c', ü: 'u' })[c]!).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const message = (error: unknown) => error instanceof Error ? error.message : 'Əməliyyat baş tutmadı';

export default function TableTemplatesManager() {
  const { data: raw = [], isLoading, isError, refetch } = useAdminBasketTemplates();
  const { data: products = [], isPending: productsPending, isError: productsFailed } = useProducts();
  const queryClient = useQueryClient();
  const templates = raw as TableTemplate[];
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [draft, setDraft] = useState<TableTemplate | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productCategory, setProductCategory] = useState('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (draft && !dialog.current?.open) dialog.current?.showModal(); }, [draft]);
  const close = () => {
    if (busy) return;
    if (dirty && !window.confirm('Yadda saxlanılmamış dəyişikliklər var. Redaktoru bağlamaq istəyirsiniz?')) return;
    dialog.current?.close(); setDraft(null); setDirty(false); setError('');
  };
  const open = (template?: TableTemplate, duplicate = false) => {
    const value = template ? { ...freshDraft(), ...template, image: template.image || '', config: { ...template.config, products: template.config?.products || [] } } : freshDraft();
    setDraft(duplicate ? { ...value, id: '', name: `${value.name} — surət`, slug: `${value.slug}-copy-${Date.now().toString(36)}`, isActive: false } : value);
    setDirty(false); setError(''); setProductSearch('');
  };
  const patch = (values: Partial<TableTemplate>) => { setDraft(d => d ? { ...d, ...values } : d); setDirty(true); setError(''); };
  const patchItems = (items: ComponentItem[]) => { if (draft) patch({ config: { ...draft.config, products: items } }); };
  const visible = templates.filter(t => `${t.name} ${t.description}`.toLocaleLowerCase('az').includes(search.toLocaleLowerCase('az')) && (filter === 'all' || (filter === 'live' ? t.isActive && t.isPublic : !t.isActive || !t.isPublic)));
  const productById = useMemo(() => new Map(products.map(product => [product.id, product])), [products]);
  const categories = useMemo(() => [...new Map(products.filter(product => product.categoryId).map(product => [product.categoryId, { id: product.categoryId, name: product.category?.name || 'Digər məhsullar' }])).values()], [products]);
  const candidates = products.filter(p => !p.archived && p.name.toLocaleLowerCase('az').includes(productSearch.toLocaleLowerCase('az')) && (productCategory === 'all' || p.categoryId === productCategory));
  const estimate = (items: ComponentItem[]) => items.reduce((sum, item) => {
    const product = productById.get(item.productId);
    return sum + (product ? Math.round(productOffer(product, item.productVariantId || undefined).price * 100) * Number(item.quantity) : 0);
  }, 0) / 100;
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['basket-templates'] });
    announceCatalogChange();
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft || busy) return;
    setBusy(true); setError('');
    try {
      if (draft.config.placement === 'home-table' && !draft.config.products.length) throw new Error('Süfrəyə ən azı bir məhsul əlavə edin.');
      const body = { name: draft.name, slug: draft.slug || slugify(draft.name), description: draft.description || '', type: draft.type,
        basePrice: draft.basePrice || '0', marginPercent: draft.marginPercent ?? 30, isPublic: draft.isPublic, isActive: draft.isActive,
        displayOrder: Number(draft.displayOrder), image: draft.image || '', config: draft.config, tags: draft.tags || [] };
      const res = await adminRequest(draft.id ? `/api/admin/basket-templates/${draft.id}` : '/api/admin/basket-templates', { method: draft.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Yadda saxlamaq mümkün olmadı');
      await refresh(); dialog.current?.close(); setDraft(null); setDirty(false); toast.success('Süfrə seçimi yadda saxlanıldı');
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  };
  const remove = async (template: TableTemplate) => {
    if (busy || !window.confirm(`“${template.name}” silinsin?`)) return;
    setBusy(true);
    try {
      const res = await adminRequest(`/api/admin/basket-templates/${template.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json()).error || 'Silinmə alınmadı');
      await refresh(); toast.success('Şablon silindi');
    } catch (err) { toast.error(message(err)); } finally { setBusy(false); }
  };
  return <div className="basket-studio">
    <div className="studio-heading"><div><span className="studio-kicker">VİTRİN / SÜFRƏ STUDİYASI</span><h2>Bir süfrə. Düşünülmüş seçimlər.</h2><p>Ana səhifədəki süfrələri məhsul, variant və miqdar səviyyəsində hazırlayın.</p></div><button className="studio-primary" onClick={() => open()}><Plus size={18} /> Yeni süfrə hazırla</button></div>
    <div className="studio-explainer"><span><Layers size={23} /></span><div><strong>Müştəri seçir, səbətə bir dəst düşür.</strong><p>Qiymət canlı məhsul qiymətlərindən hesablanır. Müştəri istəmədiyi məhsulu çıxara, dəstin sayını səbətdə dəyişə bilər.</p></div><Link href="/#table-planner" target="_blank">Vitrinə bax <ArrowUpRight size={17} /></Link></div>
    <div className="studio-metrics"><div><span>Bütün şablonlar</span><strong>{templates.length.toString().padStart(2, '0')}</strong><small>Hazır seçimlər kitabxanası</small></div><div><span>Ana səhifədə</span><strong>{templates.filter(t => t.config?.placement === 'home-table' && t.isActive && t.isPublic).length.toString().padStart(2, '0')}</strong><small>Müştəriyə görünən süfrələr</small></div><div><span>Gizli seçimlər</span><strong>{templates.filter(t => !t.isActive || !t.isPublic).length.toString().padStart(2, '0')}</strong><small>Hazırlanır və ya dayandırılıb</small></div></div>
    <div className="studio-toolbar"><label className="studio-search"><Search size={18} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Ad və ya təsvirə görə axtar…" aria-label="Süfrə axtar" /></label><div className="studio-segments">{[['all', 'Hamısı'], ['live', 'Yayımda'], ['hidden', 'Gizli']].map(([id, label]) => <button key={id} onClick={() => setFilter(id)} aria-pressed={filter === id}>{label}</button>)}</div><span className="studio-result-count">{visible.length} nəticə</span></div>
    {isLoading ? <div className="studio-empty" role="status"><LoaderCircle className="animate-spin" /> Süfrələr yüklənir…</div> : isError ? <div className="studio-empty" role="alert">Süfrələri yükləmək mümkün olmadı.<button onClick={() => void refetch()}>Yenidən cəhd et</button></div> : !visible.length ? <div className="studio-empty"><ShoppingBasket size={36} /><h3>{search || filter !== 'all' ? 'Bu seçimdə süfrə tapılmadı' : 'İlk süfrənizi hazırlayın'}</h3><p>Bir ad, bir neçə doğma məhsul — müştəri üçün hazır bir seçim.</p><button className="studio-primary" onClick={() => open()}><Plus size={17} /> Yeni süfrə</button></div> : <div className="studio-template-grid">{visible.map(t => <article key={t.id} className="studio-template-card"><div className="studio-template-photo"><StorefrontImage src={t.image || '/images/home/table.jpg'} alt="" fill sizes="(max-width: 767px) 50vw, (max-width: 1200px) 33vw, 320px" /><span className="studio-live" data-live={t.isActive && t.isPublic}>{t.isActive && t.isPublic ? <Eye size={13} /> : <EyeOff size={13} />}{t.isActive && t.isPublic ? 'Yayımda' : 'Gizli'}</span><span className="studio-order">Sıra {t.displayOrder || 0}</span></div><div className="studio-template-copy"><span className="studio-kicker">{t.config?.placement === 'home-table' ? 'ANA SƏHİFƏ SÜFRƏSİ' : 'SƏBƏT ŞABLONU'}</span><h3>{t.name}</h3><p>{t.description || 'Süfrənizə uyğun hazırlanmış kənd nemətləri.'}</p><div className="studio-template-summary"><span><Package size={15} />{t.config?.products?.length || 0} məhsul</span><strong>{estimate(t.config?.products || []).toFixed(2)} <small>₼</small></strong></div><div className="studio-card-actions"><button onClick={() => open(t)}>Tərkibi redaktə et <ArrowUpRight size={15} /></button><button onClick={() => open(t, true)} aria-label={`${t.name} — surətini yarat`} title="Surətini yarat"><Copy size={16} /></button><button disabled={busy} onClick={() => void remove(t)} aria-label={`${t.name} — sil`} title="Sil"><Trash2 size={16} /></button></div></div></article>)}</div>}
    {draft && <dialog ref={dialog} className="studio-dialog" aria-labelledby="studio-editor-title" onCancel={e => { e.preventDefault(); close(); }}>
      <form onSubmit={save} className="studio-editor"><header className="studio-editor-header"><div><span className="studio-kicker">SÜFRƏ KONSTRUKTORU</span><h2 id="studio-editor-title">{draft.id ? 'Seçimi təkmilləşdirin' : 'Yeni bir süfrə hazırlayın'}</h2></div><span className="studio-save-state">{dirty ? 'Yadda saxlanılmayıb' : 'Redaktəyə hazır'}</span><button type="button" onClick={close} aria-label="Redaktoru bağla" disabled={busy}><X size={21} /></button></header>
      <div className="studio-editor-body"><div className="studio-editor-main">
        <section className="studio-form-section"><div className="studio-section-label"><b>01</b><div><h3>Adı və hekayəsi</h3><p>Müştərinin ilk görəcəyi məlumatlar.</p></div></div><div className="studio-form-grid"><label className="studio-full">Süfrənin adı<input required minLength={2} maxLength={255} value={draft.name} onChange={e => patch({ name: e.target.value, ...(!draft.id ? { slug: slugify(e.target.value) } : {}) })} placeholder="Məsələn: Gədəbəy səhəri" /></label><label>Keçid adı<input required pattern="[a-z0-9-]+" minLength={2} value={draft.slug} onChange={e => patch({ slug: e.target.value })} placeholder="gedebey-seheri" /></label><label>Süfrənin mövzusu<select value={draft.config.occasion || 'breakfast'} onChange={e => patch({ config: { ...draft.config, occasion: e.target.value as 'breakfast' | 'family' | 'gift' } })}><option value="breakfast">Səhər süfrəsi</option><option value="family">Ailə bazarlığı</option><option value="gift">Dadlı hədiyyə</option></select></label><label className="studio-full">Qısa təsvir<textarea maxLength={2000} rows={3} value={draft.description || ''} onChange={e => patch({ description: e.target.value })} placeholder="Bu süfrəni xüsusi edən nədir?" /></label></div></section>
        <section className="studio-form-section"><div className="studio-section-label"><b>02</b><div><h3>Süfrənin içindəkilər</h3><p>Məhsulu seçin, variantı və miqdarı dəqiqləşdirin. Oxlarla sıralayın.</p></div><span>{draft.config.products.length}/30</span></div>
          {draft.config.products.length ? <div className="studio-composition">{draft.config.products.map((item, index) => {
            const p = productById.get(item.productId);
            const offer = p ? productOffer(p, item.productVariantId || undefined) : null;
            const change = (values: Partial<ComponentItem>) => patchItems(draft.config.products.map((current, i) => i === index ? { ...current, ...values } : current));
            const move = (delta: number) => { const next = [...draft.config.products]; [next[index], next[index + delta]] = [next[index + delta], next[index]]; patchItems(next); };
            return <div key={`${item.productId}:${index}`} className="studio-component"><span className="studio-component-position">{String(index + 1).padStart(2, '0')}</span><StorefrontImage src={p ? getFirstImageUrl(p) : '/placeholder.jpg'} alt="" width={86} height={86} sizes="43px" /><div className="studio-component-info"><strong>{p?.name || (productsPending ? 'Yüklənir…' : 'Məhsul tapılmadı')}</strong><select aria-label={`${p?.name || 'Məhsul'} variantı`} value={item.productVariantId || ''} onChange={e => change({ productVariantId: e.target.value })}><option value="">Uyğun variant</option>{p?.variants?.map(v => <option key={v.id} value={v.id}>{v.name} · {Number(v.price).toFixed(2)} ₼ · stok {v.stock}</option>)}</select>{offer && (!offer.available || offer.stock < Number(item.quantity)) && <small className="studio-warning">Seçilən miqdar üçün stok kifayət deyil</small>}</div><label className="studio-quantity">Miqdar<input type="number" min={1} max={100} required value={item.quantity} onChange={e => change({ quantity: e.target.value })} /></label><strong className="studio-component-price">{((offer?.price || 0) * Number(item.quantity)).toFixed(2)} ₼</strong><div className="studio-component-actions"><button type="button" aria-label="Yuxarı köçür" disabled={!index} onClick={() => move(-1)}><ArrowUp size={14} /></button><button type="button" aria-label="Aşağı köçür" disabled={index === draft.config.products.length - 1} onClick={() => move(1)}><ArrowDown size={14} /></button><button type="button" aria-label={`${p?.name || 'Məhsul'} — çıxar`} onClick={() => patchItems(draft.config.products.filter((_, i) => i !== index))}><Trash2 size={15} /></button></div></div>;
          })}</div> : <div className="studio-composition-empty"><Package size={27} /><p>Aşağıdakı kataloqdan ilk məhsulu əlavə edin.</p></div>}
          <div className="studio-catalog-header"><label className="studio-search"><Search size={17} /><input value={productSearch} onChange={e => setProductSearch(e.target.value)} placeholder="Kataloqdan məhsul tap…" aria-label="Əlavə etmək üçün məhsul axtar" /></label><select aria-label="Məhsul kateqoriyası" value={productCategory} onChange={e => setProductCategory(e.target.value)}><option value="all">Bütün kateqoriyalar</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="studio-catalog">{productsPending ? <p role="status">Kataloq yüklənir…</p> : productsFailed ? <p role="alert">Kataloq yüklənmədi. Səhifəni yeniləyin.</p> : !candidates.length ? <p>Bu axtarışa uyğun məhsul yoxdur.</p> : candidates.slice(0, 40).map(p => {
            const offer = productOffer(p);
            const already = draft.config.products.some(item => item.productId === p.id);
            return <button type="button" key={p.id} disabled={already || draft.config.products.length >= 30 || !offer.variant} onClick={() => patchItems([...draft.config.products, { productId: p.id, productVariantId: offer.variant?.id, quantity: '1', unit: 'ədəd' }])}><StorefrontImage src={getFirstImageUrl(p)} alt="" width={78} height={78} sizes="39px" /><span><strong>{p.name}</strong><small>{offer.price.toFixed(2)} ₼ · {offer.stock > 0 ? `${offer.stock} stokda` : 'Stokda yoxdur'}</small></span>{already ? <Check size={18} /> : <Plus size={18} />}</button>;
          })}</div><small className="studio-catalog-note">{candidates.length > 40 ? 'İlk 40 nəticə göstərilir. Daha dəqiq axtarış edin.' : 'Əlavə olunan məhsulun variantını yuxarıdakı tərkib siyahısından dəyişə bilərsiniz.'}</small>
        </section>
      </div><aside className="studio-editor-sidebar"><div className="studio-preview-photo"><StorefrontImage src={draft.image || '/images/home/table.jpg'} alt="Süfrənin önizləməsi" fill sizes="(max-width: 767px) 90vw, 260px" /><span><Eye size={14} /> Vitrin önizləməsi</span></div><h3>{draft.name || 'Sizin yeni süfrəniz'}</h3><p>{draft.description || 'Doğma dadlarla hazırlanmış bir süfrə.'}</p><div className="studio-preview-total"><span>{draft.config.products.length} seçim · 1 dəst</span><strong>{estimate(draft.config.products).toFixed(2)} ₼</strong></div><small>Qiymət məhsulların cari qiymətlərindən hesablanır. Müştərinin çıxardığı məhsullar cəmdən silinir.</small><label className="studio-sidebar-field"><ImagePlus size={15} /> Üz qabığı şəkli<input value={draft.image || ''} onChange={e => patch({ image: e.target.value })} placeholder="https://… və ya /images/…" /></label><div className="mt-4 min-w-0">
        <YaylaqPhotoPicker value={draft.image} allowedCategories={['basket', 'table']}
          onSelect={photo => patch({ image: photo.src })} />
      </div><label className="studio-sidebar-field">Göstərilmə sırası<input type="number" min={0} max={9999} value={draft.displayOrder} onChange={e => patch({ displayOrder: Number(e.target.value) })} /><small>Böyük rəqəm əvvəl göstərilir.</small></label><label className="studio-toggle"><input type="checkbox" checked={draft.config.placement === 'home-table'} onChange={e => patch({ config: { ...draft.config, placement: e.target.checked ? 'home-table' : undefined } })} /><span><strong>Ana səhifədə göstər</strong><small>“Bu gün hansı süfrə açılsın?” bölməsi</small></span></label><label className="studio-toggle"><input type="checkbox" checked={draft.isActive} onChange={e => patch({ isActive: e.target.checked })} /><span><strong>Aktiv seçim</strong><small>Söndürüləndə vitrinə çıxmır.</small></span></label><label className="studio-toggle"><input type="checkbox" checked={draft.isPublic} onChange={e => patch({ isPublic: e.target.checked })} /><span><strong>Müştərilərə açıq</strong><small>Gizli saxlayaraq hazırlaya bilərsiniz.</small></span></label></aside></div>
      <footer className="studio-editor-footer"><div role="status">{error ? <span className="studio-warning">{error}</span> : <><Check size={16} /> Dəst və məhsul stokları sifariş zamanı yoxlanır.</>}</div><button type="button" className="studio-secondary" onClick={close} disabled={busy}>Ləğv et</button><button className="studio-primary" type="submit" disabled={busy || productsPending || productsFailed}>{busy ? <LoaderCircle size={17} className="animate-spin" /> : <Save size={17} />}{busy ? 'Yadda saxlanılır…' : 'Dəyişiklikləri yadda saxla'}</button></footer></form>
    </dialog>}
  </div>;
}
