/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/refs -- animasiya engine-i: dinamik dəyərlər + lazy-init ref pattern (framer-motion ilə eyni) */
// src/lib/motion/index.ts
// Yüngül motion kitabxanasının public API-si.
// framer-motion ilə eyni import səthi: `import { motion, AnimatePresence } from '@/lib/motion'`

export { motion } from './motion';
export { AnimatePresence } from './presence';
export type { AnimatePresenceProps } from './presence';
export { MotionConfig } from './config';

export {
  useMotionValue,
  useMotionValueState,
  useTransform,
  useSpring,
  useMotionTemplate,
  useVelocity,
} from './transforms';

export { useReducedMotion, useInView, useScroll, useMotionValueEvent } from './dom';
export type { ScrollInfo } from './dom';

export { MotionValue, motionValue, animateValue, isMotionValue, NAMED_EASINGS, lerpValue } from './value';
export type { MotionValueListener, AnimationControls } from './value';

export type {
  EasingDefinition,
  Transition,
  Target,
  Variant,
  Variants,
  GestureValue,
  PanInfo,
  DragConstraints,
  ViewportOptions,
  ScrollOptions,
  MotionProps,
  MotionStyle,
} from './types';
