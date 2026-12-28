'use client';

import { useId, useMemo, useState } from 'react';
import { Box, Check, ChevronDown, ChevronUp, Star } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { basketComposition, basketTextContents, type BasketCompositionRow } from '@/lib/commerce/basket-composition';
import { formatAzeriMoney } from '@/lib/format-money';
import type { Basket } from '@/types/basket';
import type { Product } from '@/types/products';
import styles from './basket-composition.module.css';

function CompositionProduct({ row, showRetailPrices }: {
  row: BasketCompositionRow;
  showRetailPrices: boolean;
}) {
  return (
    <li className={styles.product}>
      <span className={styles.photo}>
        {row.image ? (
          <Image src={row.image} alt="" fill sizes="56px" className={styles.image} />
        ) : (
          <Box size={22} aria-hidden="true" />
        )}
      </span>
      <div className={styles.productInfo}>
        <strong className={styles.name}>{row.name}</strong>
        {row.variantName && <span className={styles.variant}>{row.variantName}</span>}
        {row.origin && <span className={styles.origin}>{row.origin}</span>}
        {row.highlight && (
          <span className={styles.highlight}><Star size={12} aria-hidden="true" /> Seçilmiş məhsul</span>
        )}
      </div>
      <div className={styles.amount}>
        <strong className={styles.quantity}>×{row.qty}</strong>
        {row.unit && <span className={styles.unit}>{row.unit}</span>}
        {showRetailPrices && row.lineTotal !== null && (
          <span className={styles.retailPrice}>{formatAzeriMoney(row.lineTotal)}</span>
        )}
      </div>
    </li>
  );
}

function CompositionNotes({ notes }: { notes: string[] }) {
  if (!notes.length) return null;
  return (
    <ul className={styles.notes}>
      {notes.map((note, index) => (
        <li key={`${index}-${note}`}>
          <Check size={16} aria-hidden="true" />
          <span>{note}</span>
        </li>
      ))}
    </ul>
  );
}

export function BasketCompositionList({
  basket,
  variantId,
  products,
  compact = false,
  showRetailPrices = false,
  onViewAll,
}: {
  basket: Basket;
  variantId?: string;
  products: readonly Product[];
  compact?: boolean;
  showRetailPrices?: boolean;
  onViewAll?: () => void;
}) {
  const id = useId();
  const rows = useMemo(
    () => basketComposition(basket, variantId, products),
    [basket, variantId, products],
  );
  const notes = useMemo(
    () => basketTextContents(basket, variantId),
    [basket, variantId],
  );
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const identity = `${basket.id}:${variantId ?? 'default'}`;
  const expanded = !compact || expandedKey === identity;
  const limit = expanded ? Infinity : 3;
  const visibleRows = rows.slice(0, limit);
  const visibleNotes = notes.slice(0, expanded ? Infinity : Math.max(0, limit - visibleRows.length));
  const hidden = rows.length + notes.length - visibleRows.length - visibleNotes.length;

  return (
    <section className={styles.composition} data-compact={compact} aria-labelledby={id}>
      <header className={styles.header}>
        <div>
          <h3 id={id}><Box size={19} aria-hidden="true" /> Səbətin tərkibi</h3>
          <p>{rows.length ? `${rows.length} məhsul növü` : notes.length ? `${notes.length} tərkib qeydi` : 'Tərkib məlumatı'}</p>
        </div>
        {showRetailPrices && rows.length > 0 && (
          <span className={styles.priceCaption}>Ayrı-ayrı qiymətlər</span>
        )}
      </header>

      <div id={`${id}-items`} className={styles.body}>
        {visibleRows.length > 0 && (
          <ul className={styles.products}>
            {visibleRows.map(row => <CompositionProduct key={row.key} row={row} showRetailPrices={showRetailPrices} />)}
          </ul>
        )}
        {visibleNotes.length > 0 && (
          <div className={styles.noteGroup}>
            {rows.length > 0 && <h4>Tərkib qeydləri</h4>}
            <CompositionNotes notes={visibleNotes} />
          </div>
        )}
        {!rows.length && !notes.length && <p className={styles.empty}>Bu paket üçün tərkib hələ qeyd edilməyib.</p>}
      </div>

      {compact && (hidden > 0 || expandedKey === identity || onViewAll) && (
        <div className={styles.actions}>
          {(hidden > 0 || expandedKey === identity) && (
            <button
              type="button"
              aria-expanded={expandedKey === identity}
              aria-controls={`${id}-items`}
              onClick={() => setExpandedKey(expandedKey === identity ? null : identity)}
            >
              {expandedKey === identity ? <>Daha az göstər <ChevronUp size={16} /></> : <>{hidden} əlavə tərkibə bax <ChevronDown size={16} /></>}
            </button>
          )}
          {onViewAll && <button type="button" onClick={onViewAll}>Ətraflı bax</button>}
        </div>
      )}
    </section>
  );
}
