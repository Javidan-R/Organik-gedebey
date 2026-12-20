/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/refs -- animasiya engine-i: dinamik dəyərlər + lazy-init ref pattern (framer-motion ilə eyni) */
// src/lib/motion/context.ts
'use client';

import { createContext } from 'react';

/** Presence: AnimatePresence-in altındakı motion komponentləri üçün exit koordinasiyası */
export interface PresenceScope {
  isPresent: boolean;
  /** exiting element-in motion child-ları qeydiyyatdan keçir */
  register: () => void;
  /** bir motion child exit-ini bitirdikdə — hamısı bitəndə scope elementi silinir */
  childDone: () => void;
}

export const PresenceContext = createContext<PresenceScope | null>(null);
/** AnimatePresence initial={false} — ilk mount-da enter animasiyasını söndürür */
export const PresenceInitialContext = createContext<boolean>(true);

export interface MotionConfig {
  reducedMotion?: 'user' | 'always' | 'never';
}
export const MotionConfigContext = createContext<MotionConfig>({});

/** Variant label mirası üçün (motion.tsx-də də istifadə olunur) */
export interface VariantContextValue {
  initialLabel?: string;
  animateLabel?: string;
  orchestration?: { delayChildren: number; staggerChildren: number };
  registerChild?: () => number;
}
