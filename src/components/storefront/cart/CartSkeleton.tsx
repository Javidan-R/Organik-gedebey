'use client';

import { motion } from '@/lib/motion';

// ═══════════════════════════════════════════════════════════════════
// ⏳ CART SKELETON — hydration/loading vəziyyəti üçün shimmer layout
// Real layout-a uyğun: header + kartlar + xülasə sütunu
// ═══════════════════════════════════════════════════════════════════
const Shimmer = ({ className = '' }: { className?: string }) => (
  <div className={`animate-pulse rounded-xl bg-slate-200/70 ${className}`} />
);

const ItemSkeleton = () => (
  <div className="bg-store-surface rounded-2xl border-2 border-store-line p-3.5 flex gap-3.5">
    <Shimmer className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl shrink-0" />
    <div className="flex-1 space-y-2.5">
      <Shimmer className="h-4 w-3/4" />
      <Shimmer className="h-3 w-1/3" />
      <div className="flex items-end justify-between pt-1">
        <Shimmer className="h-6 w-20" />
        <Shimmer className="h-10 w-28 rounded-xl" />
      </div>
    </div>
  </div>
);

export const CartSkeleton = () => (
  <div className="min-h-screen bg-store-canvas" aria-busy="true" aria-label="Səbət yüklənir">
    {/* Header skeleton */}
    <div className="sticky top-0 z-40 bg-store-surface/90 backdrop-blur-xl border-b-2 border-store-line">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Shimmer className="w-10 h-10 rounded-xl" />
          <div className="space-y-1.5">
            <Shimmer className="h-5 w-28" />
            <Shimmer className="h-3 w-20" />
          </div>
        </div>
        <Shimmer className="w-16 h-9 rounded-xl" />
      </div>
    </div>

    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-5 space-y-4">
      {/* Banner skeletons */}
      <Shimmer className="h-16 rounded-2xl" />
      <Shimmer className="h-20 rounded-2xl" />
      <Shimmer className="h-24 rounded-2xl" />

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-3.5">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
            >
              <ItemSkeleton />
            </motion.div>
          ))}
          {/* Upsell skeleton */}
          <div className="rounded-3xl border-2 border-violet-100 bg-violet-50/50 p-4">
            <Shimmer className="h-5 w-40 mb-3" />
            <div className="flex gap-3 overflow-hidden">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="shrink-0 w-[150px] space-y-2">
                  <Shimmer className="aspect-[4/3] rounded-2xl" />
                  <Shimmer className="h-3 w-full" />
                  <Shimmer className="h-3 w-2/3" />
                  <Shimmer className="h-8 rounded-xl" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Summary skeleton */}
        <div className="hidden lg:block">
          <div className="sticky top-24 space-y-3">
            <Shimmer className="h-8 w-48" />
            <Shimmer className="h-64 rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  </div>
);
