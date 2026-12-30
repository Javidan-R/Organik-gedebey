'use client';

import { useId, type CSSProperties } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Image from '@/components/StorefrontImage';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBasket,
  Utensils,
} from 'lucide-react';
import type { Product } from '@/types/products';
import { getFirstImageUrl } from '@/utils/product';
import { formatAzeriMoney } from '@/lib/format-money';
import { useTablePlanner, type TableChoice, type TablePlanner } from './useTablePlanner';
import styles from './table-planner.module.css';

function TableOccasions({ planner }: { planner: TablePlanner }) {
  return (
    <div className={styles.occasionRail} role="group" aria-label="Süfrə növünü seçin">
      {planner.tabs.map(({ id, label, icon: Icon }, index) => (
        <button
          key={id}
          type="button"
          aria-pressed={planner.activeId === id}
          className={styles.occasion}
          style={{ '--oi': index } as CSSProperties}
          onClick={() => planner.selectOccasion(id)}
        >
          <Icon size={20} aria-hidden="true" />
          <span>{label}</span>
          {planner.activeId === id && <Check className={styles.occasionCheck} size={16} aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

function TablePhoto({ planner }: { planner: TablePlanner }) {
  return (
    <div className={styles.feature}>
      <div className={styles.featureImage}>
        <Image
          key={planner.photo}
          src={planner.photo}
          fallback={planner.occasion.photo}
          alt=""
          fill
          sizes="(max-width: 767px) 95vw, 36vw"
          className={styles.photo}
        />
      </div>
      <div className={styles.featureCopy}>
        <p className={styles.featureEyebrow}>{planner.occasion.eyebrow}</p>
        <h3>{planner.template?.name || planner.occasion.title}</h3>
        <p>{planner.template?.description || planner.occasion.text}</p>
        <Link href="/baskets/build" className={styles.featureLink}>
          Öz səbətini qur <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

function ChoiceRow({ choice, index = 0, checked, onToggle, onPick }: {
  choice: TableChoice;
  index?: number;
  checked: boolean;
  onToggle: () => void;
  onPick: (patch: { variantId?: string; quantity?: number }) => void;
}) {
  const { product, offer, quantity, maxQuantity, variants } = choice;
  const available = Boolean(offer.variant && offer.available && offer.stock >= quantity);
  const selected = checked && available;
  const unit = offer.variant?.unit || product.unit || 'ədəd';
  const activeVariantId = offer.variant?.id;

  return (
    <div className={styles.choiceCard} data-selected={selected} data-unavailable={!available} style={{ '--ci': index } as CSSProperties}>
      <label className={styles.choice} data-selected={selected} data-unavailable={!available}>
        <input
          type="checkbox"
          className={styles.checkbox}
          checked={selected}
          disabled={!available}
          aria-label={`${product.name} — süfrəyə daxil et`}
          onChange={onToggle}
        />
        <span className={styles.choiceImage}>
          <Image
            src={getFirstImageUrl(product)}
            alt=""
            fill
            sizes="88px"
            className={styles.productPhoto}
          />
        </span>
        <span className={styles.choiceInfo}>
          <strong className={styles.productName}>{product.name}</strong>
          {variants.length <= 1 && offer.variant?.name && <span className={styles.variantName}>{offer.variant.name}</span>}
          <span className={styles.productMeta}>
            <span className={styles.unitPrice}>{formatAzeriMoney(offer.price)} / {unit}</span>
            {offer.stock > 0 && <span className={styles.stockCount}>Stokda {offer.stock}</span>}
            {!available && <span className={styles.stockWarning}>Stok kifayət deyil</span>}
          </span>
        </span>
        <span className={styles.choiceAside}>
          <strong className={styles.price}>{formatAzeriMoney(offer.price * quantity)}</strong>
          <span className={styles.checkmark} aria-hidden="true">{selected && <Check size={15} strokeWidth={3} />}</span>
        </span>
      </label>
      <div className={styles.choiceControls}>
        {variants.length > 1 && (
          <div className={styles.variants} role="group" aria-label={`${product.name} — variant seçimi`}>
            {variants.map(variant => (
              <button
                key={variant.id}
                type="button"
                className={styles.variantChip}
                aria-pressed={variant.id === activeVariantId}
                disabled={!variant.available}
                onClick={() => onPick({ variantId: variant.id })}
              >
                {variant.name}
                <span>{formatAzeriMoney(variant.price)}</span>
              </button>
            ))}
          </div>
        )}
        <div className={styles.itemQty} role="group" aria-label={`${product.name} — miqdar`}>
          <button
            type="button"
            aria-label={`${product.name} miqdarını azalt`}
            disabled={quantity <= 1}
            onClick={() => onPick({ quantity: quantity - 1 })}
          >
            <Minus size={16} aria-hidden="true" />
          </button>
          <output>{quantity}<small>{unit}</small></output>
          <button
            type="button"
            aria-label={`${product.name} miqdarını artır`}
            disabled={quantity >= maxQuantity}
            onClick={() => onPick({ quantity: quantity + 1 })}
          >
            <Plus size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

function TableChoiceList({ planner }: { planner: TablePlanner }) {
  return (
    <div className={styles.selection}>
      <div className={styles.selectionHeader}>
        <div>
          <h3><ShoppingBasket size={20} aria-hidden="true" /> Süfrənin tərkibi</h3>
          <p>{planner.selected.length} / {planner.choices.length} məhsul seçilib</p>
        </div>
        <div className={styles.selectionActions}>
          <button type="button" className={styles.textButton} disabled={!planner.choices.length} onClick={planner.selectAll}>Hamısını seç</button>
          <button type="button" className={styles.textButton} disabled={!planner.selected.length} onClick={planner.clearSelection}>Seçimi təmizlə</button>
        </div>
      </div>
      <TableSummary planner={planner} />
      {planner.pending && !planner.loading && <p className={styles.notice} role="status">Məhsul məlumatları yenilənir…</p>}

      {planner.loading ? (
        <div className={styles.loading} role="status">
          <RefreshCw size={20} className={styles.spinner} aria-hidden="true" />
          Məhsullar hazırlanır…
          <div className={styles.skeleton} aria-hidden="true" />
          <div className={styles.skeleton} aria-hidden="true" />
          <div className={styles.skeleton} aria-hidden="true" />
        </div>
      ) : planner.choices.length ? (
        <div className={styles.choices} role="group" aria-label="Süfrəyə daxil edilən məhsullar">
          {planner.choices.map((choice, index) => (
            <ChoiceRow
              key={choice.key}
              index={index}
              choice={choice}
              checked={!planner.excluded.includes(choice.key)}
              onToggle={() => planner.toggleChoice(choice.key)}
              onPick={patch => planner.updateChoice(choice.key, patch)}
            />
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <ShoppingBasket size={32} aria-hidden="true" />
          <p>{planner.hasError ? 'Məhsullar yüklənmədi.' : 'Bu süfrə üçün məhsul hazırda əlçatan deyil.'}</p>
          <Link href="/products">Kataloqdan seçin <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      )}

      {planner.missingRows > 0 && (
        <p className={styles.notice} role="status">{planner.missingRows} məhsul hazırda kataloqda əlçatan deyil.</p>
      )}
      {planner.hasError && (
        <div className={styles.notice} role="status">
          <span>Bəzi məlumatları yeniləmək mümkün olmadı.</span>
          <button type="button" className={styles.textButton} onClick={planner.retry}>Yenidən yoxla</button>
        </div>
      )}

    </div>
  );
}

function TableSummary({ planner }: { planner: TablePlanner }) {
  const router = useRouter();
  const itemCount = planner.selected.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <div className={styles.summary}>
      <div className={styles.summaryHeader}>
        <div className={styles.summaryPrice}>
          <span>{itemCount} paket · {planner.quantity} süfrə dəsti</span>
          <strong aria-live="polite">{(planner.total * planner.quantity).toFixed(2)} ₼</strong>
          {planner.quantity > 1 && <span>{formatAzeriMoney(planner.total)} / dəst</span>}
        </div>
        <div className={styles.quantity} role="group" aria-label="Süfrə dəstlərinin sayı">
          <button type="button" aria-label="Dəst sayını azalt" disabled={planner.quantity <= 1} onClick={() => planner.setQuantity(planner.quantity - 1)}>
            <Minus size={18} />
          </button>
          <output aria-live="polite">{planner.quantity}</output>
          <button type="button" aria-label="Dəst sayını artır" disabled={planner.quantity >= planner.remainingSets || !planner.canAdd} onClick={() => planner.setQuantity(planner.quantity + 1)}>
            <Plus size={18} />
          </button>
        </div>
      </div>
      {planner.selected.length > 0 && (
        <p className={styles.availability} data-available={planner.remainingSets > 0}>
          {planner.remainingSets > 0
            ? `Daha ${planner.remainingSets} dəst əlavə edə bilərsiniz`
            : 'Seçiminiz üzrə mövcud stok həddinə çatmısınız.'}
        </p>
      )}
      <button type="button" disabled={!planner.canAdd} onClick={planner.addSelection} className={styles.addButton}>
        <ShoppingBasket size={20} aria-hidden="true" />
        <span>Süfrəni səbətə əlavə et</span>
        <ArrowRight size={19} aria-hidden="true" />
      </button>
      <button type="button" disabled={!planner.canAdd} onClick={() => { if ((planner.addSelection() ?? 0) > 0) router.push('/cart?openCheckout=1'); }} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#ad531b] px-4 font-bold text-white disabled:opacity-40">İndi al <ArrowRight size={18} /></button>
      {planner.pending && <p className={styles.availability} role="status">Stok və qiymətlər yoxlanılır…</p>}
      {planner.status && (
        <div className={styles.result} role="status" data-success={planner.status.added > 0}>
          <span>{planner.status.added > 0 && <Check size={17} aria-hidden="true" />}{planner.status.message}</span>
          {planner.status.added > 0 && <Link href="/cart">Səbətə bax <ChevronRight size={16} aria-hidden="true" /></Link>}
        </div>
      )}
    </div>
  );
}

export function HomeTablePlanner({ products, anchorId = 'table-planner' }: {
  products: Product[];
  anchorId?: string | null;
}) {
  const titleId = useId();
  const planner = useTablePlanner(products);

  return (
    <section id={anchorId ?? undefined} className={styles.planner} aria-labelledby={titleId}>
      <header className={styles.header}>
        <span className={styles.eyebrow}><Utensils size={15} aria-hidden="true" /> Süfrə planlayıcısı</span>
        <h2 id={titleId}>Bu gün hansı süfrə açılsın?</h2>
        <p>Sevdiyiniz məhsulları seçin və süfrənizi bir dəst kimi səbətə əlavə edin.</p>
      </header>
      <TableOccasions planner={planner} />
      <div className={styles.layout}>
        <TableChoiceList planner={planner} />
        <TablePhoto planner={planner} />
      </div>
    </section>
  );
}
