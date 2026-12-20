// src/components/atoms/badge.tsx
import { cva, type VariantProps } from 'class-variance-authority';
import type { FC, ReactNode } from 'react';

export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap',
  {
    variants: {
      tone: {
        emerald: 'bg-emerald-100 text-emerald-700 ring-1 ring-inset ring-emerald-200',
        amber: 'bg-amber-100 text-amber-800 ring-1 ring-inset ring-amber-200',
        red: 'bg-red-100 text-red-700 ring-1 ring-inset ring-red-200',
        blue: 'bg-blue-100 text-blue-700 ring-1 ring-inset ring-blue-200',
        violet: 'bg-violet-100 text-violet-700 ring-1 ring-inset ring-violet-200',
        slate: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200',
        // Solid variantlar — status zolaqları üçün
        'emerald-solid': 'bg-emerald-600 text-white',
        'amber-solid': 'bg-amber-500 text-white',
        'red-solid': 'bg-red-600 text-white',
        'slate-solid': 'bg-slate-800 text-white',
      },
      size: {
        xs: 'px-2 py-0.5 text-[10px] uppercase tracking-wide',
        sm: 'px-2.5 py-0.5 text-xs',
        md: 'px-3 py-1 text-xs',
        lg: 'px-3.5 py-1.5 text-sm',
      },
      dot: {
        true: '',
      },
    },
    defaultVariants: { tone: 'slate', size: 'sm' },
  }
);

const dotColor: Record<string, string> = {
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  blue: 'bg-blue-500',
  violet: 'bg-violet-500',
  slate: 'bg-slate-400',
  'emerald-solid': 'bg-emerald-200',
  'amber-solid': 'bg-amber-200',
  'red-solid': 'bg-red-200',
  'slate-solid': 'bg-slate-300',
};

export interface BadgeProps extends VariantProps<typeof badgeVariants> {
  children: ReactNode;
  className?: string;
  title?: string;
}

/** Status/category nişanı — tone+döngə (dot) variantları ilə */
export const Badge: FC<BadgeProps> = ({ children, tone, size, dot, className, title }) => {
  return (
    <span className={badgeVariants({ tone, size, className })} title={title}>
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dotColor[tone ?? 'slate']}`} aria-hidden />}
      {children}
    </span>
  );
};

export default Badge;
