'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from '@/lib/motion';
import { Share2, Check, MessageCircle } from 'lucide-react';
import type { CartLineItem } from './CartWidgets';

// ═══════════════════════════════════════════════════════════════════
// 🔗 CART SHARE — səbəti WhatsApp/native share ilə paylaş
// Endirim və məhsul siyahısını hazır mətn formatında göndərir.
// ═══════════════════════════════════════════════════════════════════
export const CartShareButton = ({
  items,
  total,
  compact = false,
}: {
  items: CartLineItem[];
  total: number;
  compact?: boolean;
}) => {
  const [shared, setShared] = useState(false);

  const buildText = () => {
    const lines = items.slice(0, 8).map((i) => `• ${i.name}${i.variant ? ` (${i.variant})` : ''} × ${i.qty}`);
    const more = items.length > 8 ? `\n… və daha ${items.length - 8} məhsul` : '';
    return [
      '🧺 *Yaylaq səbəti*',
      '',
      ...lines,
      more,
      '',
      `💰 Yekun: ${total.toFixed(2)} ₼`,
      '',
      'Təbii kənd məhsulları — yaylaq.com',
    ].join('\n');
  };

  const handleShare = async () => {
    const text = buildText();
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Yaylaq səbətim', text });
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
      }
      setShared(true);
      setTimeout(() => setShared(false), 1800);
    } catch {
      // istifadəçi paylaşımı ləğv etdi — səssiz keç
    }
  };

  return (
    <div className="relative inline-flex">
      <motion.button
        whileTap={{ scale: 0.92 }}
        type="button"
        onClick={handleShare}
        aria-label="Səbəti paylaş"
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border-2 transition-all active:scale-95 ${
          compact
            ? 'h-10 px-3 text-[11px] font-black border-store-line bg-store-surface text-store-ink hover:border-emerald-300'
            : 'min-h-11 px-4 text-xs font-black border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
        } ${shared ? 'border-emerald-400 bg-emerald-100' : ''}`}
      >
        {shared ? (
          <>
            <Check className="w-4 h-4 text-emerald-600" /> Paylaşıldı
          </>
        ) : (
          <>
            <Share2 className="w-4 h-4" />
            <span className="hidden sm:inline">Səbəti paylaş</span>
            <MessageCircle className="w-3.5 h-3.5 sm:hidden" />
          </>
        )}
      </motion.button>
      <AnimatePresence>
        {shared && (
          <motion.span
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white shadow-lg"
          >
            Link hazırlandı ✓
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
};
