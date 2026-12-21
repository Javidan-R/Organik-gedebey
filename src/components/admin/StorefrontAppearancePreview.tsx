import type { CSSProperties } from 'react';
import { ShoppingBag } from 'lucide-react';
import { resolveStorefrontAppearance, type StorefrontAppearance } from '@/lib/storefront/appearance';

export function StorefrontAppearancePreview({ settings }: { settings: StorefrontAppearance }) {
  const { attributes, variables } = resolveStorefrontAppearance(settings);

  return (
    <figure className="storefront-palette rounded-store border border-store-line p-store"
      style={variables as CSSProperties} {...attributes}>
      <figcaption className="mb-2 text-xs font-semibold text-store-muted">Vitrin önizləməsi</figcaption>
      <div className="grid gap-store rounded-store border border-store-line bg-store-surface p-store shadow-store">
        <div>
          <p className="font-yaylaq-display text-2xl font-semibold text-store-ink">Yaylaq bazarı</p>
          <p className="mt-1 text-sm text-store-muted">Bölgəni seçin, süfrəniz üçün məhsulları kəşf edin.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="storefront-buy-button inline-flex items-center gap-2 px-3">
            <ShoppingBag size={15} aria-hidden="true" /> Səbətə əlavə et
          </span>
          <span className="storefront-accent-button inline-flex items-center px-3">Məhsulları kəşf et</span>
        </div>
      </div>
    </figure>
  );
}
