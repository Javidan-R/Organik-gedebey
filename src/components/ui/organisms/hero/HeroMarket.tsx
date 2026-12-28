import { ArrowUpRight, Compass, MapPin, ShoppingBasket, Sparkles } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import Image from '@/components/StorefrontImage';
import type { HomeSettings } from '@/lib/public-settings';
import { HeroProducts } from './HeroProducts';
import { HeroSceneNavigator } from './HeroSceneNavigator';
import { sceneCatalogHref, type HeroScene } from './types';
import type { useHeroProducts } from './useHeroProducts';
import styles from './hero-market.module.css';

export function HeroMarket({ settings, scenes, active, reduced, enabled, products, onSelect, onInteractionChange, onFocusChange }: {
  settings: HomeSettings;
  scenes: readonly HeroScene[];
  active: number;
  reduced: boolean;
  enabled: boolean;
  products: ReturnType<typeof useHeroProducts>;
  onSelect: (index: number) => void;
  onInteractionChange: (active: boolean) => void;
  onFocusChange: (active: boolean) => void;
}) {
  const scene = scenes[active];
  if (!scene) return null;
  const href = sceneCatalogHref(scene);
  if (!enabled && !products.spotlightEnabled && !products.shelfEnabled) return null;

  const sceneNumber = String(active + 1).padStart(2, '0');
  const totalScenes = String(scenes.length).padStart(2, '0');

  return (
    <section className={styles.market} aria-labelledby="home-market-title"
      onPointerEnter={event => { if (event.pointerType === 'mouse') onInteractionChange(true); }}
      onPointerLeave={event => { if (event.pointerType === 'mouse') onInteractionChange(false); }}
      onFocus={() => onFocusChange(true)}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) onFocusChange(false); }}>

      <header className={styles.header}>
        <div className={styles.headerCopy}>
          <p className={styles.eyebrow}>
            <Sparkles size={13} aria-hidden="true" /> Canlı bazar
          </p>
          <h2 id="home-market-title">{settings.heroMarketTitle?.trim() || 'Yaylaq bazarı'}</h2>
          <p>{settings.heroMarketDescription?.trim() || 'Bölgəni seçin, süfrəniz üçün məhsulları kəşf edin.'}</p>
        </div>
        <div className={styles.headerAside}>
          <span className={styles.sceneBadge} aria-hidden="true">
            <b>{sceneNumber}</b><i>/</i>{totalScenes}
          </span>
          <Link className={styles.catalog} href="/products" prefetch={false}>
            <ShoppingBasket size={18} aria-hidden="true" /> Bütün məhsullar <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>

      {enabled && (
        <HeroSceneNavigator scenes={scenes} active={active} reduced={reduced}
          onSelect={onSelect} />
      )}

      <div className={styles.spread} data-products={products.spotlightEnabled || products.shelfEnabled}>
        <div key={`scene-${scene.id}`} className={styles.feature} data-market-reveal
          style={{ '--scene-position': scene.position || 'center' } as CSSProperties}>
          <div className={styles.featureMedia}><Image className={styles.featureImg} src={scene.image} fallback={'fallbackImage' in scene ? scene.fallbackImage : scene.image}
            alt="" fill sizes="(min-width: 1280px) 1200px, 95vw" /></div>
          <div className={styles.featureShade} aria-hidden="true" />
          <div className={styles.featureCopy}>
            <p className={styles.kicker}>
              {scene.regionId ? <MapPin size={14} aria-hidden="true" /> : <Compass size={14} aria-hidden="true" />}
              {scene.regionId ? "Bölgədən süfrənizə" : "Yaylaq seçimi"}
            </p>
            <h3>{scene.name}</h3>
            <p className={styles.story}>{scene.regionId ? "Mənşəyinə görə seçin, sevdiyiniz dadları səbətinizə əlavə edin." : scene.text}</p>
            <div className={styles.actions}>
              <Link href={href} prefetch={false} className={styles.featureLink}>
                {scene.regionId ? 'Bölgənin kataloqu' : 'Məhsullara bax'}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>

            </div>
          </div>
        </div>
        <HeroProducts key={`products-${scene.id}`} scene={scene} products={products} shelfTitle={settings.heroSliderTitle} />
      </div>
    </section>
  );
}