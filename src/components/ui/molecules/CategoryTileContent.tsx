import { ArrowUpRight } from 'lucide-react';
import Image from '@/components/StorefrontImage';
import { categoryPhoto } from '@/lib/storefront/category-photo';
import './category-tile.css';

export function CategoryTileContent({ category }: {
  category: { name: string; slug?: string; image?: string | null; imageUrl?: string | null; description?: string | null; _count?: { products?: number } };
}) {
  return <>
    <span className="category-tile-photo">
      <Image src={category.image || category.imageUrl || ''} fallback={categoryPhoto(category)} alt="" fill sizes="(max-width: 640px) 48vw, (max-width: 960px) 33vw, 300px" />
      {typeof category._count?.products === 'number' && category._count.products > 0 && (
        <span className="category-tile-count">{category._count.products} məhsul</span>
      )}
    </span>
    <span className="category-tile-caption">
      <span><strong>{category.name}</strong>
        {category.description && <small className="category-tile-description">{category.description}</small>}
      </span>
      <span className="category-tile-arrow"><ArrowUpRight size={18} aria-hidden="true" /></span>
    </span>
  </>;
}
