'use client';

import { useCallback, useRef, type CSSProperties, type PointerEvent, type RefObject } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Gift,
  Leaf,
  Mountain,
  Pause,
  Play,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Sun,
  Truck,
} from 'lucide-react';
import Image from '@/components/StorefrontImage';
import type { HomeSceneId } from '@/data/home-scenes';
import type { HeroScene } from './types';
import './hero-marketing.css';

const sceneIcons: Partial<Record<HomeSceneId, typeof Mountain>> = {
  pasture: Mountain,
  breakfast: Sun,
  honey: Sparkles,
  gift: Gift,
};

type StageProps = {
  stage: RefObject<HTMLElement | null>;
  slide: HeroScene;
  active: number;
  sceneCount: number;
  enabled: boolean;
  mobile: boolean;
  reduced: boolean;
  visible: boolean;
  rotating: boolean;
  playing?: boolean;
  playingByPreference: boolean;
  direction?: 'next' | 'prev';
  intervalSeconds?: number;
  setHovered: (hovered: boolean) => void;
  setFocused: (focused: boolean) => void;
  setPlaying: (playing: boolean) => void;
  select: (index: number) => void;
};

export function HeroStage({
  stage,
  slide,
  active,
  sceneCount,
  enabled,
  mobile,
  reduced,
  visible,
  rotating,
  playing,
  playingByPreference,
  direction,
  intervalSeconds = 8,
  setHovered,
  setFocused,
  setPlaying,
  select,
}: StageProps) {
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const Icon = sceneIcons[slide.id] ?? Mountain;
  const firstImage = active === 0;

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (mobile || reduced || e.pointerType !== 'mouse') return;
      const el = e.currentTarget;
      const r = el.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty('--stage-px', `${(nx * 14).toFixed(2)}px`);
      el.style.setProperty('--stage-py', `${(ny * 10).toFixed(2)}px`);
    },
    [mobile, reduced],
  );

  const handlePointerLeave = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      setHovered(false);
      e.currentTarget.style.removeProperty('--stage-px');
      e.currentTarget.style.removeProperty('--stage-py');
    },
    [setHovered],
  );

  const currentNum = String(active + 1).padStart(2, '0');
  const totalNum = String(sceneCount).padStart(2, '0');

  return (
    <section
      id="home-hero-stage"
      ref={stage}
      className="hm-stage"
      aria-label="Yaylaq vitrin slayderi"
      aria-roledescription="slayder"
      data-motion={visible && !reduced}
      data-rotating={rotating}
      data-scene={slide.id}
      data-dir={direction ?? "next"}
      style={{ '--slide-duration': `${intervalSeconds}s` } as CSSProperties}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerEnter={e => {
        if (e.pointerType === 'mouse') setHovered(true);
      }}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      onKeyDown={e => {
        if (!enabled) return;
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          select(active + 1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          select(active - 1);
        }
      }}
      onTouchStart={event => {
        const touch = event.touches[0];
        swipeStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchCancel={() => {
        swipeStart.current = null;
      }}
      onTouchEnd={e => {
        const start = swipeStart.current;
        swipeStart.current = null;
        if (!enabled || !start) return;
        const t = e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          select(active + (dx < 0 ? 1 : -1));
        }
      }}
    >
      {/* Arxa fon şəkli */}
      <div className="hm-media" aria-hidden="true">
        <div className="hm-media-drift">
          <div key={`photo-${slide.id}`} className="hm-photo" data-scene-enter={!firstImage}>
            <Image
              src={slide.image}
              fallback={'fallbackImage' in slide ? slide.fallbackImage : slide.image}
              alt=""
              fill
              sizes="100vw"
              loading="eager"
              fetchPriority={firstImage && playing === undefined ? 'high' : undefined}
              style={{ objectPosition: slide.position || 'center' }}
              className="hm-photo-img"
            />
          </div>
        </div>
        <div className="hm-shade" />
        <span className="hm-frame-line" />
      </div>

      {/* Mətn və düymələr */}
      <div className="hm-inner">
        <div key={`copy-${slide.id}`} className="hm-copy" data-scene-enter={!firstImage} aria-live={rotating ? 'off' : 'polite'}>
          <p className="hm-kicker">
            <Icon size={14} aria-hidden="true" />
            <span>{slide.kicker}</span>
          </p>

          <h1 id="hm-hero-title" className="hm-title">
            {slide.title}
            {slide.accent ? <em>{slide.accent}</em> : null}
          </h1>

          <p className="hm-text">{slide.text}</p>

          <div className="hm-actions">
            <Link href={slide.href} prefetch={false} className="hm-cta">
              <ShoppingBasket size={17} aria-hidden="true" />
              <span>{slide.action}</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
            {slide.secondaryLink && (
              <Link prefetch={false} href={slide.secondaryLink} className="hm-secondary">
                <span>{slide.secondaryText || 'Kəşf et'}</span>
                <ArrowDown size={14} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>

        {/* Alt panel: Etibar xətti + Slayd idarəetməsi */}
        <div className="hm-dock">
          <ul className="hm-trust" aria-label="Yaylaq üstünlükləri">
            <li><Leaf size={14} aria-hidden="true" /> Doğma bölgələrdən</li>
            <li><ShieldCheck size={14} aria-hidden="true" /> Təbii tərkib</li>
            <li><Truck size={14} aria-hidden="true" /> Sürətli çatdırılma</li>
          </ul>

          {enabled && (
            <div className="hm-controls-wrap">
              <div className="hm-dots" role="tablist" aria-label="Slaydlar">
                {Array.from({ length: sceneCount }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={idx === active}
                    aria-label={`${idx + 1}-ci səhnəyə keç`}
                    className="hm-dot"
                    onClick={() => select(idx)}
                  >
                    <span className="hm-dot-fill" />
                  </button>
                ))}
              </div>

              <div className="hm-scene-controls" role="group" aria-label="Səhnəni dəyiş">
                <span className="hm-counter" aria-live={rotating ? 'off' : 'polite'} aria-atomic="true">
                  <b>{currentNum}</b>
                  <i>/</i>
                  <span>{totalNum}</span>
                </span>
                <button type="button" aria-label="Əvvəlki səhnə" onClick={() => select(active - 1)}>
                  <ChevronLeft size={17} aria-hidden="true" />
                </button>
                <button type="button" aria-label="Növbəti səhnə" onClick={() => select(active + 1)}>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
                {!reduced && (
                  <button
                    type="button"
                    aria-label={playingByPreference ? 'Avtomatik keçidi dayandır' : 'Avtomatik keçidi başlat'}
                    onClick={() => setPlaying(!playingByPreference)}
                  >
                    {playingByPreference ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Avtomatik keçid proqres xətti */}
      {enabled && (
        <div className="hm-progress" aria-hidden="true">
          <span key={`progress-${slide.id}-${rotating}`} className="hm-progress-bar" />
        </div>
      )}
    </section>
  );
}