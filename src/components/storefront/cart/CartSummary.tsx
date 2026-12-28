'use client';

import Link from 'next/link';
import { useApp } from '@/lib/store';
import { storefrontContacts } from '@/lib/storefront-contact';
import { motion } from '@/lib/motion';
import {
  CreditCard,
  ChevronRight,
  Lock,
  Gift,
  MessageCircle,
} from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { SavingsBadge, PaymentMethods, type CartLineItem } from './CartWidgets';
import { DeliveryEstimate } from './DeliveryEstimate';

export interface BasketPriceQuote {
  subtotal: number;
  discount: number;
  introOffer?: { remaining: number; limit: number; percent: number; freeDeliveryMin: number };
}

const money = (cents: number) => `${(cents / 100).toFixed(2)} ₼`;

// ═══════════════════════════════════════════════════════════════════
// 🧾 ORDER SUMMARY PANEL — sağ sütun xülasə kartı
// ═══════════════════════════════════════════════════════════════════
export const CartSummary = ({
  items,
  total,
  totalSavings,
  isAuthenticated,
  quote,
  quoteFetching,
  quoteError,
  onRetryQuote,
  belowMinimum,
  checkoutDisabled = false,
  minOrderAmount,
  onCheckout,
}: {
  items: CartLineItem[];
  total: number;
  totalSavings: number;
  isAuthenticated: boolean;
  quote?: BasketPriceQuote;
  quoteFetching: boolean;
  quoteError: boolean;
  onRetryQuote: () => void;
  belowMinimum: boolean;
  checkoutDisabled?: boolean;
  minOrderAmount: number;
  onCheckout: () => void;
}) => {
  const config = useApp(state => state.storefrontConfig);
  const contact = storefrontContacts(config).links.find(link => link.label === 'WhatsApp');
  const contactHref = contact ? `${contact.href}?text=${encodeURIComponent('Salam, səbətim haqqında məlumat almaq istəyirəm')}` : undefined;
  return (
  <div className="cart-summary">
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="ui-panel cart-summary-panel"
    >
      <h2 className="cart-summary-title">
        <CreditCard className="w-5 h-5 text-emerald-600" />
        Sifariş Xülasəsi
      </h2>

      {totalSavings > 0 && (
        <div className="mb-3">
          <SavingsBadge saved={totalSavings} />
        </div>
      )}

      <div className="space-y-2 mb-4 max-h-48 overflow-y-auto pr-1">
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-2.5 text-xs">
            <span className="relative size-9 shrink-0 overflow-hidden rounded-lg border border-ui-line bg-ui-tint">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.image || '/placeholder.jpg'} alt="" loading="lazy" className="h-full w-full object-cover" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-ui-ink break-words">
                {item.name}
              </p>
              <p className="text-[10px] text-gray-500">
                {item.qty} × {item.price.toFixed(2)} ₼
              </p>
            </div>
            <p className="font-black text-gray-900 whitespace-nowrap">
              {(item.price * item.qty).toFixed(2)} ₼
            </p>
          </div>
        ))}
      </div>

      <div className="space-y-2.5 pt-3 border-t-2 border-store-line">
        <div className="cart-price-row">
          <span className="text-gray-500 font-semibold">
            Məhsul cəmi
          </span>
          <span className="font-bold">{quote ? money(quote.subtotal) : `${total.toFixed(2)} ₼`}</span>
        </div>
        <DeliveryEstimate subtotal={quote ? quote.subtotal / 100 : total} compact />
        {quote && quote.discount > 0 ? (
          <div className="cart-discount-panel">
            <div className="cart-price-row text-xs font-semibold">
              <span className="flex min-w-0 items-start gap-2"><Gift size={16} className="shrink-0" /> İlk {quote.introOffer?.limit ?? 3} sifarişə {quote.introOffer?.percent ?? 10}% endirim{quote.introOffer && quote.introOffer.remaining > 0 ? ` · ${quote.introOffer.remaining} qalıb` : ''}</span>
              <span>−{money(quote.discount)}</span>
            </div>
            <div className="cart-price-row mt-3 border-t border-ui-line pt-3">
              <span className="text-xs">Endirimli məhsul cəmi</span>
              <span className="flex flex-wrap justify-end gap-1"><del className="text-xs opacity-75">{money(quote.subtotal)}</del><strong className="text-lg">{money(quote.subtotal - quote.discount)}</strong></span>
            </div>
          </div>
        ) : !isAuthenticated ? (
          <p className="text-xs text-gray-600">İlk sifarişlərinizə endirim və pulsuz çatdırılma imkanı var. Endirimi görmək üçün hesabınıza daxil olun.</p>
        ) : quoteFetching ? (
          <p className="text-xs text-gray-600">Endirim yoxlanılır…</p>
        ) : quoteError && (
          <button type="button" onClick={onRetryQuote} className="text-xs text-emerald-800 underline">Endirimi yenidən yoxla</button>
        )}
        {isAuthenticated && quote?.introOffer && quote.introOffer.remaining > 0 && quote.discount === 0 && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2 text-[11px] font-semibold text-emerald-800">
            <Gift size={14} className="shrink-0" />
            İlk {quote.introOffer.limit} çatdırılmış sifarişinizə {quote.introOffer.percent}% endirim
            {quote.introOffer.freeDeliveryMin > 0 ? ` və ${quote.introOffer.freeDeliveryMin} ₼-dən yuxarıda pulsuz çatdırılma` : ' və pulsuz çatdırılma'} qalır
          </div>
        )}
        <p className="text-xs text-ui-muted">Çatdırılma haqqı ünvan və ya təhvil üsulu seçildikdə göstərilir.</p>

      </div>

      <Button
        onClick={onCheckout}
        disabled={belowMinimum || checkoutDisabled}
        title={belowMinimum ? `Minimum sifariş: ${minOrderAmount.toFixed(2)} ₼` : undefined}
        variant="primary"
        className="storefront-buy-button w-full min-h-12 mt-5 px-3 py-3 text-sm font-bold relative group whitespace-normal disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <span className="relative flex min-w-0 items-center justify-center gap-1 text-center">
          <Lock className="w-4 h-4 shrink-0" />
          {belowMinimum ? 'Minimum sifariş tamamlanmayıb' : 'Sifarişi Tamamla'}
          <ChevronRight className="w-5 h-5 shrink-0 group-hover:translate-x-1 transition-transform" />
        </span>
      </Button>

      <div className="mt-3">
        <PaymentMethods />
      </div>

      {contactHref && <Link
        href={contactHref}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 mt-3 text-xs text-gray-600 hover:text-emerald-600 transition-colors font-semibold"
      >
        <MessageCircle className="w-3.5 h-3.5" />
        WhatsApp ilə soruşun
      </Link>}

      <div className="mt-4 p-3 bg-gradient-to-br from-store-tint to-store-surface rounded-xl border-2 border-store-line">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <div>
            <p className="text-[11px] font-black text-emerald-800">
              Təhlükəsiz Ödəniş
            </p>
            <p className="text-[9px] text-emerald-600 font-semibold">
              Qapıda nağd və ya köçürmə ilə
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  </div>
);
};
