/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/refs -- animasiya engine-i: dinamik dəyərlər + lazy-init ref pattern (framer-motion ilə eyni) */
// src/lib/motion/presence.tsx
// AnimatePresence — çıxan elementlərin exit animasiyasını bitirməsini gözləyir.
// Sadələşdirilmiş API: mode='sync' dəstəklənir (wait/popLayout sync kimi işləyir).

'use client';

import React, {
  Children,
  ReactElement,
  ReactNode,
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';
import { PresenceContext, PresenceInitialContext, PresenceScope } from './context';

export interface AnimatePresenceProps {
  children?: ReactNode;
  /** ilk mount-da enter animasiyasını söndür (defolt: true) */
  initial?: boolean;
  /** 'sync' | 'wait' | 'popLayout' — hazırda hamısı sync işləyir */
  mode?: 'sync' | 'wait' | 'popLayout';
  /** exiting element bitəndə (test üçün) */
  onExitComplete?: () => void;
}

const PRESENT_SCOPE: PresenceScope = {
  isPresent: true,
  register: () => {},
  childDone: () => {},
};

function PresenceExitScope({
  children,
  onDone,
}: {
  children: ReactNode;
  onDone: () => void;
}) {
  const pendingRef = useRef(0);
  const settledRef = useRef(false);

  const finish = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    onDone();
  }, [onDone]);

  const scope = useMemo<PresenceScope>(
    () => ({
      isPresent: false,
      register: () => {
        pendingRef.current += 1;
      },
      childDone: () => {
        pendingRef.current = Math.max(0, pendingRef.current - 1);
        if (pendingRef.current === 0) finish();
      },
    }),
    [finish],
  );

  // Child effect-ləri valide olunmadan ƏVVƏL işləyir → pending artıq yekundur.
  // Heç bir motion child qeydiyyatdan keçməyibsə — dərhal tamamla.
  useEffect(() => {
    if (pendingRef.current === 0) {
      const t = setTimeout(finish, 0);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [finish]);

  return (
    <PresenceContext.Provider value={scope}>
      <PresenceInitialContext.Provider value={false}>
        {children}
      </PresenceInitialContext.Provider>
    </PresenceContext.Provider>
  );
}

export function AnimatePresence({
  children,
  initial = true,
  mode: _mode = 'sync',
  onExitComplete,
}: AnimatePresenceProps) {
  void _mode; // sync-only implementasiya
  const exitingMapRef = useRef(new Map<string, ReactElement>());
  const renderedRef = useRef(new Map<string, ReactElement>());
  const mountedRef = useRef(false);
  const [, bump] = useReducer((x: number) => x + 1, 0);

  const removeExiting = useCallback(
    (key: string) => {
      if (exitingMapRef.current.delete(key)) {
        bump();
        if (exitingMapRef.current.size === 0) onExitComplete?.();
      }
    },
    [onExitComplete],
  );

  // Hər commit-dən sonra diff: yox olan açarları exiting-ə köçür
  useEffect(() => {
    const current = new Map<string, ReactElement>();
    Children.forEach(children, (child) => {
      if (isValidElement(child) && child.key != null) {
        current.set(child.key, child as ReactElement);
      }
    });

    const removed: Array<[string, ReactElement]> = [];
    renderedRef.current.forEach((el, key) => {
      if (!current.has(key) && !exitingMapRef.current.has(key)) {
        removed.push([key, el]);
      }
    });

    let changed = removed.length > 0;
    removed.forEach(([k, el]) => exitingMapRef.current.set(k, el));

    // Yenidən əlavə olunan açar — exiting klonunu ləğv et
    const readded = [...exitingMapRef.current.keys()].filter((k) => current.has(k));
    readded.forEach((k) => {
      exitingMapRef.current.delete(k);
      changed = true;
    });

    renderedRef.current = current;
    mountedRef.current = true;
    if (changed) bump();
  });

  const exitingNodes: ReactNode[] = [];
  exitingMapRef.current.forEach((el, key) => {
    exitingNodes.push(
      <PresenceExitScope key={`__exit_${key}`} onDone={() => removeExiting(key)}>
        {el}
      </PresenceExitScope>,
    );
  });

  return (
    <PresenceInitialContext.Provider value={mountedRef.current ? false : initial}>
      <PresenceContext.Provider value={PRESENT_SCOPE}>
        {children}
        {exitingNodes}
      </PresenceContext.Provider>
    </PresenceInitialContext.Provider>
  );
}
