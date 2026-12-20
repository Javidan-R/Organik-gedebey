'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface ConfettiPiece {
  id: number;
  x: number;
  color: string;
  emoji: string;
}

const CONFETTI_EMOJIS = ['🎉', '🌾', '🧺', '⭐', '🍯', '✨', '🎊', '🌸'];
const CONFETTI_COLORS = ['#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
const CONFETTI_COUNT = 35;
const CONFETTI_LIFETIME_MS = 3500;

/**
 * Sadə emoji-konfeti sistemi. `fire()` çağırıldıqda burst yaradır;
 * unmount-da təmizlənir, ardıcıl çağırışlarda köhnə parçalar itmir.
 */
export function useConfetti(durationMs = CONFETTI_LIFETIME_MS) {
  const [pieces, setPieces] = useState<ConfettiPiece[]>([]);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fire = useCallback(() => {
    const batch: ConfettiPiece[] = Array.from({ length: CONFETTI_COUNT }, (_, i) => ({
      id: Date.now() + i + Math.floor(Math.random() * 1000),
      x: Math.random() * 100,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      emoji: CONFETTI_EMOJIS[Math.floor(Math.random() * CONFETTI_EMOJIS.length)],
    }));
    setPieces((prev) => [...prev.slice(-CONFETTI_COUNT * 2), ...batch]);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setPieces((prev) => prev.filter((p) => !batch.some((b) => b.id === p.id)));
      timeoutRef.current = null;
    }, durationMs);
  }, [durationMs]);

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  return { pieces, fire };
}
