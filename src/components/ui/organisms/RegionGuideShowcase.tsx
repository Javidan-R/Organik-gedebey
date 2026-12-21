'use client';

import { useRef, useState, type TouchEvent as ReactTouchEvent } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, MapPin, Mountain } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { regionGuide, type GuideRegion } from '@/data/region-guide';
import { regionById, regionPhoto, type ProductRegion } from '@/lib/commerce/regions';

const formatInteger = (value: number) => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export function RegionGuideShowcase({ regions, registry, onOpen }: {
  regions: readonly GuideRegion[];
  registry: readonly ProductRegion[];
  onOpen: (region: GuideRegion, trigger: HTMLButtonElement) => void;
}) {
  const [selected, setSelected] = useState<string>();
  const touchX = useRef<number | null>(null);
  if (!regions.length) return null;

  const index = Math.max(0, regions.findIndex(region => region.id === selected));
  const region = regions[index];
  const next = regions[(index + 1) % regions.length];
  const info: ProductRegion = regionById(region.id, registry) ?? region;
  const nextInfo: ProductRegion = regionById(next.id, registry) ?? next;
  const guide = regionGuide[region.id];

  function move(step: number) {
    setSelected(regions[(index + step + regions.length) % regions.length].id);
  }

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
    <div className="region-showcase" aria-label="Bölgə önizləməsi">
      <div
        className="region-showcase-scene"
        key={region.id}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div className="region-showcase-photo">
          <Image src={info.image || regionPhoto(region.id)} alt="" fill priority={index === 0}
            sizes="(max-width: 767px) 91vw, (max-width: 1279px) 52vw, 680px" />
          <span className="region-showcase-photo-shade" aria-hidden="true" />
          <span className="region-showcase-landmark"><MapPin size={14} aria-hidden="true" />{guide.landmark}</span>
        </div>
        <div className="region-showcase-copy">
          <p className="region-showcase-place">{guide.place}</p>
          <h3>{info.name}</h3>
          <p>{guide.story}</p>
          <div className="region-showcase-meta">
            <span><Mountain size={13} aria-hidden="true" />{formatInteger(guide.elevation)} m</span>
            <span>{regions.length} bölgə</span>
          </div>
          <button type="button" className="region-showcase-cta" aria-haspopup="dialog"
            onClick={event => onOpen(region, event.currentTarget)}>
            Bölgəni kəşf et <ArrowUpRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      {regions.length > 1 && (
        <div className="region-showcase-navigation" role="group" aria-label="Bölgəni dəyiş">
          <div className="region-showcase-arrows">
            <button type="button" onClick={() => move(-1)} aria-label="Əvvəlki bölgə"><ArrowLeft size={19} aria-hidden="true" /></button>
            <span className="region-showcase-counter" aria-live="polite" aria-atomic="true">{info.name} · {index + 1}/{regions.length}</span>
            <button type="button" onClick={() => move(1)} aria-label="Növbəti bölgə"><ArrowRight size={19} aria-hidden="true" /></button>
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
            <span className="region-showcase-next-photo"><Image src={nextInfo.image || regionPhoto(next.id)} alt="" fill sizes="64px" /></span>
            <span><small>Növbəti bölgə</small><strong>{nextInfo.name}</strong></span>
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
