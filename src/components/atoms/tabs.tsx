// src/components/atoms/tabs.tsx
'use client';

import { motion } from '@/lib/motion';
import { cva, type VariantProps } from 'class-variance-authority';
import { useId, type FC, type ReactNode } from 'react';

export interface TabItem {
  key: string;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}

export const tabsListVariants = cva('flex', {
  variants: {
    variant: {
      pills: 'gap-1.5 rounded-2xl bg-slate-100/80 p-1.5',
      underline: 'gap-1 border-b border-slate-200',
      segmented: 'gap-1 rounded-xl border border-slate-200 bg-white p-1',
    },
  },
  defaultVariants: { variant: 'pills' },
});

const tabButtonVariants = cva(
  'relative inline-flex items-center justify-center gap-1.5 font-semibold transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap',
  {
    variants: {
      variant: {
        pills: 'rounded-xl px-4 py-2 text-sm',
        underline: 'px-3 py-2.5 text-sm -mb-px border-b-2 border-transparent',
        segmented: 'rounded-lg px-3.5 py-1.5 text-sm',
      },
      active: {
        true: '',
        false: 'text-slate-500 hover:text-slate-800',
      },
    },
    compoundVariants: [
      { variant: 'pills', active: true, className: 'text-emerald-800' },
      { variant: 'pills', active: false, className: 'text-slate-600' },
      { variant: 'underline', active: true, className: 'text-emerald-700 border-emerald-600' },
      { variant: 'underline', active: false, className: 'text-slate-500 hover:text-slate-700' },
      { variant: 'segmented', active: true, className: 'text-emerald-800' },
      { variant: 'segmented', active: false, className: 'text-slate-600' },
    ],
  }
);

export interface TabsProps extends VariantProps<typeof tabsListVariants> {
  tabs: TabItem[];
  value: string;
  onChange: (key: string) => void;
  className?: string;
  /** false → layout animasiyasız (birdənə səhifədə bir neçə Tabs olarsa) */
  animated?: boolean;
}

/** Tab zolağı — pills (default) / underline / segmented variantları, layout-animated indicator */
export const Tabs: FC<TabsProps> = ({ tabs, value, onChange, variant, className, animated = true }) => {
  const instanceId = useId();
  const v = variant ?? 'pills';

  return (
    <div className={tabsListVariants({ variant, className })} role="tablist">
      {tabs.map((t) => {
        const active = t.key === value;
        const activeText =
          v === 'underline'
            ? 'text-emerald-700'
            : v === 'segmented'
              ? 'text-white'
              : 'text-emerald-800';
        return (
          <button
            key={t.key}
            role="tab"
            aria-selected={active}
            disabled={t.disabled}
            onClick={() => onChange(t.key)}
            className={tabButtonVariants({ variant, active })}
          >
            {active && animated && (
              <motion.span
                layoutId={`tab-indicator-${instanceId}`}
                className={
                  v === 'underline'
                    ? 'absolute inset-x-0 -bottom-px h-0.5 bg-emerald-600'
                    : v === 'segmented'
                      ? 'absolute inset-0 rounded-lg bg-emerald-600 shadow-sm'
                      : 'absolute inset-0 rounded-xl bg-white shadow-sm ring-1 ring-slate-200/60'
                }
                transition={{ type: 'spring', stiffness: 500, damping: 35 }}
              />
            )}
            <span className={`relative z-10 inline-flex items-center gap-1.5 ${active ? activeText : ''}`}>
              {t.icon}
              {t.label}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export default Tabs;
