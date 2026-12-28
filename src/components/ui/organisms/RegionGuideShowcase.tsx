'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent as ReactTouchEvent } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, MapPin, Mountain, Pause, Play } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { regionGuide, type GuideRegion } from '@/data/region-guide';
import { regionById, regionPhoto, type ProductRegion } from '@/lib/commerce/regions';

const formatInteger = (value: number) => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const AZ_MAP_PATH =
  'M27 40l25 2 14-15 18-6 11 10 21 2 16-13 10-2 23 16 19 25 14 2 6 7-18 7-8-3-9 15 6 18-13 10-12-14-21-4-18 3-20-12-27-20-17 3-6-13-20-10zM29 72l17 2 13 13-7 10-18-5-16-13z';

export function RegionGuideShowcase({
  regions,
  registry,
  counts,
  maxElevation,
  onOpen,
}: {
  regions: readonly GuideRegion[];
  registry: readonly ProductRegion[];
  counts?: Record<string, number>;
  maxElevation: number;
  onOpen: (region: GuideRegion, trigger: HTMLButtonElement) => void;
}) {
  const [selected, setSelected] = useState<string>();
  const [autoPlay, setAutoPlay] = useState(true);
  const [pausedByHover, setPausedByHover] = useState(false);
  const touchX = useRef<number | null>(null);

  const index = Math.max(0, regions.findIndex(r => r.id === selected));
  const move = useCallback(
    (step: number) => {
      if (!regions.length) return;
      setSelected(regions[(index + step + regions.length) % regions.length].id);
    },
    [regions, index],
  );

  // Sakit auto-play (hover/toxunuşda dayanır, reduced-motion-a hörmət edir)
  useEffect(() => {
    if (!autoPlay || pausedByHover || regions.length <= 1) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setSelected(prev => {
        const cur = Math.max(0, regions.findIndex(r => r.id === prev));
        return regions[(cur + 1) % regions.length].id;
      });
    }, 6500);
    return () => window.clearInterval(timer);
  }, [autoPlay, pausedByHover, regions]);

  const routePath = useMemo(() => {
    if (regions.length < 2) return '';
    const cur = regions[index];
    const nxt = regions[(index + 1) % regions.length];
    const [x1, y1] = regionGuide[cur.id].pin;
    const [x2, y2] = regionGuide[nxt.id].pin;
    const cx = (x1 + x2) / 2;
    const cy = Math.min(y1, y2) - Math.max(12, Math.abs(x2 - x1) * 0.25);
    return `M ${x1} ${y1} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2} ${y2}`;
  }, [regions, index]);

  if (!regions.length) return null;

  const region = regions[index];
  const next = regions[(index + 1) % regions.length];
  const info: ProductRegion = regionById(region.id, registry) ?? region;
  const nextInfo: ProductRegion = regionById(next.id, registry) ?? next;
  const guide = regionGuide[region.id];
  const activeCount = counts?.[region.id] ?? 0;
  const elevRatio = maxElevation > 0 ? Math.max(0.12, Math.min(1, guide.elevation / maxElevation)) : 0.5;

  function onTouchStart(e: ReactTouchEvent) {
    touchX.current = e.touches[0]?.clientX ?? null;
  }
  function onTouchEnd(e: ReactTouchEvent) {
    if (touchX.current == null) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchX.current) - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) > 48) move(dx < 0 ? 1 : -1);
  }

  return (
    <div
      className="region-showcase"
      aria-label="İnteraktiv bölgə atlası"
      onMouseEnter={() => setPausedByHover(true)}
      onMouseLeave={() => setPausedByHover(false)}
      onKeyDown={e => {
        if (e.key === 'ArrowRight') move(1);
        if (e.key === 'ArrowLeft') move(-1);
      }}
    >
      <div
        className="region-showcase-scene"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* Şəkil */}
        <div className="region-showcase-photo" key={`photo-${region.id}`}>
          <Image
            src={info.image || regionPhoto(region.id)}
            alt=""
            fill
            priority={index === 0}
            sizes="(max-width: 767px) 92vw, (max-width: 1279px) 44vw, 520px"
          />
          <span className="region-showcase-photo-shade" aria-hidden="true" />
          <span className="region-showcase-landmark">
            <MapPin size={13} aria-hidden="true" />
            {guide.landmark}
          </span>
        </div>

        {/* Hekayə və yüksəklik müqayisəsi */}
        <div className="region-showcase-copy" key={`copy-${region.id}`}>
          <p className="region-showcase-place">
            {guide.place}
            {activeCount > 0 ? ` · ${formatInteger(activeCount)} məhsul` : ''}
          </p>
          <h3>{info.name}</h3>
          <p>{guide.story}</p>

          <div className="atlas-elev-meter" aria-label={`Yüksəklik ${formatInteger(guide.elevation)} metr`}>
            <div className="atlas-elev-label">
              <span><Mountain size={12} aria-hidden="true" /> Yaylaq yüksəkliyi</span>
              <strong>{formatInteger(guide.elevation)} m</strong>
            </div>
            <div className="atlas-elev-track">
              <div className="atlas-elev-fill" style={{ transform: `scaleX(${elevRatio})` }} />
            </div>
          </div>

          <button
            type="button"
            className="region-showcase-cta"
            aria-haspopup="dialog"
            onClick={e => onOpen(region, e.currentTarget)}
          >
            Bölgəni kəşf et <ArrowUpRight size={17} aria-hidden="true" />
          </button>
        </div>

        {/* Canlı İnteraktiv Azərbaycan Xəritəsi */}
        <div className="atlas-map-panel">
          <div className="atlas-map-label">
            <span>İnteraktiv xəritə</span>
            <span>Pin seçin</span>
          </div>
          <svg
            className="atlas-map-svg"
            viewBox="0 0 210 119"
            role="img"
            aria-label="Azərbaycanın bölgə xəritəsi"
          >
            <path className="atlas-map-land" d={AZ_MAP_PATH} />
            {routePath && <path className="atlas-route-arc" d={routePath} />}
            {regions.map(r => {
              const g = regionGuide[r.id];
              const isAct = r.id === region.id;
              const stock = counts?.[r.id] ?? 0;
              const rSize = Math.min(6.2, 3.6 + Math.min(stock, 12) * 0.22);
              const label = regionById(r.id, registry)?.name ?? r.name;
              return (
                <g
                  key={r.id}
                  className="atlas-pin"
                  data-active={isAct}
                  role="button"
                  tabIndex={0}
                  aria-label={`${label}${stock > 0 ? `, ${stock} məhsul` : ''}`}
                  onClick={() => setSelected(r.id)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelected(r.id);
                    }
                  }}
                >
                  {isAct && <circle className="atlas-pin-ring" cx={g.pin[0]} cy={g.pin[1]} r="9" />}
                  <circle className="atlas-pin-dot" cx={g.pin[0]} cy={g.pin[1]} r={rSize} />
                </g>
              );
            })}
          </svg>
          <div className="atlas-map-caption">
            <span>Növbəti marşrut:</span>
            <strong>{nextInfo.name} →</strong>
          </div>
        </div>
      </div>

      {regions.length > 1 && (
        <div className="region-showcase-navigation" role="group" aria-label="Bölgəni dəyiş">
          <div className="region-showcase-arrows">
            <button type="button" onClick={() => move(-1)} aria-label="Əvvəlki bölgə">
              <ArrowLeft size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setAutoPlay(v => !v)}
              aria-label={autoPlay ? 'Avtomatik keçidi dayandır' : 'Avtomatik keçidi başlat'}
            >
              {autoPlay ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
            </button>
            <span className="region-showcase-counter" aria-live="polite" aria-atomic="true">
              {index + 1} / {regions.length}
            </span>
            <button type="button" onClick={() => move(1)} aria-label="Növbəti bölgə">
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>

          <div className="region-showcase-dots" role="tablist" aria-label="Bölgə seç">
            {regions.map((r, i) => (
              <button
                key={r.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={regionById(r.id, registry)?.name ?? r.name}
                className="region-showcase-dot"
                onClick={() => setSelected(r.id)}
              />
            ))}
          </div>

          <button type="button" className="region-showcase-next" onClick={() => move(1)}>
            <span className="region-showcase-next-photo">
              <Image src={nextInfo.image || regionPhoto(next.id)} alt="" fill sizes="60px" />
            </span>
            <span>
              <small>Növbəti</small>
              <strong>{nextInfo.name}</strong>
            </span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}