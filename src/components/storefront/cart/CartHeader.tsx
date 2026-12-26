'use client';

import Link from 'next/link';
import { ArrowLeft, ShoppingBasket, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

export function CartHeader({ itemCount, total, onClear, share }: {
  itemCount: number;
  total: number;
  onClear: () => void;
  share?: ReactNode;
}) {
  return (
    <header className="cart-header">
      <div className="cart-header-inner">
        <div className="cart-header-toolbar">
          <Link href="/products" className="cart-back-link">
            <ArrowLeft size={17} aria-hidden="true" /> Alış-verişə davam et
          </Link>
          <div className="cart-header-tools">
            {share}
            <button type="button" className="cart-header-icon" onClick={onClear} aria-label="Səbəti təmizlə">
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="cart-header-main">
          <span className="cart-header-emblem"><ShoppingBasket size={26} aria-hidden="true" /></span>
          <div className="cart-header-label">
            <h1>Səbətim</h1>
            <p>{itemCount} məhsul</p>
          </div>
          <div className="cart-header-total">
            <span>Məhsul cəmi</span>
            <strong>{total.toFixed(2)} ₼</strong>
          </div>
        </div>
      </div>
    </header>
  );
}
