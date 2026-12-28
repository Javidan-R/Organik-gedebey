'use client';

import { motion } from '@/lib/motion';
import { MessageCircle, Phone } from 'lucide-react';
import type { StorefrontConfig } from '@/lib/types';

type MobileActionsProps = {
  config: StorefrontConfig & { contactPhone: string };
};

export function MobileHeaderActions({ config }: MobileActionsProps) {
  const phone = config.contactPhone || '+994775878588';
  const whatsappNumber = phone.replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/${whatsappNumber}`;

  return (
    <div className="flex items-center gap-1.5">
      <motion.a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="WhatsApp ilə yaz"
        whileHover={{ y: -2, scale: 1.06 }}
        whileTap={{ scale: 0.92 }}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#e8cd82]/35 bg-[#1a402d] text-[#e8cd82] transition-colors hover:bg-[#0e2419]"
      >
        <MessageCircle className="relative z-10 h-4 w-4" aria-hidden="true" />
      </motion.a>

      <motion.a
        href={`tel:${phone}`}
        aria-label="Zəng et"
        whileHover={{ y: -2, scale: 1.06 }}
        whileTap={{ scale: 0.92 }}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#0e2419]/15 bg-[#efeae0] text-[#0e2419] transition-colors hover:bg-[#e8cd82]"
      >
        <Phone className="relative z-10 h-4 w-4" aria-hidden="true" />
      </motion.a>
    </div>
  );
}