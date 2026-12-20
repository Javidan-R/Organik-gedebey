'use client';

import { useId, useRef } from 'react';
import Image from '@/components/StorefrontImage';
import Link from 'next/link';
import { ArrowUpRight, ChevronLeft, ChevronRight, Leaf, MapPin, Play } from 'lucide-react';
import { InstagramStoryRing } from './InstagramStoryRing';
import styles from './fresh-arrivals.module.css';

export interface FreshStoryItem {
  id: string; productName?: string; title?: string; farmName?: string; farmerInitials?: string;
  farmerColor?: string; region?: string; category?: string; hoursAgo?: number; availableToday?: boolean;
  stockLeft?: number; imageEmoji?: string; imageSrc?: string; image?: string; description?: string;
  pricePerUnit?: string; soldToday?: number; isNew?: boolean; isBestSeller?: boolean; rating?: number; viewed?: boolean;
}

interface Props {
  stories?: FreshStoryItem[];
  title?: string;
  showCatalogLink?: boolean;
  onOpenStory?: (index: number) => void;
  onStoryClick?: (story: FreshStoryItem, index: number) => void;
}

/** Tək "story" kartı — Instagram halqası + foto + meta. Müstəqil istifadə oluna bilər. */
export function FreshStoryCard({ story, onClick, priority = false }: {
  story: FreshStoryItem;
  onClick?: () => void;
  priority?: boolean;
}) {
  const name = story.productName || story.title;
  const source = story.imageSrc || story.image;
  const region = story.region || story.farmName;
  return (
    <button type="button" className={styles.card} data-viewed={story.viewed} aria-haspopup="dialog"
      onClick={onClick} aria-label={`${name} · yaxından bax`}>
      <InstagramStoryRing viewed={Boolean(story.viewed)} radius={16} className="w-full">
        <span className={styles.photo}>
          {source ? (
            <Image src={source} alt="" fill sizes="(max-width: 600px) 160px, 240px" className="object-cover" priority={priority} />
          ) : (
            <span className="grid h-full w-full place-items-center text-[#133c2c]/50">
              <Leaf size={34} aria-hidden="true" />
            </span>
          )}
          <span className={styles.play}><Play size={16} fill="currentColor" aria-hidden="true" /></span>
          {story.isBestSeller && <span className={styles.bestSeller}>Hit</span>}
        </span>
      </InstagramStoryRing>
      <span className={styles.copy}>
        {region && <span className={styles.region}><MapPin size={13} aria-hidden="true" />{region}</span>}
        <strong>{name}</strong>
        {story.pricePerUnit && <span className={styles.price}>{story.pricePerUnit}</span>}
        {story.hoursAgo != null && story.hoursAgo <= 24 && (
          <span className={styles.freshTag}>{story.hoursAgo === 0 ? 'Bu gün' : `${story.hoursAgo} saat əvvəl`}</span>
        )}
      </span>
    </button>
  );
}

export function FreshTodayStoryBar({ stories = [], title = 'Kənddən yeni gələnlər', showCatalogLink = true, onOpenStory, onStoryClick }: Props) {
  const id = useId();
  const rail = useRef<HTMLUListElement>(null);
  if (!stories.length) return null;

  function move(direction: number) {
    const list = rail.current;
    if (!list) return;
    list.scrollBy({
      left: direction * list.clientWidth * .85,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  return (
    <section className={styles.section} aria-labelledby={id}>
      <header className={styles.heading}>
        <div>
          <h2 id={id} className="ui-section-title text-ui-ink">{title}</h2>
          <p className="ui-section-intro mt-2">{stories.length} yeni məhsul. Şəklə toxunub yaxından baxın.</p>
        </div>
        <div className={styles.controls}>
          {showCatalogLink && <Link href="/fresh-today" className="storefront-buy-button inline-flex items-center gap-2 px-4 text-sm font-bold">
            Bu gün gələnlər <ArrowUpRight size={16} aria-hidden="true" />
          </Link>}
          {stories.length > 1 && (
            <div className="flex gap-1" role="group" aria-label="Yeni məhsullar arasında keçid">
              <button type="button" className="ui-icon-button" aria-label="Əvvəlki məhsullar" onClick={() => move(-1)}><ChevronLeft size={19} aria-hidden="true" /></button>
              <button type="button" className="ui-icon-button" aria-label="Növbəti məhsullar" onClick={() => move(1)}><ChevronRight size={19} aria-hidden="true" /></button>
            </div>
          )}
        </div>
      </header>
      <ul id={`${id}-rail`} className={styles.rail} ref={rail}>
        {stories.map((story, index) => (
          <li key={story.id} style={{ '--fc-i': Math.min(index, 8) } as React.CSSProperties}>
            <FreshStoryCard story={story} priority={index < 3}
              onClick={() => { onOpenStory?.(index); onStoryClick?.(story, index); }} />
          </li>
        ))}
      </ul>
    </section>
  );
}
