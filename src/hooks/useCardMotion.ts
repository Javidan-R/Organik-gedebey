import { useCallback, useEffect, useRef, type PointerEvent } from 'react';

type Watch = (entry: IntersectionObserverEntry) => void;

function sharedObserver(options: IntersectionObserverInit) {
  const watchers = new Map<Element, Watch>();
  let io: IntersectionObserver | null = null;
  return (el: Element, watch: Watch) => {
    io ??= new IntersectionObserver(
      entries => entries.forEach(e => watchers.get(e.target)?.(e)),
      options,
    );
    watchers.set(el, watch);
    io.observe(el);
    return () => {
      watchers.delete(el);
      io?.unobserve(el);
    };
  };
}

const observeReveal = sharedObserver({ rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
const observeInView = sharedObserver({ rootMargin: '90px 0px 90px 0px', threshold: 0 });
const observeFocus = sharedObserver({ rootMargin: '-16% 0px -20% 0px', threshold: 0.25 });

// ── Bütün görünən kartlar üçün tək ortaq rAF scroll parallax mühərriki ──
const scrollTargets = new Set<HTMLElement>();
let scrollRaf = 0;
let scrollBound = false;

function updateScrollParallax() {
  scrollRaf = 0;
  const vh = window.innerHeight || 1;
  const center = vh * 0.5;

  scrollTargets.forEach(el => {
    const r = el.getBoundingClientRect();
    const raw = (center - (r.top + r.height * 0.5)) / (vh * 0.62);
    const p = Math.max(-1, Math.min(1, raw));
    el.style.setProperty('--scroll-p', p.toFixed(3));
    el.style.setProperty('--img-y', `${(p * -18).toFixed(1)}px`);
    el.style.setProperty('--badge-y', `${(p * 8).toFixed(1)}px`);
  });
}

function scheduleScrollUpdate() {
  if (!scrollRaf && scrollTargets.size > 0) {
    scrollRaf = window.requestAnimationFrame(updateScrollParallax);
  }
}

function registerScrollTarget(el: HTMLElement) {
  scrollTargets.add(el);
  if (!scrollBound) {
    window.addEventListener('scroll', scheduleScrollUpdate, { passive: true });
    window.addEventListener('resize', scheduleScrollUpdate, { passive: true });
    scrollBound = true;
  }
  scheduleScrollUpdate();

  return () => {
    scrollTargets.delete(el);
    if (scrollTargets.size === 0 && scrollBound) {
      window.removeEventListener('scroll', scheduleScrollUpdate);
      window.removeEventListener('resize', scheduleScrollUpdate);
      scrollBound = false;
      if (scrollRaf) {
        window.cancelAnimationFrame(scrollRaf);
        scrollRaf = 0;
      }
    }
  };
}

export function useCardMotion(enabled: boolean, tilt: boolean) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      !enabled ||
      !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let stopReveal: (() => void) | undefined;
    let stopScroll: (() => void) | undefined;

    if (el.getBoundingClientRect().top > window.innerHeight * 0.94) {
      el.dataset.reveal = 'pending';
      stopReveal = observeReveal(el, entry => {
        if (!entry.isIntersecting) return;
        el.dataset.reveal = 'in';
        stopReveal?.();
      });
    } else {
      el.dataset.reveal = 'in';
    }

    const stopInView = observeInView(el, entry => {
      el.toggleAttribute('data-inview', entry.isIntersecting);
      if (entry.isIntersecting) {
        stopScroll ??= registerScrollTarget(el);
      } else {
        stopScroll?.();
        stopScroll = undefined;
      }
    });

    const isTouch =
      window.matchMedia('(hover: none)').matches ||
      window.matchMedia('(max-width: 767px)').matches;

    const stopFocus = isTouch
      ? observeFocus(el, entry => {
          el.toggleAttribute('data-focus', entry.isIntersecting);
        })
      : undefined;

    return () => {
      stopReveal?.();
      stopInView();
      stopScroll?.();
      stopFocus?.();
      delete el.dataset.reveal;
      el.removeAttribute('data-inview');
      el.removeAttribute('data-focus');
      el.removeAttribute('data-hover');
      el.removeAttribute('data-pressing');
      el.style.removeProperty('--scroll-p');
      el.style.removeProperty('--img-y');
      el.style.removeProperty('--badge-y');
    };
  }, [enabled]);

  // Desktop: gücləndirilmiş 3D əyilmə + maqnit dartılma + qatlı əks-parallax + alt qat istiqaməti
  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (!tilt || e.pointerType !== 'mouse') return;
      const el = e.currentTarget;
      const r = el.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      const dx = x - 0.5;
      const dy = y - 0.5;

      el.style.setProperty('--rx', `${(-dy * 9).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${(dx * 10.5).toFixed(2)}deg`);
      el.style.setProperty('--tx', `${(dx * 6).toFixed(2)}px`);
      el.style.setProperty('--ty', `${(dy * 6 - 3).toFixed(2)}px`);
      el.style.setProperty('--px', `${(-dx * 16).toFixed(2)}px`);
      el.style.setProperty('--py', `${(-dy * 14).toFixed(2)}px`);
      // Alt qat (stacked deck) əks istiqamətdə açılır
      el.style.setProperty('--deck-x', `${(-dx * 12).toFixed(2)}px`);
      el.style.setProperty('--deck-y', `${(8 - dy * 6).toFixed(2)}px`);
      el.style.setProperty('--deck-r', `${(dx * 3.8).toFixed(2)}deg`);
      el.dataset.hover = '';
    },
    [tilt],
  );

  const onPointerLeave = useCallback((e: PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    ['--rx', '--ry', '--tx', '--ty', '--px', '--py', '--deck-x', '--deck-y', '--deck-r'].forEach(k =>
      el.style.removeProperty(k),
    );
    delete el.dataset.hover;
    delete el.dataset.pressing;
  }, []);

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (!enabled) return;
      e.currentTarget.dataset.pressing = '';
    },
    [enabled],
  );

  const onPointerUp = useCallback((e: PointerEvent<HTMLElement>) => {
    delete e.currentTarget.dataset.pressing;
  }, []);

  return {
    ref,
    onPointerMove,
    onPointerLeave,
    onPointerDown,
    onPointerUp,
    onPointerCancel: onPointerUp,
  };
}