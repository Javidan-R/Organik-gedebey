import type { ComponentPropsWithoutRef } from 'react';

const layouts = {
  content: 'ui-page',
  full: 'min-w-0 w-full',
  workspace: 'ui-workspace',
} as const;

export function PageContent({ layout = 'content', as: Element = 'main', className, ...props }: {
  layout?: keyof typeof layouts;
  as?: 'main' | 'div';
} & ComponentPropsWithoutRef<'main'>) {
  const classes = [layouts[layout], className].filter(Boolean).join(' ');
  return <Element className={classes} {...props} />;
}
