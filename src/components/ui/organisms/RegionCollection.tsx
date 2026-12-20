'use client';

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight, MapPin, X, Hexagon, Milk, Croissant, Leaf,
  Mountain, Sparkles, Compass, PackageCheck,
} from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { guideTastes, orderedRegionGuide, regionGuide, type GuideRegion, type GuideTaste } from '@/data/region-guide';
import { baseRegions, productRegions, regionById, regionPhoto, type ProductRegion, type ProductRegionSetting } from '@/lib/commerce/regions';
import { requestJson } from '@/lib/api/client';
import { RegionGuideShowcase } from './RegionGuideShowcase';
import './region-collection.css';

const guides = orderedRegionGuide.flatMap(id => baseRegions.find(region => region.id === id) ?? []);
const formatInteger = (value: number) => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const regionEndpoint = '/api/products/regions';

const TASTE_ICONS: Record<GuideTaste, typeof Hexagon> = {
  honey: Hexagon,
  milk: Milk,
  cheese: Croissant,
  herbs: Leaf,
};

type RegionProduct = { id: string; slug: string; name: string; image: string | null };

function RegionDetails({ region, info, close, base, onSelect }: {
  region: GuideRegion; info: ProductRegion; close: () => void; base: string; onSelect?: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const guide = regionGuide[region.id];
  const samples = useQuery({
    queryKey: ['catalog', 'region-products', region.id],
    queryFn: ({ signal }) => requestJson<{ products: RegionProduct[] }>(`${regionEndpoint}?region=${region.id}`, { signal }),
    staleTime: 30_000,
    retry: false,
  });
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!element.open) element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  const tastes = guideTastes.filter(item => guide.tastes.includes(item.id));

  return (
    <dialog ref={dialog} className="region-guide-dialog" aria-labelledby={title}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="region-guide-dialog-body">
        <div className="region-guide-dialog-photo">
          <Image src={info.image || regionPhoto(region.id)} alt="" fill sizes="(max-width: 770px) 94vw, 730px" />
          <button type="button" autoFocus aria-label="Bölgə məlumatını bağla" onClick={close}><X size={22} aria-hidden="true" /></button>
          <div className="region-guide-dialog-photo-meta">
            <p>{guide.place}</p>
            <h3 id={title}>{info.name}</h3>
            <span className="region-guide-dialog-elev"><Mountain size={12} aria-hidden="true" />{formatInteger(guide.elevation)} m</span>
          </div>
        </div>
        <div className="region-guide-dialog-content">
          <p className="region-guide-dialog-story">{guide.story}</p>

          <div className="region-guide-dialog-tastes" aria-label="Bölgə dad profili">
            {tastes.map(item => {
              const Icon = TASTE_ICONS[item.id];
              return (
                <span key={item.id} className="region-guide-taste-chip">
                  <Icon size={13} aria-hidden="true" />{item.name}
                </span>
              );
            })}
          </div>

          <div className="region-guide-map">
            <svg className="region-guide-map-drawing" viewBox="0 0 210 119" role="img" aria-label={`Azərbaycan xəritəsində ${info.name} bölgəsinin təxmini yeri`}>
              <path d="M27 40l25 2 14-15 18-6 11 10 21 2 16-13 10-2 23 16 19 25 14 2 6 7-18 7-8-3-9 15 6 18-13 10-12-14-21-4-18 3-20-12-27-20-17 3-6-13-20-10zM29 72l17 2 13 13-7 10-18-5-16-13z" />
              <circle className="region-guide-map-pulse" cx={guide.pin[0]} cy={guide.pin[1]} r="14" />
              <circle cx={guide.pin[0]} cy={guide.pin[1]} r="10" opacity=".24" /><circle cx={guide.pin[0]} cy={guide.pin[1]} r="4.5" />
            </svg>
            <div><strong>{guide.landmark}</strong><span>{formatInteger(guide.elevation)} m</span></div>
            <a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${guide.landmark.split(' — ')[0]}, Azərbaycan`)}`}
              target="_blank" rel="noreferrer">Xəritədə bax <ArrowUpRight size={16} aria-hidden="true" /></a>
          </div>

          <h4 className="region-guide-dialog-products-title"><PackageCheck size={17} aria-hidden="true" />Bölgədən stokda olan məhsullar</h4>
          {samples.isPending ? <p role="status" className="region-guide-dialog-note">Məhsullar yüklənir…</p>
            : samples.isError ? <p role="status" className="region-guide-dialog-note">Məhsullar yüklənmədi. <button type="button" onClick={() => void samples.refetch()}>Yenidən yoxla</button></p>
            : samples.data.products.length ? (
              <ul className="region-guide-products">
                {samples.data.products.map((product, i) => (
                  <li key={product.id} style={{ '--rd-i': Math.min(i, 8) } as CSSProperties}>
                    <Link href={`/products/${encodeURIComponent(product.slug)}`}>
                      <span><Image src={product.image ?? ''} alt="" fill sizes="(max-width: 600px) 30vw, 220px" /></span>
                      <strong>{product.name}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="region-guide-dialog-note">Hazırda bu bölgədən stokda məhsul yoxdur — amma süfrə repertuarı genişlənir.</p>}

          {onSelect
            ? <button type="button" className="region-guide-cta" onClick={() => { close(); onSelect(region.id); }}>Səbət üçün məhsullara bax <ArrowUpRight size={18} aria-hidden="true" /></button>
            : <Link className="region-guide-cta" href={`${base}?${new URLSearchParams({ region: region.id })}`} onClick={close}>Bu bölgədən məhsullar <ArrowUpRight size={18} aria-hidden="true" /></Link>}
        </div>
      </div>
    </dialog>
  );
}

function RegionCard({ region, info, count, index, active, onOpen, link }: {
  region: GuideRegion;
  info: ProductRegion;
  count: number | undefined;
  index: number;
  active: boolean;
  onOpen: (region: GuideRegion, button: HTMLButtonElement) => void;
  link?: { href: string; current: boolean };
}) {
  const guide = regionGuide[region.id];
  const tastes = guideTastes.filter(item => guide.tastes.includes(item.id));
  const style = { '--rd-i': index } as CSSProperties;

  const inner = (
    <>
      <span className="region-guide-photo">
        <Image src={info.image || regionPhoto(region.id)} alt="" fill loading="lazy" sizes="(max-width: 600px) 92vw, (max-width: 960px) 46vw, 380px" />
        <span className="region-guide-photo-shade" aria-hidden="true" />
        <span className="region-guide-location"><MapPin size={13} aria-hidden="true" /> {guide.place}</span>
        {count !== undefined && count > 0 && (
          <span className="region-guide-stock"><Sparkles size={11} aria-hidden="true" />{formatInteger(count)} məhsul</span>
        )}
      </span>
      <span className="region-guide-card-copy">
        <strong>{info.name}</strong>
        {info.note && <span className="region-guide-card-note">{info.note}</span>}
        <span className="region-guide-tastes">
          {tastes.map(item => {
            const Icon = TASTE_ICONS[item.id];
            return <i key={item.id} title={item.name}><Icon size={11} aria-hidden="true" />{item.name}</i>;
          })}
        </span>
        <span className="region-guide-meta">
          <span><MapPin size={11} aria-hidden="true" />{guide.landmark}</span>
          <span><Mountain size={11} aria-hidden="true" />{formatInteger(guide.elevation)} m</span>
        </span>
        <span className="region-guide-card-action">Kəşf et <ArrowUpRight size={18} aria-hidden="true" /></span>
      </span>
      <span className="region-guide-card-shine" aria-hidden="true" />
    </>
  );

  if (link) {
    return (
      <Link href={link.href} prefetch={false} className="region-guide-card" style={style}
        aria-current={link.current ? 'page' : undefined}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" className="region-guide-card" style={style}
      data-active={active}
      aria-haspopup="dialog"
      onClick={event => onOpen(region, event.currentTarget)}>
      {inner}
    </button>
  );
}

export function RegionCollection({ base = '/products', active = '', onSelect, regionSettings, showcase = false }: {
  base?: string;
  active?: string;
  onSelect?: (id: string) => void;
  regionSettings?: ProductRegionSetting[];
  showcase?: boolean;
}) {
  const [taste, setTaste] = useState<GuideTaste | 'all'>('all');
  const [selected, setSelected] = useState<GuideRegion>();
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const railRef = useRef<HTMLDivElement>(null);
  const availability = useQuery({
    queryKey: ['catalog', 'region-counts'],
    queryFn: ({ signal }) => requestJson<{ counts: Record<string, number> }>(regionEndpoint, { signal }),
    staleTime: 30_000,
    retry: false,
  });
  const registry = useMemo(() => productRegions(regionSettings), [regionSettings]);
  const extraRegions = onSelect || taste !== 'all' ? [] : registry.filter(region => !guides.some(guide => guide.id === region.id));
  const visible = guides.filter(region => taste === 'all' || regionGuide[region.id].tastes.includes(taste));

  const tasteCounts = useMemo(() => {
    const map = new Map<GuideTaste, number>();
    for (const region of guides) {
      for (const t of regionGuide[region.id].tastes) map.set(t, (map.get(t) ?? 0) + 1);
    }
    return map;
  }, []);

  // Aktiv filtr dəyişəndə mobil rail-i aktiv düyməyə sürüşdür
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const btn = rail.querySelector<HTMLElement>('[aria-pressed="true"]');
    btn?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [taste]);

  function openRegion(region: GuideRegion, button: HTMLButtonElement) {
    trigger.current = button;
    setSelected(region);
  }

  function close() {
    setSelected(undefined);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  const resultCount = visible.length + extraRegions.length;

  return (
    <section className="yaylaq-regions" data-showcase={showcase} aria-labelledby={heading}>
      <div className="region-guide-atmosphere" aria-hidden="true">
        <svg viewBox="0 0 950 240" preserveAspectRatio="none">
          <path d="M0 185L93 112l61 18 112-94 83 62 79-24 118 95 122-117 97 76 54-27L950 204v36H0Z" fill="currentColor" />
          <path d="m0 218 137-54 94 27 126-47 119 42 131-28 133 59 107-30 103 22v31H0Z" fill="currentColor" opacity=".55" />
        </svg>
        <i />
        <Compass className="region-guide-atmosphere-compass" size={150} strokeWidth={0.7} />
      </div>

      <header className="region-guide-heading">
        <div className="region-guide-heading-copy">
          <p className="region-guide-eyebrow"><Compass size={13} aria-hidden="true" /> Yaylaq · Bölgə Bələdçisi</p>
          <h2 id={heading}>Azərbaycanın ən saf <em>yaylaqlarını</em> kəşf edin.</h2>
          <p>Hər bölgənin öz hekayəsi, öz dad profili var — birini seçin, biz davamını gətiririk.</p>
        </div>
        <span className="region-guide-count"><strong>{formatInteger(onSelect ? guides.length : registry.length)}</strong> bölgə</span>
      </header>

      <div className="region-guide-toolbar">
        <div className="region-guide-filters" role="group" aria-label="Bölgə bələdçisini dad görə süzgəcdən keçir" ref={railRef}>
          <button type="button" className="region-guide-filter" aria-pressed={taste === 'all'} onClick={() => setTaste('all')}>
            Hamısı <b>{guides.length}</b>
          </button>
          {guideTastes.map(item => {
            const Icon = TASTE_ICONS[item.id];
            const count = tasteCounts.get(item.id) ?? 0;
            return (
              <button key={item.id} type="button" className="region-guide-filter" aria-pressed={taste === item.id} onClick={() => setTaste(item.id)}>
                <Icon size={14} aria-hidden="true" />{item.name} <b>{count}</b>
              </button>
            );
          })}
        </div>

        <p className="region-guide-results" role="status" aria-live="polite">{formatInteger(resultCount)} bölgə göstərilir</p>
      </div>

      {showcase && <RegionGuideShowcase regions={visible} registry={registry} onOpen={openRegion} />}

      <ul className="region-guide-grid" aria-label="Bölgələr">
        {visible.map((region, index) => (
          <li key={region.id} className="region-guide-item" style={{ '--rd-i': index } as CSSProperties}>
            <RegionCard
              region={region}
              info={regionById(region.id, registry) ?? region}
              count={availability.data?.counts[region.id]}
              index={index}
              active={selected?.id === region.id || active === region.id}
              onOpen={openRegion}
            />
          </li>
        ))}
        {extraRegions.map((region, index) => {
          const count = availability.data?.counts[region.id];
          const photo = region.image || (regionById(region.id) ? regionPhoto(region.id) : '/images/home/yaylaq-meadow.jpg');
          const guideId = region.id as GuideRegion['id'];
          const guide = guideId in regionGuide ? regionGuide[guideId] : undefined;
          return (
            <li key={region.id} className="region-guide-item" style={{ '--rd-i': visible.length + index } as CSSProperties}>
              <Link href={`${base}?${new URLSearchParams({ region: region.id })}`} className="region-guide-card region-guide-card--extra" prefetch={false}
                aria-current={active === region.id ? 'page' : undefined}>
                <span className="region-guide-photo">
                  <Image src={photo} alt="" fill sizes="(max-width: 600px) 92vw, 32vw" />
                  <span className="region-guide-photo-shade" aria-hidden="true" />
                  <span className="region-guide-location"><MapPin size={13} aria-hidden="true" /> {guide?.place ?? 'Yaylaq'}</span>
                  {count !== undefined && count > 0 && (
                    <span className="region-guide-stock"><Sparkles size={11} aria-hidden="true" />{formatInteger(count)} məhsul</span>
                  )}
                </span>
                <span className="region-guide-card-copy">
                  <strong>{region.name}</strong>
                  {region.note && <span className="region-guide-card-note">{region.note}</span>}
                  <span className="region-guide-card-action">Məhsullara bax <ArrowUpRight size={18} aria-hidden="true" /></span>
                </span>
                <span className="region-guide-card-shine" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
      {selected && <RegionDetails key={selected.id} region={selected} info={regionById(selected.id, registry) ?? selected} base={base} close={close} onSelect={onSelect} />}
    </section>
  );
}
