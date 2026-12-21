import type { ComponentPropsWithoutRef } from 'react';

export function SectionTitle({ as: Heading = 'h2', className, ...props }: {
  as?: 'h1' | 'h2' | 'h3';
} & ComponentPropsWithoutRef<'h2'>) {
  return <Heading className={['ui-section-title', 'text-ui-ink', className].filter(Boolean).join(' ')} {...props} />;
}
