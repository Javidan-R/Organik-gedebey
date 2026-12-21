// src/components/atoms/card.tsx
import { cva, type VariantProps } from 'class-variance-authority';
import type { FC, HTMLAttributes, ReactNode } from 'react';

const cardVariants = cva('bg-ui-surface', {
  variants: {
    variant: {
      // Kodbazda ən çox təkrarlanan 4 naxış bir yerdə:
      default: 'ui-panel',
      soft: 'ui-panel',
      flat: 'rounded-ui-sm border border-ui-line',
      glass: 'rounded-ui border border-white/60 bg-white/70 backdrop-blur-md shadow-sm',
      elevated: 'rounded-ui border border-ui-line shadow-ui-raised hover:shadow-ui-raised transition-shadow',
      emerald: 'rounded-ui border border-emerald-100 bg-emerald-50/40',
      amber: 'rounded-ui border border-amber-100 bg-amber-50/40',
      dark: 'rounded-ui border border-slate-800 bg-slate-900 text-white',
    },
    padding: {
      none: '',
      sm: 'p-3',
      md: 'p-4',
      lg: 'p-5',
      xl: 'p-6',
    },
    interactive: {
      true: 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-ui-raised cursor-pointer',
    },
  },
  defaultVariants: { variant: 'default', padding: 'md' },
});

export interface CardProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {
  children: ReactNode;
}

/** LiftRaised kart — bütün "bg-white rounded-* border shadow" naxışlarının vahid mənbəyi */
export const Card: FC<CardProps> = ({ children, variant, padding, interactive, className, ...props }) => (
  <div className={cardVariants({ variant, padding, interactive, className })} {...props}>
    {children}
  </div>
);

/** Köhnə `.card-pad` ilə geriyə uyğunluq üçün alias */
export const CardPad: FC<CardProps> = (props) => <Card {...props} variant="soft" />;

export { cardVariants };
export default Card;
