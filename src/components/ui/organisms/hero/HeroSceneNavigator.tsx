import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { useEffect, useRef } from 'react';
import Image from '@/components/StorefrontImage';
import { editorialSceneIds } from '@/data/home-scenes';
import type { HeroScene } from './types';
import styles from './hero-market.module.css';

type Props = {
  scenes: readonly HeroScene[];
  active: number;
  reduced: boolean;
  onSelect: (index: number) => void;
};

export function HeroSceneNavigator({ scenes, active, reduced, onSelect }: Props) {
  const boundary = editorialSceneIds.length;
  const regions = active >= boundary;
  const offset = regions ? boundary : 0;
  const items = regions ? scenes.slice(boundary) : scenes.slice(0, boundary);
  const rail = useRef<HTMLOListElement>(null);
  const lastSelection = useRef({ landscape: 0, region: boundary });
  const activeInGroup = active - offset;

  function changeGroup(nextIsRegion: boolean) {
    if (regions === nextIsRegion) return;
    lastSelection.current[regions ? 'region' : 'landscape'] = active;
    onSelect(lastSelection.current[nextIsRegion ? 'region' : 'landscape']);
  }

  function adjacent(index: number, step: number) {
    return (index + step + items.length) % items.length;
  }

  useEffect(() => {
    const container = rail.current;
    const current = container?.querySelector('[aria-pressed="true"]');
    if (!container || !current) return;
    const frame = container.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.left < frame.left || item.right > frame.right) {
      container.scrollBy({ left: item.left - frame.left - (frame.width - item.width) / 2, behavior: reduced ? 'instant' : 'smooth' });
    }
  }, [active, reduced]);

  const progress = scenes.length ? ((active + 1) / scenes.length) * 100 : 0;

  return (
    <div className={styles.navigator}>
      <div className={styles.navigatorTools}>
        <div className={styles.modes} role="group" aria-label="Yaylaq bazarına baxış">
          <button type="button" aria-pressed={!regions} onClick={() => changeGroup(false)}>
            Yaylaq həyatı
          </button>
          <button type="button" aria-pressed={regions} onClick={() => changeGroup(true)}>
            Bölgədən al
          </button>
        </div>
        <div className={styles.arrows} role="group" aria-label="Siyahıda hərəkət">
          <button type="button" onClick={() => onSelect(offset + adjacent(activeInGroup, -1))} aria-label="Əvvəlki seçim"><ChevronLeft size={17} aria-hidden="true" /></button>
          <button type="button" onClick={() => onSelect(offset + adjacent(activeInGroup, 1))} aria-label="Növbəti seçim"><ChevronRight size={17} aria-hidden="true" /></button>
        </div>
      </div>

      <ol ref={rail} className={styles.rail} aria-label={regions ? 'Məhsul bölgələri' : 'Yaylaq səhnələri'}
        onKeyDown={event => {
          const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
          if (!direction && event.key !== 'Home' && event.key !== 'End') return;
          event.preventDefault();
          const buttons = Array.from(rail.current?.querySelectorAll('button') ?? []);
          const focused = buttons.findIndex(button => button === event.target);
          const index = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
            : adjacent(focused < 0 ? activeInGroup : focused, direction);
          onSelect(offset + index);
          buttons[index]?.focus({ preventScroll: true });
        }}>
        {items.map((scene, index) => (
          <li key={scene.id}>
            <button type="button" aria-pressed={active === offset + index} onClick={() => onSelect(offset + index)}>
              <span className={styles.thumb}>
                <Image src={scene.image} fallback={'fallbackImage' in scene ? scene.fallbackImage : scene.image} alt="" fill sizes="64px" />
              </span>
              <span className={styles.sceneName}>{scene.name}</span>
              {regions && <MapPin size={13} aria-hidden="true" className={styles.scenePin} />}
            </button>
          </li>
        ))}
      </ol>

      <div className={styles.progressWrap} aria-hidden="true">
        <div className={styles.progressTrack}>
          <div className={styles.progressFill} style={{ transform: `scaleX(${progress / 100})` }} />
        </div>
        <span className={styles.progressLabel}>{active + 1} / {scenes.length}</span>
      </div>
    </div>
  );
}
