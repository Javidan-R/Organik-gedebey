import { useRef, type CSSProperties, type RefObject } from 'react';
import Link from 'next/link';
import { Parallax, ParallaxProvider } from 'react-scroll-parallax';
import { ArrowDown, ArrowUpRight, ChevronLeft, ChevronRight, Gift, Mountain, Pause, Play, ShoppingBasket, Sparkles, Sun } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import type { HomeSceneId } from '@/data/home-scenes';
import type { HeroScene } from './types';
import './hero-marketing.css';

const sceneIcons: Partial<Record<HomeSceneId, typeof Mountain>> = { pasture: Mountain, breakfast: Sun, honey: Sparkles, gift: Gift };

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
  setHovered: (hovered: boolean) => void;
  setFocused: (focused: boolean) => void;
  setPlaying: (playing: boolean) => void;
  select: (index: number) => void;
};

export function HeroStage({
  stage, slide, active, sceneCount, enabled, mobile, reduced, visible, rotating,
  playing, playingByPreference, setHovered, setFocused, setPlaying, select,
}: StageProps) {
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const Icon = sceneIcons[slide.id] ?? Mountain;
  const firstImage = active === 0;

  return (
    <section id="home-hero-stage" ref={stage} className="hm-stage" aria-label="Yaylaq vitrin slayderi" aria-roledescription="slayder" data-motion={visible && !reduced} data-scene={slide.id}
        onPointerLeave={() => setHovered(false)}
        onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(true); }}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
        onTouchStart={event => {
          const touch = event.touches[0];
          swipeStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchCancel={() => { swipeStart.current = null; }}
        onTouchEnd={e => {
          const start = swipeStart.current; swipeStart.current = null;
          if (!enabled || !start) return;
          const t = e.changedTouches[0];
          if (!t) return;
          const dx = t.clientX - start.x; const dy = t.clientY - start.y;
          if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) select(active + (dx < 0 ? 1 : -1));
        }}>

        <ParallaxProvider isDisabled={mobile || reduced || !visible}>
          <Parallax className="hm-photos" speed={-5} disabled={Boolean(reduced) || playing === false} aria-hidden="true">
            <div key={`photo-${slide.id}`} className="hm-photo" data-scene-enter={!firstImage}>
              <Image src={slide.image} fallback={'fallbackImage' in slide ? slide.fallbackImage : slide.image}
                alt="" fill sizes="100vw"
                loading="eager" fetchPriority={firstImage && playing === undefined ? 'high' : undefined}
                style={{ '--hero-image-position': slide.position } as CSSProperties} className="hm-photo-img" />
            </div>
          </Parallax>
          <Parallax className="hm-cloud-layer" speed={-14} disabled={Boolean(reduced) || playing === false} aria-hidden="true">
            <div className="hm-mist" />
          </Parallax>
        </ParallaxProvider>
        <div key={`light-${slide.id}`} className="hm-light" aria-hidden="true" />
        <div className="hm-shade" aria-hidden="true" />
        {slide.id === 'pasture' && (
          <svg className="hm-birds" width="180" height="62" viewBox="0 0 180 62" fill="none" aria-hidden="true">
            <path d="M4 22q10-8 19 3 8-11 20-5M65 39q9-8 16 1 6-8 16-5m13-28q11-8 20 1 8-10 21-7m-2 47q7-5 12 2 4-8 11-6" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
          </svg>
        )}

        {/* Məzmun */}
        <div className="hm-inner" aria-live={rotating ? 'off' : 'polite'}>
          <div key={`copy-${slide.id}`} className="hm-copy" data-scene-enter={!firstImage}>
            <p className="hm-kicker">
              <Icon size={15} aria-hidden="true" />
              {slide.kicker}
            </p>
            <h1 id="hm-hero-title" className="hm-title">
              {slide.title}{slide.accent ? <> <em>{slide.accent}</em></> : null}
            </h1>
            <p className="hm-text">{slide.text}</p>
            <div className="hm-actions">
              <Link href={slide.href} prefetch={false} className="hm-cta">
                <ShoppingBasket size={18} aria-hidden="true" />
                {slide.action}
                <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
              {slide.secondaryLink && (
                <Link prefetch={false} href={slide.secondaryLink} className="hm-secondary">
                  {slide.secondaryText} <ArrowDown size={15} aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </div>

        {enabled && (
          <div className="hm-scene-controls" role="group" aria-label="Səhnəni dəyiş">
            <button type="button" aria-label="Əvvəlki səhnə" onClick={() => select(active - 1)}><ChevronLeft size={19} aria-hidden="true" /></button>
            <span aria-live={rotating ? 'off' : 'polite'} aria-atomic="true"><strong>{slide.name}</strong><small>{active + 1} / {sceneCount}</small></span>
            <button type="button" aria-label="Növbəti səhnə" onClick={() => select(active + 1)}><ChevronRight size={19} aria-hidden="true" /></button>
            {!reduced && <button type="button" aria-label={playingByPreference ? 'Avtomatik keçidi dayandır' : 'Avtomatik keçidi başlat'} onClick={() => setPlaying(!playingByPreference)}>
              {playingByPreference ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
            </button>}
          </div>
        )}
      </section>
  );
}
