'use client';

import { motion } from '@/lib/motion';
import { PackageCheck, ShoppingBag, Users } from 'lucide-react';
import { useStorefrontActivity } from './StorefrontActivity';

/**
 * Sosial sübut zolağı — bütün storefront səhifələrində footer üzərində.
 * Real ölçülən rəqəmlər: bütün zamanların təhvil olunmuş sifarişləri
 * + son 24 saatın təsdiqlənmiş sifarişləri + canlı aktiv sessiyalar.
 * Rəqəm 0 olduqda zolaq render olunmur (uydurma sosial sübut yoxdur).
 */
export function StorefrontSocialProof() {
  const { data, isError } = useStorefrontActivity('storefront');
  if (isError || !data || data.scope !== 'storefront') return null;

  const delivered = data.deliveredTotal ?? 0;
  const liveOrders = data.confirmedOrders24h ?? 0;
  const visitors = data.activeSessions ?? 0;
  if (delivered <= 0 && liveOrders <= 0 && visitors <= 0) return null;

  const items = [
    delivered > 0 && {
      icon: PackageCheck,
      text: `${delivered.toLocaleString('az-AZ')} sifariş təhvil verildi`,
    },
    liveOrders > 0 && {
      icon: ShoppingBag,
      text: `Son 24 saatda ${liveOrders} yeni sifariş`,
      pulse: true,
    },
    visitors > 0 && {
      icon: Users,
      text: `Hazırda ${visitors} nəfər saytdadır`,
    },
  ].filter(Boolean) as { icon: typeof PackageCheck; text: string; pulse?: boolean }[];

  return (
    <div className="border-y border-emerald-100 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-6 gap-y-1.5 px-4 py-2.5">
        {items.map((item, i) => (
          <motion.span
            key={item.text}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-900 sm:text-xs"
          >
            <item.icon size={14} className="text-emerald-600" aria-hidden="true" />
            {item.text}
            {item.pulse && (
              <span className="relative flex size-1.5" aria-hidden="true">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />
                <span className="relative inline-flex size-1.5 rounded-full bg-emerald-600" />
              </span>
            )}
          </motion.span>
        ))}
      </div>
    </div>
  );
}
