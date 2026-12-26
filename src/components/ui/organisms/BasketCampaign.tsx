import { useId } from 'react';
import { ArrowRight, ArrowUpRight, Gift } from 'lucide-react';
import Link from 'next/link';
import Image from '@/components/StorefrontImage';

import { basketCampaignImages } from '@/data/basket-campaign';

export function BasketCampaign({ className, image = 'basket' }: {
  className?: string;
  image?: keyof typeof basketCampaignImages;
}) {
  const title = useId();

  return (
    <section aria-labelledby={title}
      className={['grid overflow-hidden rounded-ui-lg bg-store-dark text-store-on-dark md:grid-cols-[1fr_1.08fr]', className].filter(Boolean).join(' ')}>
      <figure className="relative isolate m-0 min-h-56 overflow-hidden md:order-2 md:min-h-full">
        <Image src={basketCampaignImages[image]} fallback="/images/home/yaylaq-sovqat.jpg"
          alt={image === 'basket' ? 'Süd, bal, pendir, yumurta və kənd nemətləri ilə dolu geniş həsir səbət' : 'Hədiyyə səbətində bal, pendir, qoz və dağ otları'}
          fill sizes="(min-width: 1280px) 620px, (min-width: 768px) 50vw, 100vw"
          className="object-cover" />
        <figcaption className="absolute inset-x-0 bottom-0 bg-store-dark/85 px-3 py-2 text-xs text-store-on-dark">
          Tərtibat nümunəsi · İçindəkiləri siz seçirsiniz
        </figcaption>
      </figure>
      <div className="flex flex-col items-start justify-center gap-store p-5 sm:p-9">
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-store-accent">
          <Gift size={18} aria-hidden="true" /> Fərdi hədiyyə səbətləri
        </p>
        <h2 id={title} className="ui-section-title max-w-[17ch] text-store-on-dark">
          Dadları siz seçin. Səbəti biz hazırlayaq.
        </h2>
        <p className="max-w-[48ch] text-sm leading-relaxed text-store-on-dark/85 sm:text-base">
          Bal, pendir, mürəbbə və digər kənd nemətlərindən hədiyyənizi yığın. Məhsulları və yekun məbləği sifarişdən əvvəl görün.
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/baskets/build" className="storefront-accent-button inline-flex items-center gap-2 px-4 text-sm font-bold">
            Öz səbətimi hazırlayım <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <Link href="/baskets" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-4">
            Hazır səbətlər <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
