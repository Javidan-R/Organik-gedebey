// src/components/atoms/section-header.tsx
import { cva, type VariantProps } from 'class-variance-authority';
import type { FC, ReactNode } from 'react';

const headerVariants = cva('flex items-center gap-2 font-bold text-slate-800', {
  variants: {
    size: {
      sm: 'text-sm',
      md: 'text-base',
      lg: 'text-lg',
      xl: 'text-xl',
    },
    align: {
      start: 'justify-start',
      between: 'justify-between',
    },
  },
  defaultVariants: { size: 'md', align: 'start' },
});

export interface SectionHeaderProps extends VariantProps<typeof headerVariants> {
  title: ReactNode;
  icon?: ReactNode;
  /** Başlığın sağında göstərilən əmsal/sayğac/action slot */
  action?: ReactNode;
  subtitle?: ReactNode;
  className?: string;
}

/** Bölmə başlığı — "icon + başlıq + action" naxışının vahid forması (koddakı 24+ təkrarı əvəz edir) */
export const SectionHeader: FC<SectionHeaderProps> = ({
  title,
  icon,
  action,
  subtitle,
  size,
  align,
  className,
}) => (
  <div className={className}>
    <div className={headerVariants({ size, align: action ? 'between' : align })}>
      <div className="flex items-center gap-2 min-w-0">
        {icon && <span className="shrink-0 text-emerald-600">{icon}</span>}
        <div className="min-w-0">
          <h3 className="truncate">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs font-medium text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  </div>
);

export { headerVariants };
export default SectionHeader;
