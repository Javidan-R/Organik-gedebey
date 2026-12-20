/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/refs -- animasiya engine-i: dinamik dəyərlər + lazy-init ref pattern (framer-motion ilə eyni) */
// src/lib/motion/types.ts
// framer-motion API səthinin storefront üçün yüngül alt dəsti.

import type { MotionValue } from './value';

export type EasingDefinition =
  | 'linear' | 'easeIn' | 'easeOut' | 'easeInOut'
  | 'circIn' | 'circOut' | 'circInOut'
  | 'backIn' | 'backOut' | 'backInOut'
  | 'anticipate'
  | readonly [number, number, number, number]
  | ((t: number) => number);

export interface Transition {
  type?: 'tween' | 'spring' | 'inertia' | 'keyframes';
  duration?: number;
  delay?: number;
  ease?: EasingDefinition | EasingDefinition[];
  stiffness?: number;
  damping?: number;
  mass?: number;
  bounce?: number;
  velocity?: number;
  repeat?: number;
  repeatType?: 'loop' | 'reverse' | 'mirror';
  repeatDelay?: number;
  delayChildren?: number;
  staggerChildren?: number;
  when?: 'beforeChildren' | 'afterChildren';
  /** prop-ə xas transition override-ları (məs. { y: { duration: 4, repeat: Infinity } }) */
  [key: string]: any;
}

/** Animasiya hədəfi: prop → dəyər. Dəyər rəqəm, string və ya açar ardıcıllığı ola bilər. */
export type Target = Record<string, string | number | readonly (string | number)[]>;

export interface Variant {
  transition?: Transition;
  [key: string]: string | number | readonly (string | number)[] | Transition | undefined;
}
export type Variants = Record<string, Variant>;

export type GestureValue = boolean | Target | Variants;

export interface PanInfo {
  point: { x: number; y: number };
  delta: { x: number; y: number };
  offset: { x: number; y: number };
  velocity: { x: number; y: number };
}

export interface DragConstraints {
  left?: number; right?: number; top?: number; bottom?: number;
}

export interface ViewportOptions {
  once?: boolean;
  amount?: number | 'some' | 'all';
  margin?: string;
}

export interface ScrollOptions {
  target?: React.RefObject<HTMLElement | null>;
  offset?: [string, string] | string[];
  container?: React.RefObject<HTMLElement | null>;
}

export interface MotionProps {
  initial?: boolean | Target | string | Variants;
  animate?: Target | string | Variants;
  exit?: Target | string | Variants;
  whileHover?: GestureValue;
  whileTap?: GestureValue;
  whileFocus?: GestureValue;
  whileInView?: GestureValue;
  viewport?: ViewportOptions;
  variants?: Variants;
  transition?: Transition;
  layout?: boolean | 'position' | 'size' | 'preserve-aspect';
  layoutId?: string;
  drag?: boolean | 'x' | 'y';
  dragConstraints?: DragConstraints | React.RefObject<HTMLElement | null>;
  dragElastic?: number | Partial<{ top: number; bottom: number; left: number; right: number }>;
  dragMomentum?: boolean;
  dragDirectionLock?: boolean;
  onDragStart?: (event: PointerEvent, info: PanInfo) => void;
  onDrag?: (event: PointerEvent, info: PanInfo) => void;
  onDragEnd?: (event: PointerEvent, info: PanInfo) => void;
  onAnimationStart?: () => void;
  onAnimationComplete?: () => void;
  custom?: unknown;
  /** CSSProperties + transform prop-ları (x, y, scaleX, rotateX...) + MotionValue dəyərlər */
  style?: MotionStyle;
  /** MotionValue birbaşa child kimi də dəstəklənir (mətn kimi render olunur) */
  children?: React.ReactNode | MotionValue<any>;
}

export type MotionStyle = {
  [K in keyof React.CSSProperties]?: React.CSSProperties[K] | MotionValue<any>;
} & Record<string, any>;
