/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/refs -- animasiya engine-i: dinamik dəyərlər + lazy-init ref pattern (framer-motion ilə eyni) */
// src/lib/motion/transforms.ts
// MotionValue əsaslı hook-lar: useMotionValue, useTransform, useSpring,
// useMotionTemplate, useVelocity. Hamısı eyni MotionValue pipeline-ına bağlanır.

'use client';

import { useEffect, useRef, useState } from 'react';
import { MotionValue, isMotionValue, lerpValue, springFollow, animateValue } from './value';
import type { MotionValue as MV } from './value';

export function useMotionValue<V = any>(init: V): MV<V> {
  const [mv] = useState(() => new MotionValue<V>(init));
  useEffect(() => () => mv.destroy(), [mv]);
  return mv;
}

/** dəyəri birbaşa oxumaq üçün helper (render zamanı Safe) */
export function useMotionValueState<V>(mv: MV<V>): V {
  const [v, setV] = useState<V>(() => mv.get());
  useEffect(() => mv.on('change', setV), [mv]);
  return v;
}

// ─── useTransform ────────────────────────────────────────────────────────────
// Dəstəklənən formalar:
//   useTransform(mv, v => v * 2)
//   useTransform(mv, [0, 100], [0, 1])
//   useTransform(mv1, mv2, (a, b) => a + b)
function resolveRange(inMin: number, inMax: number, outMin: any, outMax: any, v: number) {
  if (inMax === inMin) return outMin;
  const t = Math.min(1, Math.max(0, (v - inMin) / (inMax - inMin)));
  return lerpValue(outMin, outMax, t);
}

export function useTransform<I, O>(input: MV<I>, transformer: (v: I) => O): MV<O>;
export function useTransform<I, O>(input: MV<I>, inputRange: number[], outputRange: O[]): MV<O>;
export function useTransform<I, J, O>(i1: MV<I>, i2: MV<J>, transformer: (a: I, b: J) => O): MV<O>;
export function useTransform(...args: any[]): MV<any> {
  const out = useMotionValue<any>(undefined);
  const argsRef = useRef(args);

  // Hər render-də yenidən abunə ol — MV-lər adətən stabil, ucuzdur
  useEffect(() => {
    argsRef.current = args;
    const compute = () => {
      const [a, b, c] = argsRef.current;
      if (isMotionValue(a) && typeof b === 'function') {
        out.set(b(a.get()));
      } else if (isMotionValue(a) && Array.isArray(b) && Array.isArray(c)) {
        const v = Number(a.get());
        const input = b as number[];
        const output = c as any[];
        let result = output[output.length - 1];
        for (let i = 0; i < input.length - 1; i++) {
          if (v <= input[i + 1] || i === input.length - 2) {
            result = resolveRange(input[i], input[i + 1], output[i], output[i + 1], v);
            break;
          }
        }
        out.set(result);
      } else if (isMotionValue(a) && isMotionValue(b) && typeof c === 'function') {
        out.set(c(a.get(), b.get()));
      }
    };
    compute();
    const unsubs = argsRef.current.filter(isMotionValue).map((mv: MV<any>) => mv.on('change', compute));
    return () => unsubs.forEach(u => u());
  });

  return out;
}

// ─── useSpring ───────────────────────────────────────────────────────────────
// Formalar:
//   useSpring(mv, {stiffness, damping})  — mv-ni izləyir
//   useSpring(number, config)            — dəyər dəyişəndə animasiya edir
export function useSpring<V>(source: MV<V> | V, config: any = {}): MV<V> {
  const out = useMotionValue<V>(isMotionValue(source) ? source.get() : source);
  const cfgRef = useRef(config);
  const isMV = isMotionValue(source);

  useEffect(() => {
    cfgRef.current = config;
    if (isMV) {
      return springFollow(source as MV<any>, out as MV<any>, cfgRef.current);
    }
    // Statik dəyər: dəyişəndə animasiya et
    const current = out.get();
    if (!Object.is(source, current)) {
      animateValue(out as MV<any>, source as any, cfgRef.current);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, isMV]);

  return out;
}

// ─── useMotionTemplate ───────────────────────────────────────────────────────
export function useMotionTemplate(strings: TemplateStringsArray, ...values: any[]): MV<string> {
  const out = useMotionValue<string>('');
  const argsRef = useRef({ strings, values });

  useEffect(() => {
    argsRef.current = { strings, values };
    const build = () => {
      const { strings: s, values: vals } = argsRef.current;
      let result = s[0] ?? '';
      vals.forEach((v, i) => {
        result += (isMotionValue(v) ? v.get() : v) + (s[i + 1] ?? '');
      });
      out.set(result);
    };
    build();
    const unsubs = argsRef.current.values.filter(isMotionValue).map((mv: MV<any>) => mv.on('change', build));
    return () => unsubs.forEach(u => u());
  });

  return out;
}

// ─── useVelocity ─────────────────────────────────────────────────────────────
export function useVelocity(mv: MV<number>): MV<number> {
  const vel = useMotionValue(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- vel stabil MV-dir
  useEffect(() => mv.on('change', () => vel.set(mv.getVelocity())), [mv]);
  return vel;
}
