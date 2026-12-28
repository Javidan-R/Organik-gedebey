'use client';

import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight, MapPin, X, Hexagon, Milk, Croissant, Leaf,
  Mountain, Compass, PackageCheck,
} from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { guideTastes, orderedRegionGuide, regionGuide, type GuideRegion, type GuideTaste } from '@/data/region-guide';
import { baseRegions, productRegions, regionById, regionPhoto, type ProductRegion, type ProductRegionSetting } from '@/lib/commerce/regions';
import { requestJson } from '@/lib/api/client';
import { useCardMotion } from '@/hooks/useCardMotion';
import { RegionGuideShowcase } from './RegionGuideShowcase';
import './region-collection.css';

const guides = orderedRegionGuide.flatMap(id => baseRegions.find(region => region.id === id) ?? []);
const formatInteger = (value: number) => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const regionEndpoint = '/api/products/regions';

const TASTE_ICONS: Record<GuideTaste, typeof Hexagon> = {
  honey: Hexagon,
  milk: Milk,
  cheese: Croissant,
  herbs: Leaf,
};

type SortMode = 'recommended' | 'stock' | 'elevation';
type RegionProduct = { id: string; slug: string; name: string; image: string | null };

// ── Marketing/Biznes Skor Alqoritmi ──
function scoreRegion(region: GuideRegion, counts?: Record<string, number>) {
  const g = regionGuide[region.id];
  const stock = counts?.[region.id] ?? 0;
  return stock * 2.5 + g.tastes.length * 3 + Math.min(g.elevation / 1000, 3);
}

function RegionDetails({
  region,
  info,
  close,
  base,
  onSelect,
}: {
  region: GuideRegion;
  info: ProductRegion;
  close: () => void;
  base: string;
  onSelect?: (id: string) => void;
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
    <dialog
      ref={dialog}
      className="region-guide-dialog"
      aria-labelledby={title}
      onCancel={e => { e.preventDefault(); close(); }}
      onClick={e => { if (e.target === e.currentTarget) close(); }}
    >
      <div className="region-guide-dialog-body">
        <div className="region-guide-dialog-photo">
          <Image src={info.image || regionPhoto(region.id)} alt="" fill sizes="(max-width: 770px) 94vw, 730px" />
          <button type="button" autoFocus aria-label="Bölgə məlumatını bağla" onClick={close}>
            <X size={20} aria-hidden="true" />
          </button>
          <div className="region-guide-dialog-photo-meta">
            <p>{guide.place}</p>
            <h3 id={title}>{info.name}</h3>
            <span className="region-guide-dialog-elev">
              <Mountain size={12} aria-hidden="true" />
              {formatInteger(guide.elevation)} m
            </span>
          </div>
        </div>

        <div className="region-guide-dialog-content">
          <p className="region-guide-dialog-story">{guide.story}</p>

          <div className="region-guide-dialog-tastes" aria-label="Bölgə dad profili">
            {tastes.map(item => {
              const Icon = TASTE_ICONS[item.id];
              return (
                <span key={item.id} className="region-guide-taste-chip">
                  <Icon size={13} aria-hidden="true" />
                  {item.name}
                </span>
              );
            })}
          </div>

          <div className="region-guide-map">
            <svg className="region-guide-map-drawing" viewBox="0 0 210 119" role="img" aria-label={`Azərbaycan xəritəsində ${info.name}`}>
              <path d="M27 40l25 2 14-15 18-6 11 10 21 2 16-13 10-2 23 16 19 25 14 2 6 7-18 7-8-3-9 15 6 18-13 10-12-14-21-4-18 3-20-12-27-20-17 3-6-13-20-10zM29 72l17 2 13 13-7 10-18-5-16-13z" />
              <circle className="region-guide-map-pulse" cx={guide.pin[0]} cy={guide.pin[1]} r="14" />
              <circle cx={guide.pin[0]} cy={guide.pin[1]} r="10" opacity=".24" />
              <circle cx={guide.pin[0]} cy={guide.pin[1]} r="4.5" />
            </svg>
            <div>
              <strong>{guide.landmark}</strong>
              <span>{formatInteger(guide.elevation)} m</span>
            </div>
            <a
              href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${guide.landmark.split(' — ')[0]}, Azərbaycan`)}`}
              target="_blank"
              rel="noreferrer"
            >
              Xəritədə bax <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>

          <h4 className="region-guide-dialog-products-title">
            <PackageCheck size={17} aria-hidden="true" />
            Bölgədən stokda olan məhsullar
          </h4>

          {samples.isPending ? (
            <p role="status" className="region-guide-dialog-note">Məhsullar yüklənir…</p>
          ) : samples.isError ? (
            <p role="status" className="region-guide-dialog-note">
              Məhsullar yüklənmədi. <button type="button" onClick={() => void samples.refetch()}>Yenidən yoxla</button>
            </p>
          ) : samples.data.products.length ? (
            <ul className="region-guide-products">
              {samples.data.products.map(product => (
                <li key={product.id}>
                  <Link href={`/products/${encodeURIComponent(product.slug)}`}>
                    <span><Image src={product.image ?? ''} alt="" fill sizes="(max-width: 600px) 44vw, 220px" /></span>
                    <strong>{product.name}</strong>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="region-guide-dialog-note">Hazırda bu bölgədən stokda məhsul yoxdur — repertuar yenilənir.</p>
          )}

          {onSelect ? (
            <button type="button" className="region-guide-cta" onClick={() => { close(); onSelect(region.id); }}>
              Səbət üçün məhsullara bax <ArrowUpRight size={17} aria-hidden="true" />
            </button>
          ) : (
            <Link className="region-guide-cta" href={`${base}?${new URLSearchParams({ region: region.id })}`} onClick={close}>
              Bu bölgədən məhsullar <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </dialog>
  );
}

const RegionCard = memo(function RegionCard({
  region,
  info,
  count,
  award,
  index,
  active,
  onOpen,
}: {
  region: GuideRegion;
  info: ProductRegion;
  count: number | undefined;
  award: 'top-stock' | 'peak' | null;
  index: number;
  active: boolean;
  onOpen: (region: GuideRegion, button: HTMLButtonElement) => void;
}) {
  const guide = regionGuide[region.id];
  const tastes = guideTastes.filter(item => guide.tastes.includes(item.id));
  const { ref, onPointerMove, onPointerLeave, onPointerDown, onPointerUp, onPointerCancel } =
    useCardMotion(true, true);

  return (
    <li className="region-guide-item" style={{ '--rd-i': index } as CSSProperties}>
      <span className="region-deck-layer" aria-hidden="true" />
      <button
        ref={ref as React.RefObject<HTMLButtonElement>}
        type="button"
        className="region-guide-card"
        data-active={active}
        aria-haspopup="dialog"
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClick={e => onOpen(region, e.currentTarget)}
      >
        <span className="region-guide-photo">
          <span className="region-guide-photo-zoom">
            <Image
              src={info.image || regionPhoto(region.id)}
              alt=""
              fill
              loading="lazy"
              sizes="(max-width: 600px) 48vw, (max-width: 1023px) 46vw, 380px"
            />
          </span>
          <span className="region-guide-photo-shade" aria-hidden="true" />
          <span className="region-guide-location">
            <MapPin size={11} aria-hidden="true" /> {guide.place}
          </span>
          {award && (
            <span className="region-award-badge" data-kind={award}>
              {award === 'top-stock' ? 'Ən zəngin' : 'Zirvə dadı'}
            </span>
          )}
          {count !== undefined && count > 0 && (
            <span className="region-guide-stock">{formatInteger(count)} məhsul</span>
          )}
        </span>

        <span className="region-guide-card-copy">
          <strong>{info.name}</strong>
          {info.note && <span className="region-guide-card-note">{info.note}</span>}
          <span className="region-guide-tastes">
            {tastes.map(item => {
              const Icon = TASTE_ICONS[item.id];
              return (
                <i key={item.id}>
                  <Icon size={10} aria-hidden="true" />
                  {item.name}
                </i>
              );
            })}
          </span>
          <span className="region-guide-meta">
            <span><MapPin size={10} aria-hidden="true" />{guide.landmark}</span>
            <span><Mountain size={10} aria-hidden="true" />{formatInteger(guide.elevation)} m</span>
          </span>
          <span className="region-guide-card-action">
            Kəşf et <ArrowUpRight size={14} aria-hidden="true" />
          </span>
        </span>
      </button>
    </li>
  );
});

export function RegionCollection({
  base = '/products',
  active = '',
  onSelect,
  regionSettings,
  showcase = false,
}: {
  base?: string;
  active?: string;
  onSelect?: (id: string) => void;
  regionSettings?: ProductRegionSetting[];
  showcase?: boolean;
}) {
  const [taste, setTaste] = useState<GuideTaste | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('recommended');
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

  const counts = availability.data?.counts;
  const registry = useMemo(() => productRegions(regionSettings), [regionSettings]);

  const { maxElevation, topStockId, peakId, totalProducts } = useMemo(() => {
    let maxElev = 0;
    let maxStk = -1;
    let tStockId = '';
    let pId = '';
    let sum = 0;

    for (const r of guides) {
      const e = regionGuide[r.id].elevation;
      if (e > maxElev) { maxElev = e; pId = r.id; }
      const c = counts?.[r.id] ?? 0;
      sum += c;
      if (c > maxStk && c > 0) { maxStk = c; tStockId = r.id; }
    }
    return { maxElevation: maxElev, topStockId: tStockId, peakId: pId, totalProducts: sum };
  }, [counts]);

  const tasteCounts = useMemo(() => {
    const map = new Map<GuideTaste, number>();
    for (const r of guides) {
      for (const t of regionGuide[r.id].tastes) map.set(t, (map.get(t) ?? 0) + 1);
    }
    return map;
  }, []);

  const visible = useMemo(() => {
    const filtered = guides.filter(r => taste === 'all' || regionGuide[r.id].tastes.includes(taste));
    return [...filtered].sort((a, b) => {
      if (sortMode === 'stock') return (counts?.[b.id] ?? 0) - (counts?.[a.id] ?? 0);
      if (sortMode === 'elevation') return regionGuide[b.id].elevation - regionGuide[a.id].elevation;
      return scoreRegion(b, counts) - scoreRegion(a, counts);
    });
  }, [taste, sortMode, counts]);

  const extraRegions = useMemo(
    () => (onSelect || taste !== 'all' ? [] : registry.filter(r => !guides.some(g => g.id === r.id))),
    [onSelect, taste, registry],
  );

  useEffect(() => {
    const btn = railRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    btn?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [taste]);

  const openRegion = useCallback((region: GuideRegion, button: HTMLButtonElement) => {
    trigger.current = button;
    setSelected(region);
  }, []);

  const close = useCallback(() => {
    setSelected(undefined);
    requestAnimationFrame(() => trigger.current?.focus());
  }, []);

  return (
    <section className="yaylaq-regions" data-showcase={showcase} aria-labelledby={heading}>
      <div className="atlas-topo-bg" aria-hidden="true" />

      <header className="atlas-header">
        <div className="atlas-header-copy">
          <p className="atlas-eyebrow">
            <Compass size={12} aria-hidden="true" /> Yaylaq · Azərbaycan Dad Atlası
          </p>
          <h2 id={heading}>
            Ölkənin ən saf <em>bölgələrindən</em> birbaşa süfrəyə.
          </h2>
          <p>Xəritədə istənilən bölgəyə toxunun — hündürlüyünü, dad profilini və hazırkı məhsullarını canlı görün.</p>
        </div>

        <div className="atlas-kpis" aria-label="Bölgə göstəriciləri">
          <div className="atlas-kpi">
            <strong>{formatInteger(onSelect ? guides.length : registry.length)}</strong>
            <span>Bölgə</span>
          </div>
          <div className="atlas-kpi">
            <strong>{totalProducts > 0 ? formatInteger(totalProducts) : '—'}</strong>
            <span>Məhsul</span>
          </div>
          <div className="atlas-kpi">
            <strong>{formatInteger(maxElevation)} m</strong>
            <span>Ən yüksək</span>
          </div>
        </div>
      </header>

      {showcase && (
        <RegionGuideShowcase
          regions={visible}
          registry={registry}
          counts={counts}
          maxElevation={maxElevation}
          onOpen={openRegion}
        />
      )}

      <div className="region-guide-toolbar">
        <div className="region-guide-filters" role="group" aria-label="Dad profili filtri" ref={railRef}>
          <button
            type="button"
            className="region-guide-filter"
            aria-pressed={taste === 'all'}
            onClick={() => setTaste('all')}
          >
            Hamısı <b>{guides.length}</b>
          </button>
          {guideTastes.map(item => {
            const Icon = TASTE_ICONS[item.id];
            return (
              <button
                key={item.id}
                type="button"
                className="region-guide-filter"
                aria-pressed={taste === item.id}
                onClick={() => setTaste(item.id)}
              >
                <Icon size={13} aria-hidden="true" />
                {item.name} <b>{tasteCounts.get(item.id) ?? 0}</b>
              </button>
            );
          })}
        </div>

        <div className="atlas-sort-group" role="group" aria-label="Sıralama">
          {([
            ['recommended', 'Tövsiyə'],
            ['stock', 'Çox məhsul'],
            ['elevation', 'Yüksək yaylaq'],
          ] as const).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              className="atlas-sort-btn"
              aria-pressed={sortMode === mode}
              onClick={() => setSortMode(mode)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ul className="region-guide-grid" aria-label="Bölgələr">
        {visible.map((region, index) => {
          const award = region.id === topStockId ? 'top-stock' : region.id === peakId ? 'peak' : null;
          return (
            <RegionCard
              key={region.id}
              region={region}
              info={regionById(region.id, registry) ?? region}
              count={counts?.[region.id]}
              award={award}
              index={index}
              active={selected?.id === region.id || active === region.id}
              onOpen={openRegion}
            />
          );
        })}

        {extraRegions.map((region, index) => {
          const count = counts?.[region.id];
          const photo = region.image || (regionById(region.id) ? regionPhoto(region.id) : '/images/home/yaylaq-meadow.jpg');
          const guideId = region.id as GuideRegion['id'];
          const guide = guideId in regionGuide ? regionGuide[guideId] : undefined;
          return (
            <li key={region.id} className="region-guide-item" style={{ '--rd-i': visible.length + index } as CSSProperties}>
              <span className="region-deck-layer" aria-hidden="true" />
              <Link
                href={`${base}?${new URLSearchParams({ region: region.id })}`}
                className="region-guide-card"
                prefetch={false}
                aria-current={active === region.id ? 'page' : undefined}
              >
                <span className="region-guide-photo">
                  <Image src={photo} alt="" fill sizes="(max-width: 600px) 48vw, 32vw" />
                  <span className="region-guide-photo-shade" aria-hidden="true" />
                  <span className="region-guide-location">
                    <MapPin size={11} aria-hidden="true" /> {guide?.place ?? 'Yaylaq'}
                  </span>
                  {count !== undefined && count > 0 && (
                    <span className="region-guide-stock">{formatInteger(count)} məhsul</span>
                  )}
                </span>
                <span className="region-guide-card-copy">
                  <strong>{region.name}</strong>
                  {region.note && <span className="region-guide-card-note">{region.note}</span>}
                  <span className="region-guide-card-action">
                    Məhsullara bax <ArrowUpRight size={14} aria-hidden="true" />
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {selected && (
        <RegionDetails
          key={selected.id}
          region={selected}
          info={regionById(selected.id, registry) ?? selected}
          base={base}
          close={close}
          onSelect={onSelect}
        />
      )}
    </section>
  );
}