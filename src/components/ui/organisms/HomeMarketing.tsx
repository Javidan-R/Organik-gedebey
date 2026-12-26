'use client';

import { useMemo, useState } from 'react';
import { motion } from '@/lib/motion';
import Image from '@/components/StorefrontImage';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check, Gift, Leaf, Mountain, PackageCheck, ShoppingBasket, Sparkles, Sun, Truck } from 'lucide-react';
import type { HomeSettings } from '@/lib/public-settings';
import type { Product } from '@/types/products';
import { useQuery } from '@tanstack/react-query';
import { useBasketTemplates } from '@/hooks/useBasketTemplates';
import { requestJson } from '@/lib/api/client';
import { useBasketStore } from '@/stores/basketStore';
import { customBasketQuote } from '@/lib/commerce/custom-quote';
import { useApp } from '@/lib/store';
import { productOffer } from '@/lib/commerce/product-offer';
import { configuredFreeDeliveryThreshold } from '@/lib/commerce/rules';
import { getFirstImageUrl } from '@/utils/product';
import { useHydrated } from '@/hooks/useHydrated';
import { HOME_MARKET_FAQ } from '@/data/home-marketing';

const OCCASIONS = [
  { id: 'breakfast', label: 'Səhər süfrəsi', icon: Sun, photo: '/images/home/collection/table-mountain-breakfast.webp', eyebrow: 'GÜNƏ DOĞMA BİR BAŞLANĞIC', title: 'Birlikdə açılan\nsəhərlərin dadı.', text: 'Çay dəmlənsin, süfrə açılsın. Bal, pendir və kənd nemətləri ilə gününüzə ləzzət qatın.', match: /bal|pendir|qaymaq|yağ|yumurta|süd|qatıq|kəsmik/i },
  { id: 'family', label: 'Ailə bazarlığı', icon: ShoppingBasket, photo: '/images/home/collection/basket-family-market.webp', eyebrow: 'HƏR GÜNÜN ÖZ SÜFRƏSİ', title: 'Evdə hər kəsə\nbir sevimli dad.', text: 'Gündəlik alış-verişinizi bir yerdə tamamlayın. Nəyin süfrənizə gələcəyini özünüz seçin.', match: /./ },
  { id: 'gift', label: 'Dadlı hədiyyə', icon: Gift, photo: '/images/home/collection/basket-honey-nuts.webp', eyebrow: 'BİR DADLA XATIRLANIN', title: 'Kiçik bir diqqət.\nBöyük bir təbəssüm.', text: 'Qonaq gedəndə və ya sevdiyinizi sevindirmək istəyəndə, doğma dadları bir araya gətirin.', match: /bal|çay|bəhməz|mürəbbə|quru|fındıq|qoz|şirə|şərbət/i },
] as const;

export function HomeTablePlanner({ products }: { products: Product[] }) {
  const [occasionId, setOccasionId] = useState<string>('breakfast');
  const [excluded, setExcluded] = useState<string[]>([]);
  const [status, setStatus] = useState<{ message: string; added: number } | null>(null);
  const { data: templates = [], isError: templatesFailed, isPending: templatesPending } = useBasketTemplates({ limit: 100 });
  const configured = templates.filter(t => t.config?.placement === 'home-table');
  const tabs = configured.length
    ? configured.map(t => ({
        id: t.id,
        label: t.name,
        icon: OCCASIONS.find(o => o.id === t.config.occasion)?.icon || ShoppingBasket,
        photo: t.image || OCCASIONS.find(o => o.id === t.config.occasion)?.photo || '/images/home/table.jpg',
      }))
    : OCCASIONS.map(o => ({ id: o.id, label: o.label, icon: o.icon, photo: o.photo }));
  const activeId = tabs.some(t => t.id === occasionId) ? occasionId : tabs[0]?.id || 'breakfast';
  const template = configured.find(t => t.id === activeId);
  const occasion = OCCASIONS.find(o => o.id === (template?.config.occasion || activeId)) ?? OCCASIONS[0];
  const baseCatalog = useMemo(() => new Map(products.map(product => [product.id, product])), [products]);
  const missingIds = [...new Set(template?.config.products.map(item => item.productId).filter(id => !baseCatalog.has(id)) ?? [])].sort();
  const { data: extraData, isPending: extraPending, isError: extraFailed } = useQuery({
    queryKey: ['table-products', missingIds],
    enabled: missingIds.length > 0,
    queryFn: async ({ signal }) => {
      const pages = await Promise.all(Array.from({ length: Math.ceil(missingIds.length / 50) }, (_, index) =>
        requestJson<{ products: Product[] }>(`/api/products?ids=${missingIds.slice(index * 50, index * 50 + 50).join(',')}&limit=100&includeCategories=false`, { signal }),
      ));
      return { products: pages.flatMap(page => page.products) };
    },
    staleTime: 30_000,
  });
  const catalogById = useMemo(() => {
    const map = new Map(baseCatalog);
    for (const product of extraData?.products ?? []) if (!map.has(product.id)) map.set(product.id, product);
    return map;
  }, [baseCatalog, extraData]);
  const catalog = useMemo(() => [...catalogById.values()], [catalogById]);
  const choices = template
    ? template.config.products.flatMap(item => {
        const product = catalogById.get(item.productId);
        if (!product) return [];
        const offer = productOffer(product, item.productVariantId || undefined);
        return [{ product, offer, quantity: Number(item.quantity), key: `${product.id}:${offer.variant?.id}` }];
      })
    : catalog.filter(product => !product.archived && occasion.match.test(product.name))
      .map(product => {
        const offer = productOffer(product);
        return { product, offer, quantity: 1, key: `${product.id}:${offer.variant?.id}` };
      })
      .filter(({ offer }) => offer.available && offer.variant)
      .sort((a, b) => Number(b.product.isFeatured) - Number(a.product.isFeatured))
      .slice(0, 3);
  const selected = choices.filter(({ offer, quantity, key }) => !excluded.includes(key) && offer.available && offer.stock >= quantity && offer.variant);
  const config = { kind: 'table' as const, templateId: template?.id, tableName: template?.name || occasion.label, basketSize: 'family', theme: 'classic', gifts: [], deliverySpeed: 'standard',
    products: selected.map(({ product, offer, quantity }) => ({ productId: product.id, variantId: offer.variant!.id, quantity })) };
  const quote = customBasketQuote(config, catalog);
  const total = quote?.price ?? 0;
  const selectOccasion = (id: string) => { setOccasionId(id); setExcluded([]); setStatus(null); };
  const addSelection = () => {
    if (!quote || quote.stock < 1) return;
    const identity = `custom-table-${activeId}-${config.products.map(p => `${p.variantId}:${p.quantity}`).sort().join('_')}`;
    const store = useBasketStore.getState();
    const existing = store.getItem(identity, identity);
    if (existing && existing.quantity >= Math.min(100, quote.stock)) { setStatus({ added: 0, message: 'Bu dəst üçün mövcud stok həddinə çatmısınız.' }); return; }
    const added = store.addItem({ basketId: identity, variantId: identity, basketName: config.tableName, variantName: 'Süfrə dəsti',
      price: total, stock: quote.stock, image: template?.image || occasion.photo,
      contents: selected.map(({ product, offer, quantity }) => `${quantity} × ${product.name}${offer.variant?.name ? ` · ${offer.variant.name}` : ''}`),
      extras: [], customConfig: config });
    setStatus({ added, message: added ? 'Süfrəniz 1 dəst kimi səbətə əlavə edildi.' : 'Səbət limiti və ya stok qalığı kifayət etmir.' });
  };
  const photo = template?.image || occasion.photo;
  const loading = templatesPending || (missingIds.length > 0 && extraPending);
  return <section id="table-planner" className="market-planner relative overflow-hidden" aria-labelledby="table-planner-title">
    {/* Marketinq dekorları — üzən elementlər */}
    <div className="market-deco" aria-hidden="true">
      <span className="market-deco-item market-deco-1">🍯</span>
      <span className="market-deco-item market-deco-2">🌾</span>
      <span className="market-deco-item market-deco-3">🧺</span>
      <span className="market-deco-item market-deco-4">🍵</span>
    </div>
    <div className="market-section-title"><div><span className="market-kicker"><Sparkles size={14} /> BİRAZ İLHAM, BİR SÜFRƏ LƏZZƏT</span><h2 id="table-planner-title">Bu gün hansı süfrə açılsın?</h2><p>Süfrəni seçin, içindəkiləri zövqünüzə uyğunlaşdırın. Hamısı bir dəstdə — bir toxunuşla səbətinizə.</p></div><span className="market-handwritten">Seçim sizdən,<br />doğma dadlar bizdən.</span></div>
    <div className="market-occasion-tabs" role="group" aria-label="Süfrə ideyaları">{tabs.map(({ id, label, icon: Icon, photo: tabPhoto }) => <motion.button type="button" key={id} aria-pressed={activeId === id} onClick={() => selectOccasion(id)} whileTap={{ scale: 0.96 }} className="market-occasion-tab"><span className="market-occasion-thumb"><Image src={tabPhoto} alt="" fill sizes="40px" className="object-cover" /></span><Icon size={17} /><span className="market-occasion-label">{label}</span><span className="market-occasion-arrow" aria-hidden="true">{activeId === id ? '↗' : '+'}</span></motion.button>)}</div>
    <div className="market-planner-body">
      <div className="market-occasion-photo"><Image key={photo} src={photo} fallback={occasion.photo} alt={`${template?.name || occasion.label} üçün ləzzət ideyası`} fill sizes="(max-width: 767px) 100vw, 40vw" className="object-cover market-kenburns" /><div className="market-photo-shade" />
        {/* Üzən marketing badge-ləri */}
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, type: 'spring' }} className="market-photo-badge market-photo-badge-1"><PackageCheck size={14} /> Anbar təsdiqi</motion.div>
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7, type: 'spring' }} className="market-photo-badge market-photo-badge-2"><Truck size={14} /> Təzə yığılıb</motion.div>
        <div className="market-photo-copy"><span>{occasion.eyebrow}</span><h3>{template?.name || occasion.title}</h3><p>{template?.description || occasion.text}</p></div><span className="market-photo-seal"><Leaf size={23} />Kənddən<br />ilhamla</span></div>
      <div className="market-planner-selection"><div className="market-selection-heading"><span><ShoppingBasket size={18} /> Süfrənin içindəkilər</span><small>{selected.length}/{choices.length} seçim · 1 dəst</small></div>
        {loading ? <div className="market-no-choice" role="status">Süfrənin məhsulları hazırlanır…</div> : choices.length ? <>
          <motion.div className="market-choice-list" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}>{choices.map(({ product, offer, quantity, key }) => {
          const unavailable = !offer.available || offer.stock < quantity || !offer.variant;
          const isSelected = !excluded.includes(key) && !unavailable;
          const lowStock = offer.stock > 0 && offer.stock <= 5;
          return <motion.label key={key} className="market-choice" data-selected={isSelected} aria-disabled={unavailable} variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } }} whileHover={unavailable ? undefined : { y: -2 }} transition={{ type: 'spring', stiffness: 320, damping: 22 }}><input type="checkbox" checked={isSelected} disabled={unavailable} aria-label={`${product.name} — süfrəyə daxil et`} onChange={() => { setExcluded(previous => previous.includes(key) ? previous.filter(id => id !== key) : [...previous, key]); setStatus(null); }} /><span className="market-choice-image"><Image src={getFirstImageUrl(product)} alt="" fill sizes="64px" className="object-cover" />{isSelected && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="market-choice-check"><Check size={11} strokeWidth={3.5} /></motion.span>}</span><span className="market-choice-name"><strong>{product.name}</strong><small>{unavailable ? 'Hazırda stokda yoxdur' : `${quantity} × ${offer.variant?.name || 'ədəd'}${lowStock ? ` · Son ${offer.stock}` : ''}`}</small></span><b>{(offer.price * quantity).toFixed(2)} <small>₼</small></b></motion.label>;
        })}</motion.div>
          <div className="market-planner-total"><span>Süfrə dəstinin cəmi<small>{selected.reduce((sum, item) => sum + item.quantity, 0)} məhsul · vahid dəst · qablaşdırma əlavəsiz</small></span><strong aria-live="polite"><motion.span key={total} initial={{ scale: 1.15, color: '#b45309' }} animate={{ scale: 1, color: '#14532d' }} transition={{ type: 'spring', stiffness: 400, damping: 18 }}>{total.toFixed(2)}</motion.span> <small>₼</small></strong></div>
          <button className="market-add-selection" type="button" onClick={addSelection} disabled={!selected.length || !quote || quote.stock < 1 || loading || (missingIds.length > 0 && extraFailed)}><ShoppingBasket size={19} /> Süfrəni 1 dəst kimi əlavə et <ArrowRight size={18} /></button>
          <div className="market-planner-status" role="status">{status ? <>{status.added > 0 && <Check size={15} />}<span>{status.message}</span><Link href="/cart">Səbətə bax ↗</Link></> : <span>{extraFailed ? 'Bəzi məhsullar yüklənmədi. Səhifəni yeniləyin.' : 'Məhsulları çıxara bilərsiniz. Dəstin miqdarını səbətdə dəyişin.'}</span>}</div>
        </> : <div className="market-no-choice"><ShoppingBasket size={36} /><p>{templatesFailed ? 'Süfrə seçimlərini yeniləmək mümkün olmadı.' : 'Bu süfrə üçün yeni dadlar yoldadır.'}</p><Link href="/products">Kataloqdan özünüz seçin <ArrowRight size={16} /></Link></div>}
      </div>
    </div>
    {/* Marketing zolağı */}
    <div className="market-planner-trust">
      <span><Leaf size={14} /> 100% kənd məhsulu</span>
      <span><PackageCheck size={14} /> Anbar təsdiqli tərkib</span>
      <span><Truck size={14} /> Eyni gün yığıb göndəririk</span>
      <Link href="/baskets/build" className="market-planner-trust-link">Və ya tam fərdiləşdir <ArrowRight size={14} /></Link>
    </div>
  </section>;
}

export function HomeDeliveryProgress() {
  const productSubtotal = useApp(s => s.cartTotal());
  const basketSubtotal = useBasketStore(s => s.items.reduce((sum, item) => sum + item.price * item.quantity, 0));
  const subtotal = productSubtotal + basketSubtotal;
  const ready = useHydrated();
  const current = ready ? subtotal : 0;
  const target = configuredFreeDeliveryThreshold(useApp(state => state.storefrontConfig.freeShippingThreshold)) + 0.01;
  const remaining = Math.max(0, Math.round((target - current) * 100) / 100);
  const percent = Math.min(100, current / target * 100);
  return <aside className="market-delivery" aria-label="Pulsuz çatdırılma üçün səbət məbləği"><span className="market-delivery-icon"><Truck size={25} /></span><div className="market-delivery-info"><strong>{remaining > 0 ? <>Pulsuz çatdırılmaya <em>{remaining.toFixed(2)} ₼</em> qaldı</> : 'Səbətiniz pulsuz çatdırılma həddinə çatdı!'}</strong><div className="market-delivery-bar" role="progressbar" aria-label="Pulsuz çatdırılma həddi" aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(current, target)}><span style={{ width: `${percent}%` }} /></div><small>{current.toFixed(2)} ₼ / {target.toFixed(2)} ₼</small></div><Link href="/cart">Səbətim <ArrowUpRight size={17} /></Link></aside>;
}

export function HomeVillageStory({ settings: config }: { settings: HomeSettings }) {
  const photo = '/images/home/yaylaq-meadow.jpg';
  return (
    <section id="yaylaq-hekayesi" className="home-village-editorial" aria-labelledby="village-story-title">
      <div className="home-village-editorial-photo">
        <Image src={config.homeVillageImageUrl || photo} fallback={photo} alt="Çənli dağ yamacı və yaylaqda daş ev" fill
          sizes="(max-width: 740px) 92vw, 48vw" />
        <div className="home-village-editorial-photo-caption"><Mountain size={17} aria-hidden="true" /> Dağ yaylağından</div>
      </div>
      <div className="home-village-editorial-copy home-product-reveal">
        <p>Bizi bir süfrə birləşdirir</p>
        <h2 id="village-story-title">{config.homeVillageTitle?.trim() || 'Dağ yolunun sonunda bir süfrə var'}</h2>
        <p>{config.homeVillageDescription?.trim() || 'Kənddə süfrə çayla başlayır. Sonra çörək bölünür, pendir doğranır, bal ortaya qoyulur. Yaylaqda həmin süfrənin dadlarını bir yerdə seçə, evinizə və ya sevdiyinizə göndərə bilərsiniz.'}</p>
        <div className="home-village-editorial-actions">
          <Link href="/about-us">Yaylaqın hekayəsi <ArrowUpRight size={17} aria-hidden="true" /></Link>
          <Link href="/products">Süfrəniz üçün seçin <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  );
}


export function HomeMarketFaq({ items }: { items?: { question: string; answer: string }[] }) {
  const faqItems = items?.length ? items : HOME_MARKET_FAQ.map(([question, answer]) => ({ question, answer }));
  return <section className="market-faq" aria-labelledby="market-faq-title"><div><span className="market-kicker">BİRAZ DA YAXINDAN</span><h2 id="market-faq-title">Rahat seçim üçün<br />kiçik cavablar.</h2><p>Süfrəni hazırlamadan əvvəl bilmək istədikləriniz.</p></div><div className="market-faq-list">{faqItems.map(item => <details key={item.question}><summary>{item.question}<span aria-hidden="true">+</span></summary><p>{item.answer}</p></details>)}</div></section>;
}

