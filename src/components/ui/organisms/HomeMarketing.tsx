'use client';

import Image from '@/components/StorefrontImage';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Mountain,
  Truck,
} from 'lucide-react';
import type { HomeSettings } from '@/lib/public-settings';
import { useBasketStore } from '@/stores/basketStore';
import { useApp } from '@/lib/store';
import { configuredFreeDeliveryThreshold } from '@/lib/commerce/rules';
import { useHydrated } from '@/hooks/useHydrated';
import { HOME_MARKET_FAQ } from '@/data/home-marketing';

export { HomeTablePlanner } from '@/components/storefront/table/HomeTablePlanner';

export function HomeDeliveryProgress() {
  const productSubtotal = useApp(s => s.cartTotal());
  const basketSubtotal = useBasketStore(s =>
    s.items.reduce((sum, item) => sum + item.price * item.quantity, 0),
  );
  const subtotal = productSubtotal + basketSubtotal;
  const ready = useHydrated();
  const current = ready ? subtotal : 0;
  const target =
    configuredFreeDeliveryThreshold(useApp(state => state.storefrontConfig.freeShippingThreshold)) +
    0.01;
  const remaining = Math.max(0, Math.round((target - current) * 100) / 100);
  const percent = Math.min(100, (current / target) * 100);

  return (
    <aside
      className="mx-auto my-6 flex w-full max-w-[1360px] flex-col gap-3 rounded-2xl border border-[#0e2419]/10 bg-[#fbf9f4] p-4 sm:flex-row sm:items-center sm:gap-5 sm:px-6"
      aria-label="Pulsuz çatdırılma üçün səbət məbləği"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#0e2419] text-[#e8cd82]">
        <Truck size={20} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <strong className="text-sm font-bold text-[#0e2419]">
          {remaining > 0 ? (
            <>
              Pulsuz çatdırılmaya{' '}
              <em className="not-italic text-[#9b6b1d]">{remaining.toFixed(2)} ₼</em> qaldı
            </>
          ) : (
            'Səbətiniz pulsuz çatdırılma həddinə çatdı!'
          )}
        </strong>
        <div
          className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#efeae0]"
          role="progressbar"
          aria-label="Pulsuz çatdırılma həddi"
          aria-valuemin={0}
          aria-valuemax={target}
          aria-valuenow={Math.min(current, target)}
        >
          <span
            className="block h-full rounded-full bg-[#1a402d] transition-[width] duration-500"
            style={{ width: `${percent}%` }}
          />
        </div>
        <small className="mt-1 block text-xs tabular-nums text-[#4c6054]">
          {current.toFixed(2)} ₼ / {target.toFixed(2)} ₼
        </small>
      </div>
      <Link
        href="/cart"
        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#0e2419]/20 px-4 py-2 text-xs font-bold text-[#0e2419] hover:bg-[#efeae0]"
      >
        Səbətim <ArrowUpRight size={15} aria-hidden="true" />
      </Link>
    </aside>
  );
}

export function HomeVillageStory({ settings: config }: { settings: HomeSettings }) {
  const photo = '/images/home/yaylaq-meadow.jpg';
  return (
    <section
      id="yaylaq-hekayesi"
      className="mx-auto my-10 grid w-full max-w-[1360px] grid-cols-1 items-center gap-6 px-4 sm:px-6 lg:my-14 lg:grid-cols-12 lg:gap-10"
      aria-labelledby="village-story-title"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-[#efeae0] lg:col-span-6">
        <Image
          src={config.homeVillageImageUrl || photo}
          fallback={photo}
          alt="Çənli dağ yamacı və yaylaqda daş ev"
          fill
          sizes="(max-width: 1023px) 95vw, 48vw"
          className="object-cover"
        />
        <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#0e2419]/80 px-3 py-1.5 text-xs font-semibold text-[#fbf9f4] backdrop-blur-sm">
          <Mountain size={14} className="text-[#e8cd82]" aria-hidden="true" /> Dağ yaylağından
        </div>
      </div>

      <div className="lg:col-span-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9b6b1d]">
          Bizi bir süfrə birləşdirir
        </p>
        <h2
          id="village-story-title"
          className="mt-2 font-serif text-3xl font-semibold leading-tight text-[#0e2419] sm:text-4xl"
        >
          {config.homeVillageTitle?.trim() || 'Dağ yolunun sonunda bir süfrə var'}
        </h2>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[#4c6054]">
          {config.homeVillageDescription?.trim() ||
            'Kənddə süfrə çayla başlayır. Sonra çörək bölünür, pendir doğranır, bal ortaya qoyulur. Yaylaqda həmin süfrənin dadlarını bir yerdə seçə, evinizə və ya sevdiyinizə göndərə bilərsiniz.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/about-us"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0e2419] px-5 py-2.5 text-sm font-bold text-[#fbf9f4] hover:bg-[#1a402d]"
          >
            Yaylaqın hekayəsi <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
          <Link
            href="/products"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0e2419]/20 px-5 py-2.5 text-sm font-bold text-[#0e2419] hover:bg-[#efeae0]"
          >
            Süfrəniz üçün seçin <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function HomeMarketFaq({ items }: { items?: { question: string; answer: string }[] }) {
  const faqItems = items?.length
    ? items
    : HOME_MARKET_FAQ.map(([question, answer]) => ({ question, answer }));

  return (
    <section
      className="mx-auto my-10 grid w-full max-w-[1360px] grid-cols-1 gap-8 px-4 sm:px-6 lg:my-14 lg:grid-cols-12"
      aria-labelledby="market-faq-title"
    >
      <div className="lg:col-span-4">
        <span className="inline-block rounded-full border border-[#0e2419]/15 bg-[#f4efe4] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#1a402d]">
          Biraz da yaxından
        </span>
        <h2
          id="market-faq-title"
          className="mt-3 font-serif text-3xl font-semibold leading-tight text-[#0e2419]"
        >
          Rahat seçim üçün kiçik cavablar
        </h2>
        <p className="mt-2 text-sm text-[#4c6054]">
          Süfrəni hazırlamadan əvvəl bilmək istədikləriniz.
        </p>
      </div>

      <div className="divide-y divide-[#0e2419]/10 rounded-3xl border border-[#0e2419]/10 bg-[#fbf9f4] px-5 lg:col-span-8">
        {faqItems.map(item => (
          <details key={item.question} className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-bold text-[#0e2419]">
              <span>{item.question}</span>
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full border border-[#0e2419]/15 text-base font-normal text-[#4c6054] transition-transform group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="mt-2.5 pr-8 text-sm leading-relaxed text-[#4c6054]">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}