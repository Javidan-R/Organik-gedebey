'use client';

import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown, Gift, MapPin, ShoppingBasket, Sparkles } from 'lucide-react';
import Link from 'next/link';
import Image from '@/components/StorefrontImage';
import { useBaskets } from '@/hooks/useBaskets';
import { selectBasketIdeas } from '@/lib/commerce/basket-ideas';
import { formatAzeriMoney } from '@/lib/format-money';
import styles from './basket-ideas-catalog.module.css';

type BasketIdeasVariant = 'preview' | 'catalog' | 'builder' | 'cart';
type Idea = ReturnType<typeof selectBasketIdeas>[number];

const VARIANT_LABELS = {
  econom: 'Ekonom seçim',
  standard: 'Standart seçim',
  premium: 'Premium seçim',
} as const;

const TYPE_LABELS: Record<string, string> = {
  gence: 'Gəncə', gedebey: 'Gədəbəy', sheki: 'Şəki', lenkaran: 'Lənkəran', ramazan: 'Ramazan', custom: 'Xüsusi',
};

function BasketPhoto({ idea, thumbnail = false }: { idea: Idea; thumbnail?: boolean }) {
  if (idea.image) {
    return (
      <Image src={idea.image} alt={thumbnail ? '' : idea.alt} fallback="/placeholder.png" fill loading="lazy"
        sizes={thumbnail ? '72px' : '(max-width: 767px) 94vw, (max-width: 1279px) 57vw, 680px'} className={styles.image} />
    );
  }
  // Şəkilsiz səbətlər — zəngin gradient fallback (qırıq ikon əvəzinə)
  return (
    <span className={styles.fallback} aria-hidden="true">
      <span className={styles.fallbackRing} />
      <ShoppingBasket size={thumbnail ? 20 : 44} strokeWidth={1.4} />
      <span className={styles.fallbackGrain} />
    </span>
  );
}

function PriceTag({ idea, large = false }: { idea: Idea; large?: boolean }) {
  return (
    <span className={`${styles.price} ${large ? styles.priceLarge : ''}`}>
      <strong>{formatAzeriMoney(idea.price)}</strong>
      {idea.originalPrice != null && idea.originalPrice > idea.price && (
        <s>{formatAzeriMoney(idea.originalPrice)}</s>
      )}
    </span>
  );
}

function IdeaBadges({ idea }: { idea: Idea }) {
  return (
    <>
      {idea.discountPercent > 0 && (
        <span className={`${styles.badge} ${styles.badgeDeal}`}>−{idea.discountPercent}%</span>
      )}
      {idea.bestseller && (
        <span className={`${styles.badge} ${styles.badgeHit}`}><Sparkles size={11} aria-hidden="true" /> Çox seçilən</span>
      )}
      {idea.stock > 0 && idea.stock <= 5 && (
        <span className={`${styles.badge} ${styles.badgeStock}`}>Son {idea.stock} ədəd</span>
      )}
    </>
  );
}

function BasketIdeasSkeleton() {
  return (
    <div className={styles.skeleton} aria-hidden="true">
      <div className={styles.skelRail}>
        {[0, 1, 2].map(i => <span key={i} className={styles.skelTab} />)}
      </div>
      <div className={styles.skelExhibit}>
        <div className={styles.skelMedia} />
        <div className={styles.skelBody}>
          <span className={styles.skelLine} style={{ width: '38%' }} />
          <span className={styles.skelLine} style={{ width: '72%', height: '1.6em' }} />
          <span className={styles.skelLine} style={{ width: '55%' }} />
          <span className={styles.skelChips}>
            <i /><i /><i /><i />
          </span>
        </div>
      </div>
    </div>
  );
}

export function BasketIdeasCatalog({ variant = 'catalog', excludeIds = [] }: { variant?: BasketIdeasVariant; excludeIds?: readonly string[] }) {
  const id = useId();
  const catalog = useBaskets();
  const ideas = useMemo(() => selectBasketIdeas((catalog.data ?? []).filter(basket => !excludeIds.includes(basket.id)), variant === 'cart' ? 1 : 4), [catalog.data, excludeIds, variant]);
  const [selected, setSelected] = useState<string>();
  const tabs = useRef<HTMLDivElement>(null);
  const active = ideas.find(idea => idea.id === selected) ?? ideas[0];
  const title = variant === 'cart' ? 'Hazır səbət' : 'Kənd süfrəsi üçün səbət ideyaları';

  if (catalog.isPending) {
    if (variant === 'preview' || variant === 'cart') return null; // ana səhifədə skeleton layout-u pozmasın
    return (
      <section aria-busy="true" aria-labelledby={id} className={styles.section} data-placement={variant}>
        <header className={styles.header}>
          <div className={styles.headerText}>
            <p className={styles.eyebrow}><Gift size={13} aria-hidden="true" /> Hazır süfrə kompozisiyaları</p>
            <h2 id={id} className={styles.title}>{title}</h2>
            <p className={styles.subtitle}>Hazır səbətlərin real tərkibinə baxın və süfrənizə uyğun olanı seçin.</p>
          </div>
        </header>
        <BasketIdeasSkeleton />
      </section>
    );
  }
  if (!active && variant !== 'catalog' && !catalog.isError) return null;

  function navigateIdeas(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? ideas.length - 1 : (index + step + ideas.length) % ideas.length;
    setSelected(ideas[next].id);
    const rail = tabs.current;
    const button = rail?.querySelectorAll('button')[next];
    if (!rail || !button) return;
    button.focus({ preventScroll: true });
    const frame = rail.getBoundingClientRect();
    const target = button.getBoundingClientRect();
    if (target.left < frame.left) rail.scrollLeft += target.left - frame.left;
    if (target.right > frame.right) rail.scrollLeft += target.right - frame.right;
  }

  const content = (
    <>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <p className={styles.eyebrow}><Gift size={13} aria-hidden="true" /> Hazır süfrə kompozisiyaları</p>
          <h2 id={id} className={styles.title}>{title}</h2>
          <p className={styles.subtitle}>Hazır səbətlərin real tərkibinə baxın və süfrənizə uyğun olanı seçin.</p>
        </div>
        {variant === 'catalog' && ideas.length > 0 && (
          <Link href="/baskets#hazir-sebetler" className={styles.allLink}>
            Bütün səbətlər <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        )}
      </header>

      {active ? (
        <div className={styles.collection}>
          {ideas.length > 1 && (
            <div className={styles.rail} ref={tabs} role="tablist" aria-label="Hazır səbəti seçin">
              {ideas.map((idea, index) => (
                <button key={idea.id} type="button" role="tab" id={`${id}-tab-${idea.id}`}
                  aria-selected={active.id === idea.id} aria-controls={`${id}-panel`} tabIndex={active.id === idea.id ? 0 : -1}
                  className={styles.tab} onClick={() => setSelected(idea.id)} onKeyDown={event => navigateIdeas(event, index)}>
                  <span className={styles.thumb}><BasketPhoto idea={idea} thumbnail /></span>
                  <span className={styles.tabText}>
                    <span className={styles.tabTitle}>{idea.title}</span>
                    <PriceTag idea={idea} />
                  </span>
                </button>
              ))}
            </div>
          )}

          <article id={`${id}-panel`} className={styles.exhibit} role={ideas.length > 1 ? 'tabpanel' : undefined}
            aria-labelledby={ideas.length > 1 ? `${id}-tab-${active.id}` : undefined}
            tabIndex={ideas.length > 1 ? 0 : undefined}>
            <div className={styles.media}>
              <div className={styles.mediaFrame} key={active.image || active.id}>
                <BasketPhoto idea={active} />
              </div>
              <div className={styles.mediaBadges}><IdeaBadges idea={active} /></div>
            </div>

            <div className={styles.body}>
              <p className="sr-only" aria-live="polite">{active.title}</p>
              <div className={styles.story} key={active.id}>
                {active.tagline && <p className={styles.tagline}>{active.tagline}</p>}
                <h3 className={styles.name}>{active.title}</h3>
                <div className={styles.meta}>
                  {active.origin && <span><MapPin size={12} aria-hidden="true" /> {active.origin}</span>}
                  {active.type && TYPE_LABELS[active.type] && <span>{TYPE_LABELS[active.type]}</span>}
                  <span className={styles.variantMark}>{VARIANT_LABELS[active.variant]}</span>
                </div>
                {!!active.contents.length && (
                  <div className={styles.contentsPanel}>
                    <p className={styles.contentsLabel}>Səbətin içində</p>
                    <ul className={styles.contents} aria-label="Səbətin tərkibi">
                      {active.contents.map(item => <li key={item}>{item}</li>)}
                    </ul>
                    {active.moreContents > 0 && (
                      <p className={styles.moreContents}>Tərkibdə daha {active.moreContents} məhsul seçimi var</p>
                    )}
                  </div>
                )}
              </div>

              <div className={styles.offer}>
                <PriceTag idea={active} large />
                <div className={styles.actions}>
                  <Link href={active.href} className="storefront-buy-button inline-flex min-h-11 items-center gap-2 px-5 text-sm font-semibold">
                    Tərkibə bax <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  {variant !== 'builder' && variant !== 'cart' && (
                    <Link href="/baskets/build" className={styles.secondary}>
                      Öz səbətimi <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </article>
        </div>
      ) : (
        <div role="status" className={styles.empty}>
          <span className={styles.emptyIcon}><ShoppingBasket size={26} aria-hidden="true" /></span>
          <div>
            <p className={styles.emptyTitle}>
              {catalog.isError ? 'Səbətlər yüklənmədi.' : 'Hazırda stokda hazır səbət yoxdur.'}
            </p>
            <p className={styles.emptyText}>
              {catalog.isError ? 'Bağlantını yoxlayıb yenidən cəhd edin.' : 'Öz seçimlərinizlə unikal səbət yığışdıra bilərsiniz.'}
            </p>
          </div>
          {catalog.isError
            ? <button type="button" className={styles.emptyCta} onClick={() => void catalog.refetch()}>Yenidən yoxla</button>
            : <Link href="/baskets/build" className={styles.emptyCta}>Öz səbətimi hazırlayım <ArrowRight size={15} aria-hidden="true" /></Link>}
        </div>
      )}
    </>
  );

  if (variant === 'builder') {
    return (
      <details className={`${styles.section} ${styles.builder}`}>
        <summary className={styles.summary}><Gift size={17} aria-hidden="true" /> Hazır səbətlərin tərkibinə bax <ChevronDown size={16} aria-hidden="true" /></summary>
        {content}
      </details>
    );
  }
  return <section id={variant === 'catalog' ? 'basket-ideas' : undefined} aria-labelledby={id} data-placement={variant} className={styles.section}>{content}</section>;
}
