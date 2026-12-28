'use client';

import { useEffect, useRef, useState } from 'react';
import Image from '@/components/StorefrontImage';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, MapPin, Pause, Play, RotateCcw, X, ShoppingCart, CheckCircle2 } from 'lucide-react';
import type { Product } from '@/types/products';
import { getFirstImageUrl, formatCurrency } from '@/utils/product';
import { productDisplayPrice } from '@/lib/calc';
import { useApp } from '@/lib/store';
import { productOffer } from '@/lib/commerce/product-offer';
import { showCartAddition } from '@/lib/commerce/cart-feedback';

const STORY_SECONDS = 5;
interface Props { open: boolean; initialIndex?: number; onClose: () => void; items: Product[] }

export function FreshTodayStoryModal({ open, initialIndex = 0, onClose, items }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [story, setStory] = useState({ index: initialIndex, seconds: STORY_SECONDS });
  const [paused, setPaused] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [addingToCart, setAddingToCart] = useState(false);
  const [addedToCart, setAddedToCart] = useState(false);
  const addToCart = useApp(s => s.addToCart);
  const count = items.length;
  const index = count ? story.index % count : 0;
  const product = items[index];
  const hasStories = count > 0;
  const finished = story.seconds === 0;
  const offer = product ? productOffer(product) : null;
  const isOutOfStock = !offer?.available;

  useEffect(() => {
    const node = dialog.current;
    if (!open || !hasStories || !node) return;
    const previousOverflow = document.body.style.overflow;
    node.showModal();
    document.body.style.overflow = 'hidden';
    return () => { node.close(); document.body.style.overflow = previousOverflow; };
  }, [open, hasStories]);

  useEffect(() => {
    if (!open || paused || count < 2 || finished) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setStory(current => {
        if (current.seconds === 0) return current;
        if (current.seconds > 1) return { ...current, seconds: current.seconds - 1 };
        if (current.index % count === count - 1) return { ...current, seconds: 0 };
        return { index: (current.index + 1) % count, seconds: STORY_SECONDS };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, paused, count, story.index, finished]);

  useEffect(() => {
    setAddedToCart(false);
  }, [index]);

  if (!product) return null;

  function move(step: number) {
    setStory(current => ({ index: (current.index + step + count) % count, seconds: STORY_SECONDS }));
  }

  function togglePlayback() {
    if (story.seconds === 0) {
      setStory({ index: 0, seconds: STORY_SECONDS });
      setPaused(false);
    } else setPaused(value => !value);
  }

  const handleAddToCart = () => {
    if (isOutOfStock || addingToCart || !addToCart) return;
    setAddingToCart(true);
    try {
      const requested = Math.min(1, offer?.stock || 0);
      const added = addToCart(product.id, offer?.variant?.id, requested, product) ?? requested;
      showCartAddition(product.name, offer?.variant?.name, added, requested, true);
      setAddedToCart(added > 0);
      if (added < 1) return;
      setTimeout(() => setAddedToCart(false), 2000);
    } finally { setAddingToCart(false); }
  };

  const playbackLabel = story.seconds === 0 ? 'Hekayələri təkrar başlat' : paused ? 'Davam et' : 'Dayandır';
  const PlaybackIcon = story.seconds === 0 ? RotateCcw : paused ? Play : Pause;

  return (
    <dialog ref={dialog} className="home-story-dialog" aria-labelledby="home-story-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={event => {
        if (count < 2 || !['ArrowRight', 'ArrowLeft'].includes(event.key)) return;
        event.preventDefault();
        move(event.key === 'ArrowRight' ? 1 : -1);
      }}>
      <div className="home-story-dialog-inner touch-pan-y"
        onTouchStart={event => {
          const point = event.touches[0];
          touch.current = point ? { x: point.clientX, y: point.clientY } : null;
        }}
        onTouchCancel={() => { touch.current = null; }}
        onTouchEnd={event => {
          const start = touch.current;
          touch.current = null;
          const end = event.changedTouches[0];
          if (!start || !end || count < 2) return;
          const dx = end.clientX - start.x;
          const dy = end.clientY - start.y;
          if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.25) move(dx < 0 ? 1 : -1);
        }}>
        <Image key={product.id} src={getFirstImageUrl(product)} alt={product.name} fill
          loading="eager" sizes="(max-width: 480px) 90vw, 420px" className="home-story-image object-cover" />
        <div className="home-story-shade" />
        <div className="home-story-dialog-top">
          <span><MapPin size={15} aria-hidden="true" />{product.originRegion || 'Yaylaq'}</span>
          <div className="home-story-playback">
            {count > 1 && <>
              <span className="home-story-seconds" aria-hidden="true">{story.seconds} san</span>
              <button type="button" onClick={togglePlayback} aria-label={playbackLabel}><PlaybackIcon size={17} aria-hidden="true" /></button>
            </>}
            <button type="button" autoFocus onClick={onClose} aria-label="Hekayəni bağla"><X size={21} aria-hidden="true" /></button>
          </div>
        </div>
        <div className="home-story-progress" aria-hidden="true">
          {items.map((item, position) => {
            const progress = position < index ? 1 : position > index ? 0 : (STORY_SECONDS - story.seconds) / STORY_SECONDS;
            return <span key={item.id}><i style={{ transform: `scaleX(${progress})` }} /></span>;
          })}
        </div>
        {count > 1 && <div className="home-story-arrows">
          <button type="button" onClick={() => move(-1)} aria-label="Əvvəlki hekayə"><ChevronLeft size={24} aria-hidden="true" /></button>
          <button type="button" onClick={() => move(1)} aria-label="Növbəti hekayə"><ChevronRight size={24} aria-hidden="true" /></button>
        </div>}
        <div className="home-story-dialog-bottom">
          <span className="home-pill">Kənddən yeni gələnlər · {index + 1}/{count}</span>
          <h2 id="home-story-title">{product.name}</h2>
          <p>{product.shortDescription || product.description}</p>
          <strong>{formatCurrency(productDisplayPrice(product))}</strong>
          <div className="home-story-actions">
            <Link href={`/products/${product.slug || product.id}`} className="home-story-view-btn">Məhsula bax <ArrowRight size={18} aria-hidden="true" /></Link>
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={isOutOfStock || addingToCart}
              className={`home-story-cart-btn ${addedToCart ? 'added' : ''}`}
            >
              {addingToCart ? (
                <span className="home-story-spinner" />
              ) : addedToCart ? (
                <>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  Əlavə olundu
                </>
              ) : (
                <>
                  <ShoppingCart size={18} aria-hidden="true" />
                  Səbətə at
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
