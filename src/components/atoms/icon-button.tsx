// src/components/atoms/icon-button.tsx
'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

const iconButtonVariants = cva(
  'inline-flex items-center justify-center rounded-lg transition-colors disabled:opacity-40 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400',
  {
    variants: {
      tone: {
        neutral: 'bg-slate-100 text-slate-600 hover:bg-slate-200',
        emerald: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200',
        amber: 'bg-amber-100 text-amber-700 hover:bg-amber-200',
        red: 'bg-red-100 text-red-600 hover:bg-red-200',
        ghost: 'text-slate-500 hover:bg-slate-100 hover:text-slate-700',
      },
      size: {
        xs: 'h-7 w-7 p-1',
        sm: 'h-8 w-8 p-1.5',
        md: 'h-10 w-10 p-2',
        lg: 'h-11 w-11 p-2.5',
      },
      rounded: {
        md: 'rounded-lg',
        full: 'rounded-full',
      },
    },
    defaultVariants: { tone: 'neutral', size: 'md', rounded: 'md' },
  }
);

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>,
    VariantProps<typeof iconButtonVariants> {
  /** Lucide və ya istənilən ikon — məcburi aria-label ilə birlikdə */
  icon: ReactNode;
  'aria-label': string;
  tooltip?: string;
}

/** Kiçik ikon düyməsi — cədvəl sətirləri, kart küncləri, alət paneli üçün */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ icon, tone, size, rounded, className, tooltip, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      title={tooltip}
      className={iconButtonVariants({ tone, size, rounded, className })}
      {...props}
    >
      {icon}
    </button>
  )
);

IconButton.displayName = 'IconButton';
export default IconButton;
export { iconButtonVariants };
