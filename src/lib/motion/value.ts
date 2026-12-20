/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/refs -- animasiya engine-i: dinamik dəyərlər + lazy-init ref pattern (framer-motion ilə eyni) */
// src/lib/motion/value.ts
// MotionValue + rAF animasiya engine. framer-motion-un əsas_pipe-ı:
// hər animasiya olunabilən prop öz MotionValue-suna malikdir, engine
// hər kadrda dəyəri yeniləyir, subscribing komponent isə style-a yazır.

export type FrameCallback = (delta: number) => void;

// ─── Qlobal rAF ticker ───────────────────────────────────────────────────────
const frameSubscribers = new Set<FrameCallback>();
let rafId = 0;
let lastTime = 0;

function tick(now: number) {
  const dt = lastTime ? Math.min(64, now - lastTime) : 16;
  lastTime = now;
  frameSubscribers.forEach(cb => cb(dt));
  rafId = frameSubscribers.size ? requestAnimationFrame(tick) : 0;
}

/** Hər kadrda cb(dtMs) çağırılır; unsubscribe func qaytarır. */
export function subscribeFrames(cb: FrameCallback): () => void {
  frameSubscribers.add(cb);
  if (!rafId) { lastTime = 0; rafId = requestAnimationFrame(tick); }
  return () => {
    frameSubscribers.delete(cb);
    if (!frameSubscribers.size && rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  };
}

// ─── Easing ──────────────────────────────────────────────────────────────────
const linear = (t: number) => t;
const easeInQuad = (t: number) => t * t;
const easeOutQuad = (t: number) => t * (2 - t);
const easeInOutQuad = (t: number) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t);

function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  // Newton-Raphson + bisection fallback — ~30 sətir, dəqiq və sürətli
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let x = t;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(x) - t;
      if (Math.abs(err) < 1e-4) return sampleY(x);
      const d = sampleDX(x);
      if (Math.abs(d) < 1e-6) break;
      x -= err / d;
    }
    // Bisection fallback
    let lo = 0, hi = 1;
    for (let i = 0; i < 20; i++) {
      x = (lo + hi) / 2;
      if (sampleX(x) < t) lo = x; else hi = x;
    }
    return sampleY((lo + hi) / 2);
  };
}

export const NAMED_EASINGS: Record<string, (t: number) => number> = {
  linear, easeIn: easeInQuad, easeOut: easeOutQuad, easeInOut: easeInOutQuad,
  circIn: t => 1 - Math.sin(Math.acos(t)),
  circOut: t => Math.sin(Math.acos(1 - t)),
  circInOut: t => -(Math.cos(Math.PI * t) - 1) / 2,
  backIn: t => { const s = 1.70158; return t * t * ((s + 1) * t - s); },
  backOut: t => { const s = 1.70158; return 1 + (t - 1) ** 2 * ((s + 1) * (t - 1) + s); },
  backInOut: t => t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2,
  anticipate: t => { const s = 2.5; return t * t * ((s + 1) * t - s); },
};

export function resolveEasing(ease: unknown): (t: number) => number {
  if (!ease) return easeOutQuad;
  if (typeof ease === 'function') return ease as (t: number) => number;
  if (Array.isArray(ease) && ease.length === 4 && ease.every(n => typeof n === 'number')) {
    return cubicBezier(ease[0], ease[1], ease[2], ease[3]);
  }
  if (typeof ease === 'string') return NAMED_EASINGS[ease] ?? easeOutQuad;
  return easeOutQuad;
}

// ─── Rəng köməkçisi (hex/rgb lerp) ──────────────────────────────────────────
function parseColor(v: string): [number, number, number, number] | null {
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map(Number);
    return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 1];
  }
  const h = v.match(/^#([0-9a-f]{3,8})$/i);
  if (h) {
    let s = h[1];
    if (s.length === 3 || s.length === 4) s = s.split('').map(c => c + c).join('');
    const n = parseInt(s.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, s.length === 8 ? parseInt(s.slice(6), 16) / 255 : 1];
  }
  return null;
}

export function lerpValue(from: any, to: any, t: number): any {
  if (typeof from === 'number' && typeof to === 'number') {
    return from + (to - from) * t;
  }
  if (typeof from === 'string' && typeof to === 'string') {
    const fc = parseColor(from), tc = parseColor(to);
    if (fc && tc) {
      const r = Math.round(fc[0] + (tc[0] - fc[0]) * t);
      const g = Math.round(fc[1] + (tc[1] - fc[1]) * t);
      const b = Math.round(fc[2] + (tc[2] - fc[2]) * t);
      const a = fc[3] + (tc[3] - fc[3]) * t;
      return `rgba(${r},${g},${b},${a})`;
    }
    // eyni vahidli string-lər (məs. "10px" → "20px")
    const fn = parseFloat(from), tn = parseFloat(to);
    if (Number.isFinite(fn) && Number.isFinite(tn)) {
      const unit = to.replace(String(tn), '');
      const v = fn + (tn - fn) * t;
      return (Number.isInteger(tn) && Number.isInteger(fn) ? Math.round(v) : +v.toFixed(3)) + unit;
    }
    return t < 0.5 ? from : to;
  }
  return t < 0.5 ? from : to;
}

// ─── MotionValue ─────────────────────────────────────────────────────────────
export type MotionValueListener = (latest: any) => void;

export class MotionValue<V = any> {
  private _value: V;
  private listeners = new Set<MotionValueListener>();
  private changeListeners = new Set<(latest: V) => void>();
  private animCleanup: (() => void) | null = null;
  private _velocity = 0;
  private _last: V;
  private _lastTime = 0;
  destroyed = false;

  constructor(init: V) {
    this._value = init;
    this._last = init;
  }

  get(): V { return this._value; }

  set(v: V) {
    if (Object.is(this._value, v)) return;
    const now = performance.now();
    const dt = this._lastTime ? (now - this._lastTime) / 1000 : 0;
    if (dt > 0 && typeof this._value === 'number' && typeof v === 'number') {
      this._velocity = (v - (this._value as number)) / dt;
    }
    this._last = this._value;
    this._lastTime = now;
    this._value = v;
    this.emit();
  }

  /** Aliassız atama (framer API uyğunluğu üçün bəzən .set istifadə olunur) */
  jump(v?: V) { if (v !== undefined) this.set(v); this.stop(); }

  getVelocity(): number { return this._velocity; }

  stop() {
    if (this.animCleanup) { this.animCleanup(); this.animCleanup = null; }
    this._velocity = 0;
  }

  destroy() {
    this.destroyed = true;
    this.stop();
    this.listeners.clear();
    this.changeListeners.clear();
  }

  on(event: 'change', cb: (latest: V) => void): () => void;
  on(event: string, cb: (...args: any[]) => void): () => void {
    if (event === 'change') {
      this.changeListeners.add(cb as (latest: V) => void);
      return () => this.changeListeners.delete(cb as (latest: V) => void);
    }
    return () => {};
  }

  /** Daxili: hər hansı dəyişiklikdə (animation daxil) bildiriş */
  subscribe(cb: MotionValueListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit() {
    this.listeners.forEach(cb => cb(this._value));
    this.changeListeners.forEach(cb => cb(this._value));
  }
}

export function isMotionValue(v: unknown): v is MotionValue {
  return v instanceof MotionValue;
}

export function motionValue(v: unknown): MotionValue {
  return isMotionValue(v) ? v : new MotionValue(v);
}

// ─── Animasiya başlatma ─────────────────────────────────────────────────────
export interface AnimationControls {
  stop: () => void;
  finished: Promise<void>;
}

/** MotionValue-ni hədəfə animasiya edir. Keyframes (array), repeat, spring, tween. */
export function animateValue(
  mv: MotionValue,
  target: any,
  transition: any = {},
  onComplete?: () => void,
): AnimationControls {
  mv.stop();

  const first = Array.isArray(target) ? target[0] : target;
  if (first === undefined || Object.is(first, mv.get())) {
    const finished = Promise.resolve();
    onComplete?.();
    return { stop: () => {}, finished };
  }

  let resolveFn!: () => void;
  const finished = new Promise<void>(res => { resolveFn = res; });
  let stopped = false;
  let cleanup = () => {};

  const type = transition?.type;
  const isKeyframedSource = Array.isArray(target) && target.length > 1;
  const hasSpringParams = transition?.stiffness != null || transition?.damping != null;
  const isSpring = !isKeyframedSource && (type === 'spring' || (type !== 'tween' && type !== 'keyframes' && type !== 'inertia' && hasSpringParams));
  const delayMs = Math.max(0, (transition?.delay ?? 0) * 1000);
  const repeat = Math.max(0, transition?.repeat ?? 0);
  const repeatType = transition?.repeatType ?? 'loop';
  const repeatDelayMs = Math.max(0, (transition?.repeatDelay ?? 0) * 1000);
  const durationMs = Math.max(1, (transition?.duration ?? (isSpring ? 0 : isKeyframedSource ? 0.6 : 0.3)) * 1000);
  const ease = resolveEasing(transition?.ease);
  const stiffness = transition?.stiffness ?? 100;
  const damping = transition?.damping ?? 10;
  const mass = transition?.mass ?? 1;

  // Keyframe ardıcıllığı: reverse repeat üçün saxlanılır
  let frames: any[] = Array.isArray(target) ? [...target] : [target];
  const frameTimes = frames.map((_, i) => (frames.length > 1 ? i / (frames.length - 1) : 1));
  let fromValue: any = mv.get();
  let elapsedMs = -delayMs;
  let cycleElapsedMs = 0;
  let cycle = 0;
  let vel = 0;

  const numeric = (v: any) => (typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN);

  function finish() {
    if (stopped) return;
    stopped = true;
    cleanup();
    resolveFn();
    onComplete?.();
  }

  function springStep(dtSec: number) {
    const goal = numeric(frames[frames.length - 1]);
    const x = numeric(mv.get());
    if (Number.isNaN(goal) || Number.isNaN(x)) {
      // Rəng/string — tween fallback
      tweenStep(dtSec * 1000);
      return;
    }
    const accel = (-stiffness * (x - goal) - damping * vel) / mass;
    vel += accel * dtSec;
    const next = x + vel * dtSec;
    mv.set(next);
    if ((Math.abs(goal - next) < 0.01 && Math.abs(vel) < 0.01) || elapsedMs > 10000) {
      mv.set(goal);
      finish();
    }
  }

  function tweenStep(dtMs: number) {
    cycleElapsedMs += dtMs;
    const cycleLength = durationMs + (cycle > 0 ? repeatDelayMs : 0);
    if (cycleElapsedMs >= cycleLength) {
      if (cycle >= repeat) {
        mv.set(frames[frames.length - 1]);
        finish();
        return;
      }
      cycle++;
      cycleElapsedMs = 0;
      if (repeatType === 'reverse' || repeatType === 'mirror') {
        frames = [...frames].reverse();
        fromValue = mv.get();
      } else {
        mv.set(frames[0]);
        fromValue = frames[0];
      }
      return;
    }
    const t = durationMs > 0 ? Math.min(1, cycleElapsedMs / durationMs) : 1;
    let value: any;
    if (frames.length === 1) {
      value = lerpValue(fromValue, frames[0], ease(t));
    } else {
      let i = 0;
      while (i < frameTimes.length - 2 && frameTimes[i + 1] < t) i++;
      const segStart = frameTimes[i];
      const segEnd = frameTimes[i + 1] ?? 1;
      const segT = segEnd > segStart ? Math.min(1, Math.max(0, (t - segStart) / (segEnd - segStart))) : 1;
      value = lerpValue(frames[i], frames[i + 1], ease(segT));
    }
    mv.set(value);
  }

  cleanup = subscribeFrames(dtMs => {
    if (stopped || mv.destroyed) { finish(); return; }
    const dtSec = dtMs / 1000;
    elapsedMs += dtMs;
    if (elapsedMs < 0) return;
    if (isSpring) springStep(dtSec);
    else tweenStep(dtMs);
  });

  return {
    stop: () => { stopped = true; cleanup(); resolveFn(); },
    finished,
  };
}

/** MotionValue-ni digər MV-yə "spring ilə bağla" (useSpring üçün) */
export function springFollow(source: MotionValue, target: MotionValue, transition: any = {}): () => void {
  let rafId = 0;
  let vel = 0;
  let last = performance.now();

  const stiffness = transition?.stiffness ?? 100;
  const damping = transition?.damping ?? 10;
  const mass = transition?.mass ?? 1;

  const loop = () => {
    const now = performance.now();
    const dt = Math.min(0.064, (now - last) / 1000);
    last = now;
    const goal = source.get();
    const x = target.get();
    const accel = (-stiffness * (x - goal) - damping * vel) / mass;
    vel += accel * dt;
    const next = x + vel * dt;
    const settled = Math.abs(goal - next) < 0.01 && Math.abs(vel) < 0.01;
    target.set(settled ? goal : next);
    if (!settled) rafId = requestAnimationFrame(loop);
  };

  const unsubscribe = source.on('change', () => {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    last = performance.now();
    rafId = requestAnimationFrame(loop);
  });

  return () => { unsubscribe(); if (rafId) cancelAnimationFrame(rafId); };
}
