// src/utils/useProductFilter.ts
import { useMemo } from 'react';
import { Product } from '@/types/products';
import { productDisplayPrice, avgRating, isDiscountActive, productTotalStock, minPrice } from '@/lib/calc';

export interface FilterState {
  searchTerm: string;
  tag?: string;
  categoryId: string | '';
  showArchived: boolean;
  stockFilter: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock';
  discountOnly: boolean;
  minPrice: string;
  maxPrice: string;
  minRating: string;
  sortKey: 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'popular';
}

interface ProductMetrics {
  displayPrice: number;
  basePrice: number;
  rating: number;
  stock: number;
  discountActive: boolean;
  createdAt: number;
  soldCount: number;
  searchText: string;
}

/**
 * Filtr+sort hook-u.
 * Əvvəl `productDisplayPrice`/`avgRating`/`productTotalStock` sort
 * comparator-ı içində təkrar-təkrar çağırılırdı — O(n log n) ağır
 * hesablamalar hər kataloq filterində. İndi metriklər products
 * dəyişəndə BİR dəfə hesablanır (WeakMap — yeni array referansında
 * automatically yenilənir, köhnə array-lər GC olunur).
 */
export function normalizeProductSearch(value: string): string {
  return value.toLocaleLowerCase('az').replace(/[əı]/g, letter => letter === 'ə' ? 'e' : 'i').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
}

const metricsCache = new WeakMap<Product[], Map<string, ProductMetrics>>();

function getMetrics(products: Product[]): Map<string, ProductMetrics> {
  let map = metricsCache.get(products);
  if (!map) {
    map = new Map();
    for (const p of products) {
      map.set(p.id, {
        displayPrice: productDisplayPrice(p),
        basePrice: minPrice(p),
        rating: avgRating(p),
        stock: productTotalStock(p),
        discountActive: isDiscountActive(p),
        createdAt: new Date(p.createdAt).getTime() || 0,
        soldCount: p.soldCount ?? 0,
        searchText: normalizeProductSearch([p.name, p.slug, p.description, p.originRegion, ...(p.tags ?? []), ...(p.variants ?? []).flatMap(v => [v.name, v.sku, v.batchNumber])].filter(Boolean).join(' ')),
      });
    }
    metricsCache.set(products, map);
  }
  return map;
}

export function useProductFilters(products: Product[], filters: FilterState): Product[] {
  return useMemo(() => {
    const metrics = getMetrics(products);
    const metric = (p: Product) => metrics.get(p.id)!;

    let list = products;

    // 1. Archived filter
    list = list.filter(p => Boolean(p.archived) === filters.showArchived);

    // 2. Search — ad, tag, slug, təsvir (bir dəfə lowercase)
    const terms = normalizeProductSearch(filters.searchTerm).split(' ').filter(Boolean);
    if (terms.length) list = list.filter(p => terms.every(term => metric(p).searchText.includes(term)));

    // 3. Category
    if (filters.categoryId) {
      list = list.filter((p) => p.categoryId === filters.categoryId);
    }

    // 4. Price range
    const min = parseFloat(filters.minPrice.replace(',', '.'));
    const max = parseFloat(filters.maxPrice.replace(',', '.'));
    if (!isNaN(min) && min > 0) {
      list = list.filter((p) => metric(p).displayPrice >= min);
    }
    if (!isNaN(max) && max > 0) {
      list = list.filter((p) => metric(p).displayPrice <= max);
    }

    // 5. Stock
    const minStockDefault = 5;
    if (filters.stockFilter === 'in_stock') {
      list = list.filter((p) => metric(p).stock > 0);
    } else if (filters.stockFilter === 'low_stock') {
      list = list.filter((p) => {
        const m = metric(p);
        return m.stock > 0 && m.stock <= (p.minStock ?? minStockDefault);
      });
    } else if (filters.stockFilter === 'out_of_stock') {
      list = list.filter((p) => metric(p).stock === 0);
    }

    // 6. Discount only
    if (filters.discountOnly) {
      list = list.filter((p) => metric(p).discountActive);
    }

    // 7. Min rating
    const minRating = parseFloat(filters.minRating);
    if (!isNaN(minRating) && minRating > 0) {
      list = list.filter((p) => metric(p).rating >= minRating);
    }

    // 8. Sort — precomputed metriklərlə (comparator-da hesablamırıq)
    const sorted = [...list];
    switch (filters.sortKey) {
      case 'newest':
        sorted.sort((a, b) => metric(b).createdAt - metric(a).createdAt);
        break;
      case 'price_asc':
        sorted.sort((a, b) => metric(a).displayPrice - metric(b).displayPrice);
        break;
      case 'price_desc':
        sorted.sort((a, b) => metric(b).displayPrice - metric(a).displayPrice);
        break;
      case 'rating':
        sorted.sort((a, b) => metric(b).rating - metric(a).rating || metric(b).createdAt - metric(a).createdAt);
        break;
      case 'popular':
        sorted.sort((a, b) => metric(b).soldCount - metric(a).soldCount || metric(b).rating - metric(a).rating || metric(b).createdAt - metric(a).createdAt);
        break;
      default:
        break;
    }

    return sorted;
  }, [products, filters]);
}
