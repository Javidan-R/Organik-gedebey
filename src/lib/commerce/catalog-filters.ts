import { matchesTableOccasion } from './table-occasions';
import { productOffer, type OfferProduct } from './product-offer';
import type { FilterState } from '@/utils/useProductFilter';

type CatalogProduct = OfferProduct & { id: string; name: string; categoryId?: string | null; tags?: string[]; statusTags?: string[]; isFeatured?: boolean;
  minStock?: number; createdAt: string; soldCount?: number; reviews?: Array<{ rating: number; approved?: boolean }> };

export function catalogCategoryHref(categoryId: string) {
  return `/products?${new URLSearchParams({ cat: categoryId })}`;
}

export function catalogFiltersFromUrl(params: Pick<URLSearchParams, 'get'>): FilterState {
  const stock = params.get('stock');
  const sort = params.get('sort');
  return { searchTerm: params.get('q') ?? '', ...(params.get('tag') && { tag: params.get('tag')! }), categoryId: params.get('cat') ?? '', showArchived: false,
    stockFilter: stock === 'in_stock' || stock === 'low_stock' || stock === 'out_of_stock' ? stock : 'all',
    discountOnly: params.get('sale') === '1', minPrice: params.get('min') ?? '', maxPrice: params.get('max') ?? '',
    minRating: params.get('rating') ?? '', sortKey: sort === 'price_asc' || sort === 'price_desc' || sort === 'rating' || sort === 'popular' ? sort : 'newest' };
}
export function applyCatalogFilters(params: URLSearchParams, filters: FilterState) {
  const values = {
    q: filters.searchTerm,
    tag: filters.tag ?? '',
    cat: filters.categoryId,
    stock: filters.stockFilter === 'all' ? '' : filters.stockFilter,
    sale: filters.discountOnly ? '1' : '',
    min: filters.minPrice,
    max: filters.maxPrice,
    rating: filters.minRating,
    sort: filters.sortKey,
  };
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  return params;
}

export function approvedRating(product: Pick<CatalogProduct, 'reviews'>): number {
  const reviews = (product.reviews ?? []).filter(r => r.approved !== false && Number.isFinite(r.rating) && r.rating >= 1 && r.rating <= 5);
  return reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
}
export function filterCatalog<T extends CatalogProduct>(products: T[], filters: FilterState, at = new Date()): T[] {
  const search = filters.searchTerm.trim().toLocaleLowerCase('az');
  const tag = filters.tag?.toLocaleLowerCase('az');
  const minimum = filters.minPrice.trim() === '' ? undefined : Number(filters.minPrice);
  const maximum = filters.maxPrice.trim() === '' ? undefined : Number(filters.maxPrice);
  const rating = Number(filters.minRating) || 0;

  const matching = products.flatMap(product => {
    if (product.archived || (filters.categoryId && product.categoryId !== filters.categoryId)) return [];
    if (tag) {
      const tagged = [...(product.tags ?? []), ...(product.statusTags ?? [])].some(value => value.toLocaleLowerCase('az') === tag);
      const breakfast = tag === 'səhər yeməyi' && (matchesTableOccasion(product.name, 'breakfast') || (product.tags ?? []).some(value => ['breakfast', 'çay süfrəsi'].includes(value.toLocaleLowerCase('az'))));
      if (!tagged && !breakfast && !(tag === 'musttry' && product.isFeatured)) return [];
    }
    if (search && ![product.name, ...(product.tags ?? [])].some(value => value.toLocaleLowerCase('az').includes(search))) return [];
    const offer = productOffer(product, undefined, at);
    if (minimum !== undefined && Number.isFinite(minimum) && offer.price < minimum) return [];
    if (maximum !== undefined && Number.isFinite(maximum) && offer.price > maximum) return [];
    if (filters.stockFilter === 'in_stock' && !offer.available) return [];
    if (filters.stockFilter === 'out_of_stock' && offer.available) return [];
    if (filters.stockFilter === 'low_stock' && (!offer.available || offer.stock > (product.minStock ?? 5))) return [];
    if (filters.discountOnly && offer.price >= offer.basePrice) return [];
    const productRating = rating > 0 || filters.sortKey === 'rating' ? approvedRating(product) : 0;
    if (productRating < rating) return [];
    const createdAt = filters.sortKey === 'newest' || filters.sortKey === 'popular' ? new Date(product.createdAt).getTime() || 0 : 0;
    const soldCount = filters.sortKey === 'popular' ? product.soldCount ?? 0 : 0;
    return [{ product, price: offer.price, rating: productRating, createdAt, soldCount }];
  });
  return matching.sort((a, b) => {
    const difference = filters.sortKey === 'price_asc' ? a.price - b.price
      : filters.sortKey === 'price_desc' ? b.price - a.price
      : filters.sortKey === 'rating' ? b.rating - a.rating
      : filters.sortKey === 'popular' ? b.soldCount - a.soldCount || b.rating - a.rating || b.createdAt - a.createdAt
      : b.createdAt - a.createdAt;
    return difference || a.product.id.localeCompare(b.product.id);
  }).map(item => item.product);
}
