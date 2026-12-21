import { useCallback, useEffect, useState } from 'react';

interface UseIntersectionObserverProps {
  threshold?: number;
  rootMargin?: string;
  triggerOnce?: boolean;
}

interface IntersectionResult {
  /** Elementə birbaşa bağlayın: <div ref={ref} /> — element dəyişəndə observer avtomatik yenilənir */
  ref: (node: HTMLElement | null) => void;
  isVisible: boolean;
  entry: IntersectionObserverEntry | null;
}

/**
 * IntersectionObserver hook — callback-ref əsaslı.
 * Köhnə versiya ref.current-ı yalnız mount-da oxuyurdu; şərti render-də
 * element dəyişəndə köhnə node-a baxırdı. İndi element hər dəyişəndə
 * observer təmiz qurulur.
 */
export function useIntersectionObserver({
  threshold = 0.1,
  rootMargin = '0px',
  triggerOnce = true,
}: UseIntersectionObserverProps = {}): IntersectionResult {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [entry, setEntry] = useState<IntersectionObserverEntry | null>(null);

  const ref = useCallback((next: HTMLElement | null) => {
    setNode(prev => (prev === next ? prev : next));
  }, []);

  useEffect(() => {
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([first]) => {
        if (!first) return;
        setEntry(first.isIntersecting ? first : null);
        if (first.isIntersecting && triggerOnce) observer.unobserve(node);
      },
      { threshold, rootMargin }
    );
    observer.observe(node);

    return () => observer.disconnect();
  }, [node, threshold, rootMargin, triggerOnce]);

  const currentEntry = entry?.target === node ? entry : null;
  return { ref, isVisible: currentEntry?.isIntersecting ?? false, entry: currentEntry };
}
