import { ArrowRight, ArrowUpRight, PackageSearch, Truck } from 'lucide-react';
import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { RusticProductCard } from '@/components/ui/organisms/RusticProductCard';
import { FREE_DELIVERY_THRESHOLD } from '@/lib/commerce/rules';
import { formatAzeriMoney } from '@/lib/format-money';
import { useApp } from '@/lib/store';
import type { HeroScene } from './types';
import { sceneCatalogHref } from './types';
import type { useHeroProducts } from './useHeroProducts';
import styles from './hero-market.module.css';

function MarketSkeleton() {
  return (
    <ul className={styles.products} aria-hidden="true">
      {[0, 1, 2, 3].map(i => (
        <li key={i} className={styles.skeletonCard} style={{ '--mi': i } as CSSProperties}>
          <span className={styles.skeletonPhoto} />
          <span className={styles.skeletonLines}>
            <i style={{ width: '55%' }} /><i style={{ width: '80%' }} /><i style={{ width: '40%' }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function HeroProducts({ scene, products, shelfTitle }: {
  scene: HeroScene;
  products: ReturnType<typeof useHeroProducts>;
  shelfTitle?: string;
}) {
  const [showShelf, setShowShelf] = useState(false);
  const addToCart = useApp(state => state.addToCart);
  const { spotlight, shelf, loading, unavailable, spotlightEnabled, shelfEnabled } = products;
  if (!spotlightEnabled && !shelfEnabled) return null;

  const canSwitch = spotlightEnabled && shelfEnabled && shelf.length > 0;
  const general = !spotlightEnabled || (canSwitch && showShelf);
  const listed = general ? shelf : spotlight;
  const title = general ? shelfTitle?.trim() || 'Yaylaq seçimi'
    : scene.regionId ? `${scene.name} məhsulları` : 'Süfrəniz üçün seçim';
  const href = general ? '/products' : sceneCatalogHref(scene);
  const status = loading ? 'Məhsullar yüklənir…'
    : unavailable ? 'Məhsul siyahısı hazırda əlçatan deyil.'
    : scene.regionId && !general ? 'Bu bölgədən hazırda stokda məhsul yoxdur.'
      : 'Hazırda bu seçimdə stokda məhsul yoxdur.';

  return (
    <section className={styles.shop} aria-labelledby="home-market-products">
      <div className={styles.shopHeader}>
        <h3 id="home-market-products">{title}</h3>
        {canSwitch && (
          <button type="button" className={styles.shopSwitch} onClick={() => setShowShelf(current => !current)}>
            {general ? 'Bu seçimə qayıt' : 'Mağaza seçiminə bax'} <ArrowRight size={15} aria-hidden="true" />
          </button>
        )}
      </div>
      {loading ? (
        <MarketSkeleton />
      ) : listed.length > 0 ? (
        <ul key={general ? 'shop' : scene.id} className={styles.products} data-market-reveal aria-label={title}>
          {listed.map((product, index) => (
            <li key={product.id}>
              <RusticProductCard product={product} addToCart={addToCart} priority={index < 3} index={index} />
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <PackageSearch size={24} aria-hidden="true" />
          <p role="status">{status}</p>
          {!loading && <Link href="/products">Bütün məhsullara bax <ArrowUpRight size={15} aria-hidden="true" /></Link>}
        </div>
      )}
      <footer className={styles.shopFooter}>
        <Link href="/delivery" prefetch={false}>
          <Truck size={18} aria-hidden="true" />
          {formatAzeriMoney(FREE_DELIVERY_THRESHOLD)}-dən yuxarı pulsuz çatdırılma
        </Link>
        {listed.length > 0 && <Link href={href} prefetch={false}>Kataloqa keç <ArrowUpRight size={15} aria-hidden="true" /></Link>}
      </footer>
    </section>
  );
}
