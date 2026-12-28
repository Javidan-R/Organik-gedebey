'use client';

import { memo } from 'react';
import { yaylaqPhotography } from '@/data/yaylaq-photography';
import { basketCampaignImages } from '@/data/basket-campaign';
import { SectionTitle } from '@/components/atoms/section-title';
import { ArrowUpRight, Gift, Leaf, ShoppingBasket, Sun, Tag } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCardMotion } from '@/hooks/useCardMotion';
import { useApp } from '@/lib/store';

const destinations = [
  {
    href: '#tabbed',
    title: 'Kənd nemətləri',
    description: 'Bal, pendir və süfrəlik seçimlər',
    image: '/images/home/cheese.jpg',
    icon: ShoppingBasket,
    badgeBg: 'bg-[#0e2419] text-[#f4e4c1]',
    tag: 'Təbii',
  },
  {
    href: '#table-planner',
    title: 'Süfrəni hazırla',
    description: 'Bir süfrə üçün uyğun dadlar',
    image: yaylaqPhotography.table,
    icon: Sun,
    badgeBg: 'bg-[#9b6b1d] text-[#fbfaf6]',
    tag: 'Konsept',
  },
  {
    href: '/baskets/build',
    title: 'Öz səbətini hazırla',
    description: 'Məhsulları sən seç, biz toplayaq',
    image: basketCampaignImages.basket,
    icon: Gift,
    badgeBg: 'bg-[#1a402d] text-[#eef6f0]',
    tag: 'Hədiyyə',
  },
  {
    href: '/products?sale=1',
    title: 'Endirimdə olanlar',
    description: 'Hazırda sərfəli kənd seçimləri',
    image: '/images/home/pantry.jpg',
    icon: Tag,
    badgeBg: 'bg-[#7f1d2d] text-[#fff7f5]',
    tag: 'Sərfəli',
  },
] as const;

type Destination = typeof destinations[number];

const GuideCard3D = memo(function GuideCard3D({
  item,
  href,
  index,
  allowMotion,
  allowTilt,
}: {
  item: Destination;
  href: string;
  index: number;
  allowMotion: boolean;
  allowTilt: boolean;
}) {
  const Icon = item.icon;
  const { ref, onPointerMove, onPointerLeave, onPointerDown, onPointerUp, onPointerCancel } =
    useCardMotion(allowMotion, allowTilt);

  return (
    <li className="rpc-shell min-w-0">
      <span className="rpc-deck-layer" aria-hidden="true" />
      <article
        ref={ref}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        style={{ '--rpc-i': index % 4 } as React.CSSProperties}
        className="rpc-card group h-full overflow-hidden rounded-[15px] sm:rounded-[18px]"
      >
        <Link
          href={href}
          prefetch={false}
          data-basket-builder={item.href === '/baskets/build'}
          className="flex h-full flex-col focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1a402d]"
        >
          {/* Şəkil: ±20px əks-parallax */}
          <span className="rpc-media relative block aspect-[4/3] w-full">
            <span className="rpc-zoom">
              <Image
                src={item.image}
                alt=""
                fill
                sizes="(max-width: 1023px) 48vw, 290px"
                className="rpc-photo object-cover"
              />
            </span>
            <span className="rpc-frame-inset" aria-hidden="true" />

            {/* 3D Z-layer nişanlar */}
            <span className="rpc-layer-badges absolute left-2 top-2 z-20 inline-flex items-center gap-1.5 sm:left-3 sm:top-3">
              <span className={`grid size-8 place-items-center rounded-xl shadow-sm sm:size-9 ${item.badgeBg}`}>
                <Icon size={16} aria-hidden="true" />
              </span>
              <span className="rounded-md bg-[#f9f7f2]/92 px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-[#0e2419] ring-1 ring-[#0e2419]/10">
                {item.tag}
              </span>
            </span>

            <span className="rpc-hairline" aria-hidden="true" />
          </span>

          {/* Başlıq və mətn qatı: translateZ(14px) */}
          <span className="rpc-layer-content grid flex-1 grid-cols-[1fr_auto] items-start gap-x-1.5 p-2.5 sm:p-3.5">
            <strong className="text-[13px] font-bold leading-snug tracking-[-0.015em] text-[#0e2419] transition-colors group-hover:text-[#1a402d] sm:text-[15px]">
              {item.title}
            </strong>
            <span className="grid size-7 place-items-center rounded-full border border-[#0e2419]/10 bg-white text-[#1a402d] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:bg-[#0e2419] group-hover:text-[#f9f7f2]">
              <ArrowUpRight size={14} aria-hidden="true" />
            </span>
            <span className="col-span-2 mt-1 line-clamp-2 text-[11px] leading-snug text-[#4c6054] sm:text-xs">
              {item.description}
            </span>
          </span>
        </Link>
      </article>
    </li>
  );
});

export const HomeShoppingGuide = memo(function HomeShoppingGuide({
  showTable = true,
  showCatalogAnchor = true,
}: {
  showTable?: boolean;
  showCatalogAnchor?: boolean;
}) {
  const allowMotion = useApp(s => s.storefrontConfig.animationSpeed !== 'instant');
  const allowTilt = useApp(
    s => s.storefrontConfig.enableHoverEffects !== false && s.storefrontConfig.animationSpeed !== 'instant',
  );

  const visibleDestinations = showTable
    ? destinations
    : destinations.filter(item => item.href !== '#table-planner');

  return (
    <nav
      aria-labelledby="home-shopping-title"
      className="mx-auto my-5 max-w-7xl rounded-[20px] border border-[#0e2419]/10 bg-[#f9f7f2] px-3 py-5 text-[#0e2419] shadow-[0_10px_28px_-20px_rgba(14,36,25,0.22)] sm:my-8 sm:rounded-[26px] sm:px-6 sm:py-7"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 px-0.5 sm:mb-6">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9b6b1d]">
            <Leaf size={12} aria-hidden="true" /> Kənd bələdçisi
          </span>
          <SectionTitle id="home-shopping-title">Süfrəniz üçün seçimlər</SectionTitle>
        </div>
        <Link
          href="/fresh-today"
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#0e2419] px-4 text-xs font-bold text-[#f9f7f2] transition-colors hover:bg-[#1a402d] active:scale-95 sm:text-sm"
        >
          <Leaf size={15} className="text-emerald-300" aria-hidden="true" />
          Bu gün gələnlər
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>

      <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {visibleDestinations.map((item, index) => (
          <GuideCard3D
            key={item.href}
            item={item}
            href={item.href === '#tabbed' && !showCatalogAnchor ? '/products' : item.href}
            index={index}
            allowMotion={allowMotion}
            allowTilt={allowTilt}
          />
        ))}
      </ul>
    </nav>
  );
});