'use client';

import { motion } from '@/lib/motion';
import { Truck, PartyPopper, Info } from 'lucide-react';
import { useApp } from '@/lib/store';
import { estimateDelivery } from '@/lib/commerce/delivery';

export { estimateDelivery as deliveryEstimate };

export const DeliveryEstimate = ({
  subtotal,
  compact = false,
}: {
  subtotal: number;
  compact?: boolean;
}) => {
  const configuredThreshold = useApp(state => state.storefrontConfig.freeShippingThreshold);
  const policy = useApp(state => state.storefrontConfig.deliveryPolicy);
  const { fee, remaining, free, percent: pct } = estimateDelivery(subtotal, configuredThreshold, policy, "Gün ərzində");

  if (compact) {
    return (
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 font-semibold text-gray-600">
          <Truck className="w-3.5 h-3.5 text-emerald-600" />
          Təxmini çatdırılma
        </span>
        <span className={`font-black ${free ? 'text-emerald-600' : 'text-gray-800'}`}>
          {free ? 'Pulsuz' : `~${fee.toFixed(2)} ₼`}
        </span>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-2xl border-2 p-3.5 ${
        free
          ? 'bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200'
          : 'bg-store-surface border-store-line'
      }`}
    >
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
          free ? 'bg-emerald-500 text-white' : 'bg-emerald-50 text-emerald-600'
        }`}>
          {free ? <PartyPopper className="w-5 h-5" /> : <Truck className="w-5 h-5" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black text-gray-900">
            {free ? 'Çatdırılma pulsuzdur' : `Təxmini çatdırılma: ${fee.toFixed(2)} ₼`}
          </p>
          {!free && remaining > 0 && (
            <p className="text-[11px] font-semibold text-gray-500 mt-0.5">
              {remaining.toFixed(2)} ₼-ə çatdırılma pulsuz olur
            </p>
          )}
          <div className="h-1.5 w-full rounded-full bg-gray-100 mt-2 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className={`h-full rounded-full ${free ? 'bg-emerald-500' : 'bg-gradient-to-r from-emerald-400 to-teal-500'}`}
            />
          </div>
        </div>
      </div>
      <p className="mt-2 flex items-start gap-1 text-[10px] text-gray-400 font-medium">
        <Info className="w-3 h-3 shrink-0 mt-px" />
        Gün ərzində çatdırılma pulsuzdur. Konkret saat pəncərəsi ödənişlidir.
      </p>
    </motion.div>
  );
};
