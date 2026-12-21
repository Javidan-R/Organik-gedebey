import type { ReactNode } from 'react';

export default function StorefrontTemplate({ children }: { children: ReactNode }) {
  return <div className="storefront-page">{children}</div>;
}
