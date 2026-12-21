'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useInView } from '@/lib/motion';
import { productRegions } from '@/lib/commerce/regions';
import { storefrontMotionDuration } from '@/lib/storefront/appearance';
import type { HomeSettings } from '@/lib/public-settings';
import { useBelowBreakpoint } from '@/hooks/useIsMobile';
import { useMotionPreference } from '@/hooks/useMotionPreference';
import { getHomeScene, homeScenes } from '@/data/home-scenes';
import { HeroMarket } from './HeroMarket';
import { useHeroProducts } from './useHeroProducts';
import { HeroStage } from './HeroStage';

export function MarketingHeroSlider({ settings }: { settings: HomeSettings }) {
  const stage = useRef<HTMLElement>(null);
  const prefersReduced = useMotionPreference();
  const reduced = prefersReduced || storefrontMotionDuration(settings.animationSpeed) === 0;
  const mobile = useBelowBreakpoint(768);
  const visible = useInView(stage, { amount: 0.12 });
  const [playing, setPlaying] = useState<boolean>();
  const [selected, setSelected] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const enabled = settings.heroCarouselEnabled !== false;
  const playingByPreference = playing ?? (settings.heroCarouselAutoplay !== false);
  const interval = Math.max(5, Math.min(20, Number(settings.heroCarouselSeconds) || 8));
  const active = enabled ? selected : 0;
  const registry = useMemo(() => productRegions(settings.productRegions), [settings.productRegions]);
  const scenes = useMemo(() => homeScenes.map((_, index) => getHomeScene(index, settings, registry)), [settings, registry]);
  const slide = scenes[active];
  const rotating = enabled && playingByPreference && visible && !reduced && !hovered && (playing === true || !focused);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setSelected(index => (index + 1) % homeScenes.length);
    }, interval * 1000);
    return () => window.clearInterval(timer);
  }, [rotating, interval]);

  function select(index: number) {
    setPlaying(false);
    setSelected((index + homeScenes.length) % homeScenes.length);
  }

  const products = useHeroProducts(settings, slide, registry);

  return (
    <div className="hm-hero">
      <HeroStage stage={stage} slide={slide} active={active} sceneCount={scenes.length}
        enabled={enabled} mobile={mobile} reduced={reduced} visible={visible} rotating={rotating}
        playing={playing} playingByPreference={playingByPreference} setPlaying={setPlaying}
        setHovered={setHovered} setFocused={setFocused} select={select} />
      <div className="hm-atlas">
        <HeroMarket settings={settings} scenes={scenes} active={active} reduced={reduced}
          enabled={enabled} products={products} onSelect={select} onInteractionChange={setHovered} onFocusChange={setFocused} />
      </div>
    </div>
  );
}
