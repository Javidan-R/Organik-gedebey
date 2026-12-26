import { yaylaqPhotography } from '@/data/yaylaq-photography';
import { basketCampaignImages } from '@/data/basket-campaign';
import { SectionTitle } from '@/components/atoms/section-title';
import { ArrowUpRight, Gift, Leaf, ShoppingBasket, Sun, Tag } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

const destinations = [
  { href: '#tabbed', title: 'Kənd nemətləri', description: 'Bal, pendir və süfrəlik seçimlər', image: '/images/home/cheese.jpg', icon: ShoppingBasket },
  { href: '#table-planner', title: 'Süfrəni hazırla', description: 'Bir süfrə üçün uyğun dadlar', image: yaylaqPhotography.table, icon: Sun },
  { href: '/baskets/build', title: 'Öz səbətini hazırla', description: 'Məhsulları sən seç, səbəti biz hazırlayaq', image: basketCampaignImages.basket, icon: Gift },
  { href: '/products?sale=1', title: 'Endirimdə olanlar', description: 'Hazırda sərfəli seçimlər', image: '/images/home/pantry.jpg', icon: Tag },
] as const;

export function HomeShoppingGuide({ showTable = true, showCatalogAnchor = true }: { showTable?: boolean; showCatalogAnchor?: boolean }) {
  return (
    <nav aria-labelledby="home-shopping-title" className="mx-auto my-6 max-w-7xl ui-panel bg-ui-tint px-3 py-5 text-yaylaq-pine sm:my-9 sm:px-6 sm:py-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-1 sm:mb-6">
        <SectionTitle id="home-shopping-title">
          Süfrəniz üçün seçimlər
        </SectionTitle>
        <Link href="/fresh-today" className="storefront-buy-button inline-flex items-center gap-2 px-3 text-sm font-bold">
          <Leaf size={16} aria-hidden="true" /> Bu gün gələnlər <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {destinations.filter(item => showTable || item.href !== '#table-planner').map(({ href, title, description, image, icon: Icon }) => (
          <li key={href} className="min-w-0">
            <Link href={href === '#tabbed' && !showCatalogAnchor ? '/products' : href} prefetch={false} data-basket-builder={href === '/baskets/build'} className="group block h-full overflow-hidden ui-panel data-[basket-builder=true]:border-store-accent data-[basket-builder=true]:bg-store-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#366347] motion-safe:transition-transform motion-safe:duration-300 active:scale-[.98] motion-safe:hover:-translate-y-1">
              <span className="relative block aspect-[16/9] overflow-hidden bg-ui-tint">
                <Image src={image} alt="" fill sizes="(max-width: 1023px) 50vw, 300px" className="object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105" />
                <span className="absolute left-2 top-2 grid size-8 place-items-center rounded-full bg-ui-surface text-ui-ink sm:size-10">
                  <Icon size={17} aria-hidden="true" />
                </span>
              </span>
              <span className="grid grid-cols-[1fr_auto] items-start gap-x-1.5 px-2.5 py-3 sm:px-4">
                <strong className="text-sm leading-tight sm:text-base">{title}</strong>
                <ArrowUpRight size={15} aria-hidden="true" className="motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
                <span className="col-span-2 mt-1.5 text-xs leading-snug text-ui-muted sm:text-sm">{description}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
