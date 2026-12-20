import { useCallback, useEffect, useRef, useState } from 'react';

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
  const [isVisible, setIsVisible] = useState(false);
  const [entry, setEntry] = useState<IntersectionObserverEntry | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  const ref = useCallback((next: HTMLElement | null) => {
    setNode(prev => (prev === next ? prev : next));
  }, []);

  useEffect(() => {
    if (!node || typeof IntersectionObserver === 'undefined') return;

    observerRef.current?.disconnect();
    const observer = new IntersectionObserver(
      ([first]) => {
        if (!first) return;
        setEntry(first);
        if (first.isIntersecting) {
          setIsVisible(true);
          if (triggerOnce) observer.unobserve(node);
        } else if (!triggerOnce) {
          setIsVisible(false);
        }
      },
      { threshold, rootMargin }
    );
    observerRef.current = observer;
    observer.observe(node);

    return () => {
      observer.disconnect();
      if (observerRef.current === observer) observerRef.current = null;
    };
  }, [node, threshold, rootMargin, triggerOnce]);

  // Element dəyişəndə və ya triggerOnce=false + yenidən gizlənəndə state sıfırlanır
  useEffect(() => {
    if (node && !isVisible) setEntry(null);
  }, [node, isVisible]);

  return { ref, isVisible, entry };
}
