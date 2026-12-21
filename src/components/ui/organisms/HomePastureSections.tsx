'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, useInView } from '@/lib/motion';
import { useMotionPreference } from '@/hooks/useMotionPreference';
import { ArrowLeft, ArrowRight, ArrowUpRight, HandHeart, Leaf, Pause, Play, Sprout, Sun } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { requestJson } from '@/lib/api/client';
import './home-pasture-sections.css';

const values = [
  { title: 'Təbii', text: 'Bal, süd və bağ nemətlərini dadına və mənşəyinə görə seçin.', icon: Leaf },
  { title: 'Təzə', text: 'Kataloqda günün yeni gələn məhsullarına baxın.', icon: Sun },
  { title: 'Əl işi', text: 'Kənd mətbəxinin ənənəvi üsulları ilə hazırlanan dadları kəşf edin.', icon: HandHeart },
  { title: 'Ekoloji seçim', text: 'Mövsümə uyğun alışla süfrənizi planlaşdırın.', icon: Sprout },
];

export function HomeValues() {
  const reduced = useMotionPreference();
  return (
    <section id="yaylaq-values" className="pasture-values" aria-labelledby="pasture-values-title">
      <h2 id="pasture-values-title">Dəyərlərimiz</h2>
      <ul>
        {values.map(({ title, text, icon: Icon }, index) => (
          <motion.li key={title} initial={reduced ? false : { y: 12 }} whileInView={{ y: 0 }}
            transition={{ duration: reduced ? 0 : .44, delay: reduced ? 0 : index * .06, ease: 'easeOut' }} viewport={{ once: true }}>
            <Icon size={24} aria-hidden="true" /><h3>{title}</h3><p>{text}</p>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}

type Testimonial = { name: string; role?: string; text: string; rating?: number };
type Review = { id: string; author: string; basketName: string; comment: string | null; rating: number };

export function HomeTestimonials({ items }: { items?: Testimonial[] }) {
  const section = useRef<HTMLElement>(null);
  const visible = useInView(section, { amount: .4 });
  const reduced = useMotionPreference();
  const [current, setCurrent] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const configured = items?.filter(item => item.name?.trim() && item.text?.trim()).slice(0, 6) ?? [];
  const reviews = useQuery({
    queryKey: ['storefront', 'approved-reviews'],
    queryFn: ({ signal }) => requestJson<{ reviews: Review[] }>('/api/storefront/reviews', { signal }),
    enabled: !configured.length && visible,
    retry: false,
    staleTime: 60_000,
  });
  const testimonials = configured.length ? configured : (reviews.data?.reviews ?? []).flatMap(review => review.comment?.trim()
    ? [{ name: review.author, role: review.basketName, text: review.comment, rating: review.rating }] : []);
  const count = testimonials.length;
  const running = visible && !paused && !hovered && !focused && !reduced && count > 1;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setCurrent(index => (index + 1) % count);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [count, running]);

  const move = (step: number) => {
    setPaused(true);
    setCurrent(index => (index + step + count) % count);
  };
  const index = count ? current % count : 0;
  const item = testimonials[index];

  return (
    <section ref={section} className="pasture-testimonials" aria-labelledby="pasture-testimonials-title"
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => setFocused(true)}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
      <header><h2 id="pasture-testimonials-title">Süfrələrdən gələn rəylər</h2>
        {count > 1 && <div className="pasture-review-controls">
          <button type="button" aria-label="Əvvəlki rəy" onClick={() => move(-1)}><ArrowLeft size={18} /></button>
          {!reduced && <button type="button" aria-label={paused ? 'Rəylərin avtomatik keçidini başlat' : 'Rəylərin avtomatik keçidini dayandır'}
            onClick={() => setPaused(value => !value)}>{paused ? <Play size={16} /> : <Pause size={16} />}</button>}
          <button type="button" aria-label="Növbəti rəy" onClick={() => move(1)}><ArrowRight size={18} /></button>
        </div>}
      </header>
      <div aria-live={running ? 'off' : 'polite'}>
        {item ? <AnimatePresence initial={false} mode="wait">
          <motion.figure key={index} initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: reduced ? 0 : .32, ease: 'easeOut' }}>
            <blockquote>{item.text}</blockquote>
            <figcaption>{item.name}{item.role && <span> · {item.role}</span>}</figcaption>
          </motion.figure>
        </AnimatePresence> : <p>{reviews.isPending ? 'Rəylər yüklənir…' : reviews.isError ? 'Rəylər hazırda əlçatan deyil.' : 'Hazırda dərc edilmiş rəy yoxdur.'}</p>}
      </div>
    </section>
  );
}

export function HomePastureCallToAction() {
  const reduced = useMotionPreference();
  return (
    <section className="pasture-closing" aria-labelledby="pasture-closing-title">
      <Image src="/images/home/yaylaq-sufre.jpg" alt="" fill sizes="(max-width: 1280px) 100vw, 1200px" />
      <motion.div initial={reduced ? false : { y: 12 }} whileInView={{ y: 0 }}
        transition={{ duration: reduced ? 0 : .46, ease: 'easeOut' }} viewport={{ once: true }}>
        <h2 id="pasture-closing-title">Təbiətin dadını sınayın</h2>
        <Link href="/products">Məhsullara bax <ArrowUpRight size={18} aria-hidden="true" /></Link>
      </motion.div>
    </section>
  );
}
