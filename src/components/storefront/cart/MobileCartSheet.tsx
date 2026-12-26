'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ChevronUp, ArrowRight, X } from 'lucide-react';
import { CartSummary } from './CartSummary';
import type { ComponentProps } from 'react';

type Props = ComponentProps<typeof CartSummary> & { itemCount: number };

export function MobileCartSheet({ itemCount, ...summary }: Props) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const total = summary.quote ? (summary.quote.subtotal - summary.quote.discount) / 100 : summary.total;

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      if (element.open) element.close();
      document.body.style.overflow = previous;
    };
  }, [open]);

  function checkout() {
    setOpen(false);
    summary.onCheckout();
  }

  return (
    <>
      <div className="cart-mobile-bar">
        <button type="button" className="cart-mobile-total" onClick={() => setOpen(true)} aria-expanded={open}>
          <span>{itemCount} ədəd · Məhsul cəmi <ChevronUp size={14} aria-hidden="true" /></span>
          <strong>{total.toFixed(2)} ₼</strong>
        </button>
        <button type="button" className="storefront-buy-button cart-mobile-cta"
          disabled={summary.belowMinimum || summary.checkoutDisabled} onClick={summary.onCheckout}>
          Sifarişi tamamla <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
      <dialog ref={dialog} className="cart-sheet" aria-labelledby={heading}
        onCancel={event => { event.preventDefault(); setOpen(false); }}
        onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}>
        {open && <div className="cart-sheet-inner">
          <header className="cart-sheet-heading">
            <h2 id={heading}>Sifariş detalları</h2>
            <button type="button" className="cart-icon-button" aria-label="Bağla" onClick={() => setOpen(false)}><X size={20} /></button>
          </header>
          <div className="cart-sheet-scroll">
            <CartSummary {...summary} onCheckout={checkout} />
          </div>
        </div>}
      </dialog>
    </>
  );
}
