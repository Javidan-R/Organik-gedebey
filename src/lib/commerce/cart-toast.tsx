'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, ShoppingBasket, TriangleAlert } from 'lucide-react';
import './cart-toast.css';

export function CartToastCard({ label, added, requested, onNavigate }: {
  label: string;
  added: number;
  requested: number;
  onNavigate: () => void;
}) {
  const partial = added < requested;
  return (
    <div className={`sf-cart-toast${partial ? ' sf-cart-toast--partial' : ''}`} role="status" aria-live="polite" data-partial={partial || undefined}>
      <span className="sf-cart-toast-badge" aria-hidden="true">
        <ShoppingBasket size={18} />
        <Check size={11} className="sf-cart-toast-badge-check" />
      </span>
      <span className="sf-cart-toast-body">
        <strong>{label}</strong>
        <small>
          {partial
            ? `Mövcud stokdan ${added} ədəd əlavə edildi`
            : `${added} ədəd səbətə əlavə edildi`}
        </small>
      </span>
      <Link href="/cart" className="sf-cart-toast-cta" onClick={onNavigate}>
        Səbət
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
      <span className="sf-cart-toast-progress" aria-hidden="true" />
    </div>
  );
}

export function CartToastError({ message }: { message: string }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLeaving(true), 2600);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className={`sf-cart-toast sf-cart-toast--error${leaving ? ' is-leaving' : ''}`} role="alert">
      <span className="sf-cart-toast-badge sf-cart-toast-badge--error" aria-hidden="true">
        <TriangleAlert size={18} />
      </span>
      <span className="sf-cart-toast-body">
        <strong>Əlavə edilmədi</strong>
        <small>{message}</small>
      </span>
    </div>
  );
}
