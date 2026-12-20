/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/refs -- animasiya engine-i: dinamik dəyərlər + lazy-init ref pattern (framer-motion ilə eyni) */
// src/lib/motion/motion.tsx
// motion.* komponentləri — WAAPI yox, MotionValue + rAF engine üzərindən.
// Dəstəklənir: initial/animate/exit, variants (label + stagger orkestrasiya),
// whileHover/whileTap/whileFocus/whileInView, transition (tween/spring/keyframes/repeat),
// drag (x/y + constraints + elastic + PanInfo), layout (FLIP), style-MotionValue-lar.

'use client';

import React, {
  forwardRef, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from 'react';
import {
  MotionValue, animateValue, isMotionValue,
} from './value';
import type { MotionProps, PanInfo, Target, Transition, Variants, ViewportOptions } from './types';
import { PresenceContext, PresenceInitialContext, MotionConfigContext } from './context';
import { useInView, useReducedMotion } from './dom';

// ─── Sabitlər ────────────────────────────────────────────────────────────────
const TRANSFORM_PROPS = new Set([
  'x', 'y', 'z', 'translateX', 'translateY', 'translateZ',
  'scale', 'scaleX', 'scaleY', 'scaleZ',
  'rotate', 'rotateX', 'rotateY', 'rotateZ',
  'skew', 'skewX', 'skewY',
]);
const ORIGIN_PROPS = new Set(['originX', 'originY', 'originZ', 'transformPerspective']);
const GESTURE_PROPS = ['whileHover', 'whileTap', 'whileFocus', 'whileInView'] as const;
const MOTION_PROP_KEYS = new Set([
  'initial', 'animate', 'exit', 'variants', 'transition', 'style', 'layout', 'layoutId',
  'drag', 'dragConstraints', 'dragElastic', 'dragMomentum', 'dragDirectionLock',
  'onDragStart', 'onDrag', 'onDragEnd', 'onAnimationStart', 'onAnimationComplete',
  'custom', 'viewport', ...GESTURE_PROPS,
]);

const fmt = (v: any): string => {
  if (typeof v === 'number') return `${v}px`;
  return String(v);
};
const num = (v: any, d = 0): number => {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? n : d;
};

// ─── Variant konteksti (label + stagger orkestrasiyası) ─────────────────────
interface VariantContextValue {
  initialLabel?: string;
  animateLabel?: string;
  /** Uşaq index-i üçün orkestrasiya keçidi */
  orchestration?: { delayChildren: number; staggerChildren: number };
  registerChild?: () => number;
}
const VariantContext = React.createContext<VariantContextValue>({});

// layoutId shared-transition snapshot-ları: layoutId → son bounding rect
const layoutIdSnapshots = new Map<string, { x: number; y: number; w: number; h: number }>();

// ─── Hədəf həlli ─────────────────────────────────────────────────────────────
function isVariantsObject(v: unknown): v is Variants {
  return !!v && typeof v === 'object' && !Array.isArray(v)
    && Object.values(v as object).every(x => x && typeof x === 'object');
}

interface ResolvedTarget {
  target: Target;
  transition?: Transition;
}

function resolveTarget(
  value: unknown,
  variants: Variants | undefined,
  ctx: VariantContextValue,
  which: 'initial' | 'animate' | 'exit' | 'gesture',
): ResolvedTarget | null {
  if (value === undefined || value === null || value === false) return null;
  if (value === true) return { target: {} };

  // Variants üzərindən label həlli
  if (typeof value === 'string' && variants) {
    const v = variants[value];
    if (v) {
      const { transition, ...target } = v;
      return { target: target as Target, transition };
    }
    return null;
  }
  // Valid variants obyekti (label yox, birbaşa variantlar)
  if (isVariantsObject(value) && which !== 'gesture') {
    // animate={variants} halı — nadir; birbaşa target kimi qəbul et
    return { target: value as unknown as Target };
  }
  // Context label mirası (variants-ı olan uşaq, animate prop-su yoxdursa)
  if (which === 'animate' && value === undefined && variants && ctx.animateLabel) {
    const v = variants[ctx.animateLabel];
    if (v) {
      const { transition, ...target } = v;
      return { target: target as Target, transition };
      }
    return null;
  }
  if (which === 'initial' && value === undefined && variants && ctx.initialLabel) {
    const v = variants[ctx.initialLabel];
    if (v) {
      const { transition, ...target } = v;
      return { target: target as Target, transition };
    }
    return null;
  }
  if (typeof value === 'object') {
    return { target: value as Target };
  }
  return null;
}

// ─── Style kompozisiyası ─────────────────────────────────────────────────────
interface StyleChannels {
  /** animasiya olunabilən prop → MotionValue */
  values: Map<string, MotionValue>;
  /** user style-dakı MV-lər: key → MV */
  styleMVs: Map<string, MotionValue>;
  /** user style statik hissəsi (MV-siz) */
  staticStyle: React.CSSProperties;
}

function buildTransform(s: StyleChannels): string {
  const get = (k: string, d = 0) => {
    const mv = s.values.get(k) ?? s.styleMVs.get(k);
    if (mv) return mv.get();
    const sv = (s.staticStyle as any)?.[k];
    if (isMotionValue(sv)) return sv.get();
    return sv ?? d;
  };
  const parts: string[] = [];
  const persp = get('transformPerspective', 0);
  if (persp) parts.push(`perspective(${typeof persp === 'number' ? persp + 'px' : persp})`);

  const x = num(get('x', 0)) + 0; // drag/flip ayrı kanallardan gəlir (aşağıda)
  const y = num(get('y', 0));
  const z = num(get('z', 0));
  // drag/flip compose — təkkanallı saxlanılır
  const dx = s.values.get('__dragX')?.get() ?? 0;
  const dy = s.values.get('__dragY')?.get() ?? 0;
  const fx = s.values.get('__flipX')?.get() ?? 0;
  const fy = s.values.get('__flipY')?.get() ?? 0;
  const tx = x + dx + fx;
  const ty = y + dy + fy;
  const tz = num(get('z', 0));
  if (tx || ty || tz) {
    parts.push(`translate3d(${fmt(tx)}, ${fmt(ty)}, ${fmt(tz)})`);
  } else if (x || y || z) {
    parts.push(`translate3d(${fmt(x)}, ${fmt(y)}, ${fmt(z)})`);
  }
  const sx = get('scale', 1);
  const sy = get('scaleY', sx);
  const sz = get('scaleZ', 1);
  const sX = get('scaleX', sx);
  const sY = get('scaleY', sy);
  if (sX !== 1 || sY !== 1 || sz !== 1) {
    parts.push(`scale3d(${num(sX, 1)}, ${num(sY, 1)}, ${num(sz, 1)})`);
  }
  const rotate = get('rotate', 0);
  const rotateX = get('rotateX', 0);
  const rotateY = get('rotateY', 0);
  const rotateZ = get('rotateZ', 0);
  if (rotateX) parts.push(`rotateX(${num(rotateX)}deg)`);
  if (rotateY) parts.push(`rotateY(${num(rotateY)}deg)`);
  if (rotate || rotateZ) parts.push(`rotateZ(${num(rotate || rotateZ)}deg)`);
  const skewX = get('skewX', 0);
  const skewY = get('skewY', 0);
  const skew = get('skew', 0);
  if (skewX || skew) parts.push(`skewX(${num(skewX || skew)}deg)`);
  if (skewY) parts.push(`skewY(${num(skewY)}deg)`);
  return parts.join(' ');
}

function buildStyle(s: StyleChannels): React.CSSProperties {
  const style: Record<string, any> = {};
  // statik style
  for (const [k, v] of Object.entries(s.staticStyle)) {
    if (TRANSFORM_PROPS.has(k) || ORIGIN_PROPS.has(k) || k === 'opacity' || isMotionValue(v)) continue;
    style[k] = v;
  }
  // origin
  const originX = s.values.get('originX')?.get() ?? s.styleMVs.get('originX')?.get() ?? (s.staticStyle as any)?.originX;
  const originY = s.values.get('originY')?.get() ?? s.styleMVs.get('originY')?.get() ?? (s.staticStyle as any)?.originY;
  const originZ = s.values.get('originZ')?.get() ?? s.styleMVs.get('originZ')?.get() ?? (s.staticStyle as any)?.originZ;
  if (originX !== undefined || originY !== undefined || originZ !== undefined) {
    style.transformOrigin = `${typeof originX === 'number' ? originX * 100 + '%' : originX ?? '50%'} ${typeof originY === 'number' ? originY * 100 + '%' : originY ?? '50%'} ${originZ ?? 0}px`;
  }
  // transform
  const transform = buildTransform(s);
  if (transform) style.transform = transform;
  // opacity + digər animasiya prop-ları
  const allKeys = new Set([...s.values.keys(), ...s.styleMVs.keys()]);
  for (const k of allKeys) {
    if (TRANSFORM_PROPS.has(k) || ORIGIN_PROPS.has(k) || k.startsWith('__')) continue;
    const mv = s.values.get(k) ?? s.styleMVs.get(k);
    if (!mv) continue;
    const v = mv.get();
    if (k === 'opacity') style.opacity = v;
    else if (k === 'height' || k === 'width' || k === 'top' || k === 'left' || k === 'right' || k === 'bottom' || k === 'margin' || k === 'padding' || k === 'gap' || k === 'borderRadius' || k === 'x' || k === 'y') {
      style[k] = typeof v === 'number' ? `${v}px` : v;
    } else {
      style[k] = v;
    }
  }
  // style-dakı MV-lər (transform olmayan)
  for (const [k, mv] of s.styleMVs) {
    if (TRANSFORM_PROPS.has(k) || ORIGIN_PROPS.has(k) || k === 'opacity') continue;
    const v = mv.get();
    style[k] = typeof v === 'number' && /height|width|top|left|right|bottom|margin|padding|gap|radius/i.test(k) ? `${v}px` : v;
  }
  return style as React.CSSProperties;
}

// ─── motion komponent factory ────────────────────────────────────────────────
// MotionValue birbaşa child kimi (framer-motion ilə eyni davranış: son dəyər mətn kimi)
function MotionValueChild({ mv }: { mv: MotionValue<any> }) {
  const [text, setText] = useState(() => String(mv.get()));
  useEffect(() => mv.on('change', (v) => setText(String(v))), [mv]);
  return <>{text}</>;
}

function createMotionComponent(tag: string) {
  const MotionComponent = forwardRef<HTMLElement, MotionProps & Record<string, any>>(function MotionComponent(props, forwardedRef) {
    const {
      initial, animate, exit, variants, transition, style, layout, layoutId,
      drag, dragConstraints, dragElastic, dragMomentum, dragDirectionLock,
      onDragStart, onDrag, onDragEnd, onAnimationStart, onAnimationComplete,
      custom, viewport, ...rest
    } = props;
    void custom; void dragMomentum;
    const whileHover = props.whileHover;
    const whileTap = props.whileTap;
    const whileFocus = props.whileFocus;
    const whileInView = props.whileInView;

    const elRef = useRef<HTMLElement | null>(null);
    const setRefs = useCallback((el: HTMLElement | null) => {
      elRef.current = el;
      if (typeof forwardedRef === 'function') forwardedRef(el);
      else if (forwardedRef) (forwardedRef as React.MutableRefObject<HTMLElement | null>).current = el;
    }, [forwardedRef]);

    const presence = useContext(PresenceContext);
    const presenceInitial = useContext(PresenceInitialContext);
    const config = useContext(MotionConfigContext);
    const reducedOS = useReducedMotion();
    const animationsDisabled = config?.reducedMotion === 'always'
      || (config?.reducedMotion === 'user' && reducedOS)
      || (config?.reducedMotion === undefined && reducedOS);

    const variantCtx = useContext(VariantContext);

    // ── Style kanalları ──
    const channelsRef = useRef<StyleChannels | null>(null);
    if (!channelsRef.current) {
      const values = new Map<string, MotionValue>();
      const styleMVs = new Map<string, MotionValue>();
      const staticStyle: Record<string, any> = {};
      if (style) {
        for (const [k, v] of Object.entries(style as Record<string, any>)) {
          if (isMotionValue(v)) {
            if (TRANSFORM_PROPS.has(k) || ORIGIN_PROPS.has(k) || k === 'opacity') styleMVs.set(k, v);
            else styleMVs.set(k, v);
          } else {
            staticStyle[k] = v;
          }
        }
      }
      channelsRef.current = { values, styleMVs, staticStyle };
    }
    const channels = channelsRef.current;

    // ── Apply (rAF batch) ──
    const applyScheduled = useRef(false);
    const scheduleApplyRef = useRef<() => void>(() => {});

    // style-dakı MotionValue-ların dəyişiklikləri DOM-a yazılsın
    useEffect(() => {
      const unsubs = [...channels.styleMVs.values()].map((mv) =>
        mv.on('change', () => scheduleApplyRef.current?.()),
      );
      return () => unsubs.forEach((u) => u());
    }, [channels]);

    const getMV = useCallback((key: string, initialValue?: any): MotionValue => {
      let mv = channels.values.get(key);
      if (!mv) {
        mv = new MotionValue(initialValue ?? 0);
        channels.values.set(key, mv);
        mv.subscribe(() => scheduleApplyRef.current?.());
      }
      return mv;
    }, [channels]);

    const scheduleApply = useCallback(() => {
      if (applyScheduled.current) return;
      applyScheduled.current = true;
      requestAnimationFrame(() => {
        applyScheduled.current = false;
        const el = elRef.current;
        if (!el) return;
        const computed = buildStyle(channels);
        // Transform + animasiya olunmuş prop-ları birbaşa yaz
        if (computed.transform !== undefined) el.style.transform = computed.transform;
        else el.style.transform = '';
        if (computed.transformOrigin !== undefined) el.style.transformOrigin = String(computed.transformOrigin);
        if (computed.opacity !== undefined) el.style.opacity = String(computed.opacity);
        // Qalan stillər React üzərindən idarə olunur — burada yalnız animasiya prop-ları
        for (const [k, v] of Object.entries(computed)) {
          if (k === 'transform' || k === 'transformOrigin' || k === 'opacity') continue;
          if (TRANSFORM_PROPS.has(k) || ORIGIN_PROPS.has(k)) continue;
          const cssKey = k.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
          (el.style as any)[cssKey] = v;
        }
      });
    }, [channels]);
    useEffect(() => {
      scheduleApplyRef.current = scheduleApply;
    }, [scheduleApply]);

    // ── Hədəf həlli ──
    const resolve = useCallback((value: any, which: 'initial' | 'animate' | 'exit' | 'gesture'): ResolvedTarget | null => {
      return resolveTarget(value, variants as Variants | undefined, variantCtx, which);
    }, [variants, variantCtx]);

    // Orkestrasiya: uşaq index
    const childIndexRef = useRef<number | null>(null);
    if (variantCtx.registerChild && childIndexRef.current === null && variants) {
      childIndexRef.current = variantCtx.registerChild();
    }

    const mergeTransition = useCallback((base: Transition | undefined, resolved?: Transition): Transition => {
      const t = { ...(base ?? {}), ...(resolved ?? {}) };
      // orkestrasiya delay
      if (variantCtx.orchestration && childIndexRef.current != null) {
        const o = variantCtx.orchestration;
        const extra = (o.delayChildren ?? 0) + (o.staggerChildren ?? 0) * childIndexRef.current;
        if (extra > 0) t.delay = (t.delay ?? 0) + extra;
      }
      return t;
    }, [variantCtx.orchestration]);

    // prop-ə xas transition override: transition={{ y: { duration: 4, repeat: Infinity } }}
    const propTransition = useCallback((base: Transition | undefined, key: string): Transition | undefined => {
      if (!base) return base;
      const override = (base as Record<string, any>)[key];
      if (override && typeof override === 'object' && !Array.isArray(override)) {
        const rest = { ...(base as Record<string, any>) };
        delete rest[key];
        delete rest.default;
        return { ...rest, ...override } as Transition;
      }
      return base;
    }, []);

    // ── Animasiya tetiklə ──
    const playTarget = useCallback((resolved: ResolvedTarget | null, baseTransition?: Transition, immediate = false) => {
      if (!resolved) return;
      const { target } = resolved;
      onAnimationStart?.();
      const trans = mergeTransition(baseTransition ?? transition, resolved.transition);
      const effectiveTransition = immediate || animationsDisabled ? { duration: 0 } : trans;
      for (const [key, rawVal] of Object.entries(target)) {
        if (key === 'transition') continue;
        const mv = getMV(key);
        const current = mv.get();
        const isArr = Array.isArray(rawVal);
        const firstVal = isArr ? (rawVal as any[])[0] : rawVal;
        // Artıq bərabərdirsə və animasiya dayanıbsa — keç
        if (!isArr && Object.is(firstVal, current)) continue;
        animateValue(mv, rawVal as any, propTransition(effectiveTransition, key));
      }
      onAnimationComplete?.();
    }, [transition, mergeTransition, propTransition, getMV, animationsDisabled, onAnimationComplete, onAnimationStart]);

    // ── Initial pose (SSR + ilk render) ──
    const mountedRef = useRef(false);
    const [initialPose] = useState<React.CSSProperties>(() => {
      // Server + ilk client render: initial dəyərlər inline
      const pose: Record<string, any> = {};
      const init = initial === false || (presenceInitial === false) ? animate : initial;
      const resolvedInit = resolve(init === undefined ? (variants ? variantCtx.initialLabel : undefined) : init, 'initial');
      const resolvedAnim = resolve(animate, 'animate');
      const source = resolvedInit ?? resolvedAnim;
      if (source) {
        for (const [k, v] of Object.entries(source.target)) {
          if (k === 'transition') continue;
          if (Array.isArray(v)) continue;
          pose[k] = typeof v === 'number' && TRANSFORM_PROPS.has(k) ? v : v;
        }
      }
      return pose as React.CSSProperties;
    });

    // DOM style: statik hissə + initial pose
    const domStyle = useMemo(() => {
      const base: Record<string, any> = {};
      if (style) {
        for (const [k, v] of Object.entries(style as Record<string, any>)) {
          if (!isMotionValue(v) && !TRANSFORM_PROPS.has(k) && !ORIGIN_PROPS.has(k) && k !== 'opacity') base[k] = v;
        }
      }
      // initial pose yalnız ilk renderdə
      if (!mountedRef.current) Object.assign(base, initialPose);
      return base as React.CSSProperties;
    }, [style, initialPose]);

    // ── Mount: initial → animate ──
    useEffect(() => {
      mountedRef.current = true;
      const skipInitial = initial === false || presenceInitial === false;
      const resolvedInit = resolve(initial, 'initial');
      const resolvedAnim = resolve(animate, 'animate');

      if (skipInitial) {
        // Dərhal animate dəyərlərinə keç
        if (resolvedAnim) {
          for (const [k, v] of Object.entries(resolvedAnim.target)) {
            if (k === 'transition') continue;
            const first = Array.isArray(v) ? (v as any[])[0] : v;
            getMV(k).set(first);
          }
        }
        return;
      }
      // Əvvəl initial dəyərləri yaz, sonra animate-a keç
      if (resolvedInit) {
        for (const [k, v] of Object.entries(resolvedInit.target)) {
          if (k === 'transition') continue;
          const first = Array.isArray(v) ? (v as any[])[0] : v;
          getMV(k).jump(first);
        }
      }
      // animate-a keç (requestAnimationFrame — paint-dən sonra)
      const raf = requestAnimationFrame(() => {
        if (resolvedAnim) playTarget(resolvedAnim, transition);
        else if (resolvedInit) {
          // animate yoxdursa — initial-də qal (və ya boş)
        }
      });
      return () => cancelAnimationFrame(raf);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // animate prop dəyişəndə
    const prevAnimateRef = useRef(animate);
    useEffect(() => {
      if (prevAnimateRef.current === animate && mountedRef.current) {
        // eyni — keç (ilkin mount artıq handle olunub)
        if (prevAnimateRef.current === animate) return;
      }
      prevAnimateRef.current = animate;
      if (!mountedRef.current) return;
      const resolved = resolve(animate, 'animate');
      if (resolved) playTarget(resolved, transition);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [animate]);

    // variants label dəyişəndə (context üzərindən)
    useEffect(() => {
      if (!mountedRef.current || !variants) return;
      const resolved = resolve(animate, 'animate');
      if (resolved) playTarget(resolved, transition);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [variantCtx.animateLabel, variantCtx.orchestration]);

    // ── Gesture states ──
    const [gesture, setGesture] = useState<{ hover?: ResolvedTarget | null; tap?: ResolvedTarget | null; focus?: ResolvedTarget | null }>({});
    const gestureRef = useRef(gesture);
    gestureRef.current = gesture;

    const applyGestureTransition = useCallback((target: ResolvedTarget | null, fallback: ResolvedTarget | null) => {
      if (!target?.target && !fallback?.target) return;
      // Gesture target-ı base ilə birləşdir: gesture prop-ları üstün
      const merged: Target = { ...(fallback?.target ?? {}), ...(target?.target ?? {}) };
      const trans = mergeTransition(transition, target?.transition ?? fallback?.transition);
      const effectiveTransition = animationsDisabled ? { duration: 0 } : trans;
      for (const [k, v] of Object.entries(merged)) {
        if (k === 'transition') continue;
        const mv = getMV(k);
        animateValue(mv, v as any, propTransition(effectiveTransition, k));
      }
    }, [transition, mergeTransition, propTransition, getMV, animationsDisabled]);

    const activateGesture = useCallback((key: 'hover' | 'tap' | 'focus', value: any, on: boolean) => {
      const resolved = on ? resolve(value, 'gesture') : null;
      setGesture(prev => {
        const next = { ...prev };
        if (key === 'hover') next.hover = resolved;
        if (key === 'tap') next.tap = resolved;
        if (key === 'focus') next.focus = resolved;
        return next;
      });
      // Dərhal animasiya
      const g = gestureRef.current;
      const active = { ...g, [key]: resolved };
      // Tap hover-dan üstün
      const effective = active.tap ?? active.hover ?? active.focus ?? null;
      const baseResolved = resolve(animate, 'animate');
      // geri: deactivate olunmuş üçün base-ə qayıt
      if (!on) {
        // əvvəlki aktiv gesture (varsa) — tap > hover > focus
        const remaining = { ...active };
        (remaining as any)[key] = null;
        const nextEffective = remaining.tap ?? remaining.hover ?? remaining.focus ?? null;
        applyGestureTransition(nextEffective ?? baseResolved, baseResolved);
      } else {
        applyGestureTransition(effective ?? baseResolved, baseResolved);
      }
    }, [resolve, animate, transition, applyGestureTransition]);

    // ── whileInView ──
    const inViewRef = useRef<HTMLElement | null>(null);
    const setInViewRef = useCallback((el: HTMLElement | null) => {
      inViewRef.current = el;
      setRefs(el);
    }, [setRefs]);
    const inViewOptions: ViewportOptions = viewport ?? {};
    const inView = useInView({ current: inViewRef.current } as React.RefObject<HTMLElement>, inViewOptions);
    const prevInView = useRef(false);
    useEffect(() => {
      if (!mountedRef.current || !whileInView) return;
      const resolvedIn = resolve(whileInView, 'gesture');
      const resolvedAnim = resolve(animate, 'animate');
      if (inView && !prevInView.current) {
        if (resolvedIn) applyGestureTransition(resolvedIn, resolvedAnim);
      } else if (!inView && prevInView.current) {
        if (resolvedAnim) applyGestureTransition(resolvedAnim, resolvedAnim);
      }
      prevInView.current = inView;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inView]);

    // ── Presence (exit) ──
    const exiting = presence ? !presence.isPresent : false;
    const exitDoneRef = useRef(false);
    useEffect(() => {
      let cleanup: (() => void) | undefined;
      if (exiting && !exitDoneRef.current && presence) {
        exitDoneRef.current = true;
        presence.register();
        const resolvedExit = resolve(exit, 'exit') ?? resolve(animate, 'animate');
        const entries = resolvedExit?.target
          ? Object.entries(resolvedExit.target).filter(([k]) => k !== 'transition')
          : [];
        const done = () => presence.childDone();
        if (entries.length === 0) {
          // exit target yoxdursa — dərhal tamamla
          const t = setTimeout(done, 0);
          cleanup = () => clearTimeout(t);
        } else {
          const trans = mergeTransition(transition, resolvedExit!.transition);
          const effectiveTransition = animationsDisabled ? { duration: 0 } : trans;
          let completed = 0;
          const maybeDone = () => {
            completed++;
            if (completed >= entries.length) done();
          };
          for (const [k, v] of entries) {
            const mv = getMV(k);
            animateValue(mv, v as any, propTransition(effectiveTransition, k), maybeDone);
          }
        }
      }
      return cleanup;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [exiting]);

    // ── Drag ──
    const dragState = useRef<{
      active: boolean; pointerId: number; startX: number; startY: number;
      baseX: number; baseY: number; lastX: number; lastY: number; lastT: number; velX: number; velY: number;
    } | null>(null);
    const dragEnabled = !!drag;

    const dragAxis = drag === true ? 'both' : drag;

    const onPointerDown = useCallback((e: React.PointerEvent) => {
      if (!dragEnabled || e.button !== 0) return;
      const el = elRef.current;
      if (!el) return;
      (el as HTMLElement).setPointerCapture?.(e.pointerId);
      const dx = channels.values.get('__dragX') ?? getMV('__dragX', 0);
      const dy = channels.values.get('__dragY') ?? getMV('__dragY', 0);
      dragState.current = {
        active: true, pointerId: e.pointerId,
        startX: e.clientX, startY: e.clientY,
        baseX: dx.get(), baseY: dy.get(),
        lastX: e.clientX, lastY: e.clientY, lastT: performance.now(), velX: 0, velY: 0,
      };
      const info = makePanInfo(e, 0, 0, dx.get(), dy.get(), 0, 0);
      onDragStart?.(e.nativeEvent, info);
      (rest as any).onPointerDown?.(e);
    }, [dragEnabled, channels, getMV, onDragStart, rest]);

    const onPointerMove = useCallback((e: React.PointerEvent) => {
      if (!dragState.current?.active || e.pointerId !== dragState.current.pointerId) return;
      const st = dragState.current;
      let mx = e.clientX - st.startX;
      let my = e.clientY - st.startY;
      if (dragDirectionLock) {
        if (Math.abs(mx) > Math.abs(my) && dragAxis !== 'y') my = 0;
        else if (Math.abs(my) >= Math.abs(mx) && dragAxis !== 'x') mx = 0;
      }
      if (dragAxis === 'x') my = 0;
      if (dragAxis === 'y') mx = 0;

      // constraints + elastic
      const { minX, maxX, minY, maxY } = getDragBounds(elRef.current, dragConstraints);
      const elastic = typeof dragElastic === 'number' ? dragElastic : 0.5;
      let ox = st.baseX + mx;
      let oy = st.baseY + my;
      if (minX !== -Infinity && ox < minX) ox = minX + (ox - minX) * elastic;
      if (maxX !== Infinity && ox > maxX) ox = maxX + (ox - maxX) * elastic;
      if (minY !== -Infinity && oy < minY) oy = minY + (oy - minY) * elastic;
      if (maxY !== Infinity && oy > maxY) oy = maxY + (oy - maxY) * elastic;

      const dx = channels.values.get('__dragX')!;
      const dy = channels.values.get('__dragY')!;
      dx.set(ox - st.baseX + (st.baseX - st.baseX)); // = ox (sadə)
      dy.set(oy);
      // velocity
      const now = performance.now();
      const dt = Math.max(1, now - st.lastT);
      st.velX = (e.clientX - st.lastX) / dt;
      st.velY = (e.clientY - st.lastY) / dt;
      st.lastX = e.clientX; st.lastY = e.clientY; st.lastT = now;

      const info = makePanInfo(e, e.clientX - st.startX, e.clientY - st.startY, ox, oy, st.velX, st.velY);
      onDrag?.(e.nativeEvent, info);
    }, [dragAxis, dragDirectionLock, dragConstraints, dragElastic, channels, onDrag]);

    const onPointerUp = useCallback((e: React.PointerEvent) => {
      const st = dragState.current;
      if (!st?.active || e.pointerId !== st.pointerId) return;
      st.active = false;
      const dx = channels.values.get('__dragX')!;
      const dy = channels.values.get('__dragY')!;
      const info = makePanInfo(e, e.clientX - st.startX, e.clientY - st.startY, dx.get(), dy.get(), st.velX, st.velY);
      onDragEnd?.(e.nativeEvent, info);
      // constraints-ə qayıt (spring)
      const { minX, maxX, minY, maxY } = getDragBounds(elRef.current, dragConstraints);
      const trans = { type: 'spring', stiffness: 400, damping: 32 } as Transition;
      if (dragAxis !== 'y') {
        const targetX = clamp(num(dx.get()), minX === -Infinity ? -Infinity : minX, maxX === Infinity ? Infinity : maxX);
        if (Number.isFinite(targetX)) animateValue(dx, targetX, trans);
      }
      if (dragAxis !== 'x') {
        const targetY = clamp(num(dy.get()), minY === -Infinity ? -Infinity : minY, maxY === Infinity ? Infinity : maxY);
        if (Number.isFinite(targetY)) animateValue(dy, targetY, trans);
      }
      (rest as any).onPointerUp?.(e);
    }, [dragAxis, dragConstraints, channels, onDragEnd, rest]);

    // ── Layout FLIP ──
    const prevRectRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
    useLayoutEffect(() => {
      if (!layout) return;
      const el = elRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const prev = prevRectRef.current;
      prevRectRef.current = { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
      if (!prev) return;
      const dx = prev.x - rect.x;
      const dy = prev.y - rect.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      if (animationsDisabled) return;
      const fx = getMV('__flipX', 0);
      const fy = getMV('__flipY', 0);
      fx.jump(dx);
      fy.jump(dy);
      animateValue(fx, 0, { type: 'spring', stiffness: 350, damping: 30 });
      animateValue(fy, 0, { type: 'spring', stiffness: 350, damping: 30 });
    });

    // ── Shared layout (layoutId) ──
    // Eyni layoutId ilə əvvəlki elementin son bounding rect-i modul-səviyyəli
    // snapshot map-də saxlanılır; yeni element həmin rect-dən öz vəziyyətinə
    // spring ilə "uçur" (tab pill, nav indicator, shared element keçidləri).
    const lidAnimatedRef = useRef(false);
    useLayoutEffect(() => {
      lidAnimatedRef.current = false;
    }, [layoutId]);
    useLayoutEffect(() => {
      const el = elRef.current;
      if (!el || !layoutId) return;

      // 1) Əvvəlki occupant-ın son rect-i (mount anında, overwrite-dən ƏVVƏL)
      const prev = layoutIdSnapshots.get(layoutId);
      const rect = el.getBoundingClientRect();

      // 2) Shared transition — yalnız ilk mount-da və əhəmiyyətli fərq varsa
      if (!lidAnimatedRef.current && prev && !animationsDisabled) {
        const dx = prev.x - rect.x;
        const dy = prev.y - rect.y;
        const sx = rect.width > 0.5 ? prev.w / rect.width : 1;
        const sy = rect.height > 0.5 ? prev.h / rect.height : 1;
        if (
          Math.abs(dx) >= 1 || Math.abs(dy) >= 1 ||
          Math.abs(sx - 1) >= 0.02 || Math.abs(sy - 1) >= 0.02
        ) {
          const x = getMV('x', 0);
          const y = getMV('y', 0);
          const scx = getMV('scaleX', 1);
          const scy = getMV('scaleY', 1);
          const ox = getMV('originX', 0.5);
          const oy = getMV('originY', 0.5);
          x.jump(dx); y.jump(dy); scx.jump(sx); scy.jump(sy);
          ox.jump(0); oy.jump(0); // transform-origin: 0 0 — scale+translate uyğunluğu
          const trans: Transition = { type: 'spring', stiffness: 420, damping: 34 };
          const restore = () => { ox.jump(0.5); oy.jump(0.5); };
          animateValue(x, 0, trans);
          animateValue(y, 0, trans);
          animateValue(scx, 1, trans);
          animateValue(scy, 1, trans, restore);
        }
      }
      lidAnimatedRef.current = true;

      // 3) Snapshot-ı bu elementin rect-i ilə yenilə + davamlı izləmə
      const record = () => {
        const r = el.getBoundingClientRect();
        layoutIdSnapshots.set(layoutId, { x: r.x, y: r.y, w: r.width, h: r.height });
      };
      record();
      const ro = new ResizeObserver(record);
      ro.observe(el);
      window.addEventListener('resize', record, { passive: true });
      window.addEventListener('scroll', record, { passive: true, capture: true });

      return () => {
        record();
        ro.disconnect();
        window.removeEventListener('resize', record);
        window.removeEventListener('scroll', record, true);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [layoutId]);
    const domProps: Record<string, any> = {};
    for (const [k, v] of Object.entries(rest)) {
      if (MOTION_PROP_KEYS.has(k)) continue;
      if (k.startsWith('on') && typeof v === 'function') {
        // Gesture handler-ları birləşdir
        if (k === 'onPointerEnter' || k === 'onMouseEnter') {
          domProps[k] = (e: any) => { activateGesture('hover', whileHover, true); v(e); };
        } else if (k === 'onPointerLeave' || k === 'onMouseLeave') {
          domProps[k] = (e: any) => { activateGesture('hover', whileHover, false); v(e); };
        } else if (k === 'onPointerDown' || k === 'onMouseDown') {
          domProps[k] = (e: any) => { activateGesture('tap', whileTap, true); onPointerDown(e); v?.(e); };
        } else if (k === 'onPointerUp' || k === 'onMouseUp') {
          domProps[k] = (e: any) => { activateGesture('tap', whileTap, false); onPointerUp(e); v?.(e); };
        } else if (k === 'onFocus') {
          domProps[k] = (e: any) => { activateGesture('focus', whileFocus, true); v(e); };
        } else if (k === 'onBlur') {
          domProps[k] = (e: any) => { activateGesture('focus', whileFocus, false); v(e); };
        } else {
          domProps[k] = v;
        }
      } else {
        domProps[k] = v;
      }
    }
    // Drag enabled amma element-in öz handler-i yoxdursa
    if (dragEnabled && !domProps.onPointerDown) {
      domProps.onPointerDown = onPointerDown;
      domProps.onPointerMove = onPointerMove;
      domProps.onPointerUp = onPointerUp;
      domProps.onPointerCancel = onPointerUp;
    } else if (dragEnabled) {
      // handler-lar birləşdirilib — onPointerMove/Up da əlavə et
      const prevDown = domProps.onPointerDown;
      const prevMove = domProps.onPointerMove;
      const prevUp = domProps.onPointerUp;
      domProps.onPointerDown = (e: any) => { activateGesture('tap', whileTap, true); onPointerDown(e); prevDown?.(e); };
      domProps.onPointerMove = (e: any) => { onPointerMove(e); prevMove?.(e); };
      domProps.onPointerUp = (e: any) => { activateGesture('tap', whileTap, false); onPointerUp(e); prevUp?.(e); };
      domProps.onPointerCancel = (e: any) => { onPointerUp(e); prevUp?.(e); };
    }

    // whileHover/whileTap varsa handler-ları forcing
    if (whileHover && !domProps.onPointerEnter && !domProps.onMouseEnter) {
      domProps.onPointerEnter = () => activateGesture('hover', whileHover, true);
      domProps.onPointerLeave = () => activateGesture('hover', whileHover, false);
    }
    if (whileTap && !domProps.onPointerDown) {
      domProps.onPointerDown = (e: any) => { activateGesture('tap', whileTap, true); onPointerDown(e); };
    }

    // ── Variant context provide ──
    const childVariantCtx = useMemo<VariantContextValue>(() => {
      if (!variants) return {};
      const animLabel = typeof animate === 'string' ? animate : undefined;
      const initLabel = typeof initial === 'string' ? initial : undefined;
      // orkestrasiya: valideyin öz transition-ı
      let orch: { delayChildren: number; staggerChildren: number } | undefined;
      const animVariant = animLabel ? variants[animLabel] : undefined;
      const tr = animVariant?.transition ?? transition;
      if (tr?.staggerChildren != null || tr?.delayChildren != null) {
        orch = { delayChildren: tr.delayChildren ?? 0, staggerChildren: tr.staggerChildren ?? 0 };
      }
      let childCounter = 0;
      return {
        initialLabel: initLabel,
        animateLabel: animLabel,
        orchestration: orch,
        registerChild: orch ? () => childCounter++ : undefined,
      };
    }, [variants, animate, initial, transition]);

    // MotionValue child → mətn kimi render et
    if (isMotionValue(domProps.children)) {
      domProps.children = <MotionValueChild mv={domProps.children} />;
    }

    const Tag = tag as any;
    const provideCtx = variants ? childVariantCtx : variantCtx;

    const inner = (
      <Tag ref={setInViewRef} style={domStyle} {...domProps} />
    );

    if (variants) {
      return <VariantContext.Provider value={provideCtx}>{inner}</VariantContext.Provider>;
    }
    return inner;
  });
  MotionComponent.displayName = `motion.${tag}`;
  return MotionComponent;
}

function makePanInfo(e: React.PointerEvent, dx: number, dy: number, ox: number, oy: number, vx: number, vy: number): PanInfo {
  return {
    point: { x: e.clientX, y: e.clientY },
    delta: { x: dx, y: dy },
    offset: { x: ox, y: oy },
    velocity: { x: vx, y: vy },
  };
}

function getDragBounds(el: HTMLElement | null, constraints: any): { minX: number; maxX: number; minY: number; maxY: number } {
  if (constraints && typeof constraints === 'object' && 'current' in constraints) {
    const cEl = (constraints as React.RefObject<HTMLElement>).current;
    if (cEl) {
      const parent = cEl.parentElement?.getBoundingClientRect();
      const rect = cEl.getBoundingClientRect();
      if (parent) {
        return {
          minX: parent.left - rect.left,
          maxX: parent.right - rect.right + (rect.width - (parent.right - parent.left)) * 0,
          minY: parent.top - rect.top,
          maxY: parent.bottom - rect.bottom,
        };
      }
    }
    return { minX: -Infinity, maxX: Infinity, minY: -Infinity, maxY: Infinity };
  }
  if (constraints && typeof constraints === 'object') {
    const c = constraints as { left?: number; right?: number; top?: number; bottom?: number };
    return {
      minX: c.left ?? -Infinity,
      maxX: c.right ?? Infinity,
      minY: c.top ?? -Infinity,
      maxY: c.bottom ?? Infinity,
    };
  }
  return { minX: -Infinity, maxX: Infinity, minY: -Infinity, maxY: Infinity };
}

function clamp(v: number, min: number, max: number) {
  if (min === -Infinity && max === Infinity) return v;
  return Math.min(Math.max(v, min === -Infinity ? -Infinity : min), max === Infinity ? Infinity : max);
}

// ─── motion proxy ────────────────────────────────────────────────────────────
// Hər tag üçün JSX intrinsic props + MotionProps birləşimi (framer-motion ilə eyni səth).
type MotionTagProps<K extends keyof React.JSX.IntrinsicElements> =
  Omit<
    React.JSX.IntrinsicElements[K],

    | 'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'
    | 'onAnimationEnd' | 'onAnimationIteration'
    | 'style' | 'children'
  > &
  MotionProps;

export type MotionComponents = {
  [K in keyof React.JSX.IntrinsicElements]: React.ForwardRefExoticComponent<
    MotionTagProps<K> & React.RefAttributes<any>
  >;
} & {
  create: (tag: string) => React.ForwardRefExoticComponent<any>;
};

const cache = new Map<string, any>();

const motionProxy = new Proxy({}, {
  get(_, prop: string) {
    if (prop === 'create') return (tag: string) => createMotionComponent(tag);
    if (!cache.has(prop)) cache.set(prop, createMotionComponent(prop));
    return cache.get(prop);
  },
});

export const motion = motionProxy as unknown as MotionComponents;
