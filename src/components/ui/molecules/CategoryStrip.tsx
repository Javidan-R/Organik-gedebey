import { useId, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { categoryPhoto } from '@/lib/storefront/category-photo';
import { catalogCategoryHref } from '@/lib/commerce/catalog-filters';
import './mountain-categories.css';

type AtlasCategory = {
  id: string;
  name: string;
  slug?: string;
  image?: string | null;
  imageUrl?: string | null;
  description?: string | null;
  isFeatured?: boolean;
  isActive?: boolean;
  archived?: boolean;
  _count?: { products?: number };
};

const numbers = new Intl.NumberFormat('az-AZ');

function countProducts(category: AtlasCategory) {
  return category._count?.products;
}

function CategoryAtlasCard({ category, index }: { category: AtlasCategory; index: number }) {
  const featured = index < 3;
  const count = countProducts(category);
  const sizes = index === 0 ? '(max-width: 620px) 90vw, 56vw'
    : featured ? '(max-width: 620px) 44vw, 32vw' : '72px';

  return (
    <li className="category-atlas-item" data-layout={featured ? 'photo' : 'index'}
      style={{ '--atlas-reveal-end': `${16 + Math.min(index, 8)}%` } as CSSProperties}>
      <Link className="category-atlas-card" href={category.slug ? `/categories/${encodeURIComponent(category.slug)}` : catalogCategoryHref(category.id)}>
        <span className="category-atlas-visual">
          <Image src={category.image || category.imageUrl || ''} fallback={categoryPhoto(category)}
            alt="" fill sizes={sizes} />
        </span>
        <span className="category-atlas-caption">
          <span className="category-atlas-card-copy">
            {count !== undefined && <span className="category-atlas-count">{numbers.format(count)} məhsul</span>}
            <strong>{category.name}</strong>
            {index === 0 && category.description && <small>{category.description}</small>}
          </span>
          <span className="category-atlas-arrow"><ArrowUpRight size={19} aria-hidden="true" /></span>
        </span>
      </Link>
    </li>
  );
}

export function CategoryStrip({ categories, loading, failed, retry }: {
  categories: AtlasCategory[];
  loading?: boolean;
  failed?: boolean;
  retry?: () => void;
}) {
  const headingId = useId();
  const visible = categories.filter(category => category && typeof category.id === 'string' && category.id && typeof category.name === 'string' && category.name.trim()
    && !category.archived && category.isActive !== false && countProducts(category) !== 0);
  visible.sort((a, b) => Number(countProducts(b) !== 0) - Number(countProducts(a) !== 0)
    || Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));

  return (
    <section className="category-atlas" aria-labelledby={headingId}>
      <header className="category-atlas-header">
        <div>
          <h2 id={headingId}>Kateqoriya <em>atlası</em></h2>
          <p>Kənd məhsullarını kateqoriya üzrə kəşf edin.</p>
        </div>
        <Link href="/products" className="category-atlas-link">
          Bütün məhsullar <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </header>

      {visible.length ? (
        <ul className="category-atlas-grid" aria-label="Məhsul kateqoriyaları">
          {visible.map((category, index) => <CategoryAtlasCard key={category.id} category={category} index={index} />)}
        </ul>
      ) : (
        <div className="category-atlas-empty" role="status" aria-busy={loading || undefined}>
          <p>{loading ? 'Kateqoriyalar yüklənir…' : failed ? 'Kateqoriyalar yüklənmədi.' : 'Hazırda kateqoriya yoxdur.'}</p>
          {failed && !loading && retry && (
            <button type="button" onClick={retry}><RefreshCw size={16} aria-hidden="true" /> Yenidən yoxla</button>
          )}
        </div>
      )}
    </section>
  );
}
