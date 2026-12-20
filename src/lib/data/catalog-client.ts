export const homeCatalogLimit = 24;
export const storefrontProductsPageSize = 36;
export const storefrontCatalogKey = (limit: number) => ['catalog', { limit }] as const;

export type CatalogPagination = { page: number; hasMore: boolean };

export function progressiveCatalogStaleTime(pagination?: CatalogPagination) {
  return pagination?.hasMore ? 0 : 60_000;
}

type CatalogPage = { products: Array<{ id: string }>; categories: unknown[]; pagination?: CatalogPagination };

/** The API may return unexpected shapes on partial failures; never let `.map` crash the UI. */
function normalizeCatalogPage<T extends CatalogPage>(page: T): T {
  if (!page || typeof page !== 'object') {
    return { products: [], categories: [] } as unknown as T;
  }
  const raw = page as Record<string, unknown>;
  let categories: unknown[] = [];
  const rawCategories = raw.categories;
  if (Array.isArray(rawCategories)) {
    categories = rawCategories;
  } else if (rawCategories && typeof rawCategories === 'object') {
    const nested = (rawCategories as Record<string, unknown>);
    categories = Array.isArray(nested.items) ? nested.items
      : Array.isArray(nested.categories) ? nested.categories
      : Object.values(nested);
  }
  return {
    ...page,
    products: Array.isArray(raw.products) ? raw.products : [],
    categories,
  } as T;
}

/** The filter UI operates on the complete catalogue; a home preview is intentionally one page. */
export async function collectCatalogPages<T extends CatalogPage>(requestPage: (page: number) => Promise<T>, complete: boolean, publish?: (data: T) => void): Promise<T> {
  const response = await requestPage(1);
  if (complete && (!Array.isArray(response?.products) || response.pagination?.page !== 1 || typeof response.pagination.hasMore !== 'boolean')) {
    throw new Error('Kataloqun ilk səhifəsi düzgün yüklənmədi');
  }
  const first = normalizeCatalogPage(response);
  if (!complete || !first.pagination?.hasMore) return first;
  const products = new Map(first.products.map(product => [product.id, product]));
  publish?.(first);

  const totalPages = (first.pagination as { totalPages?: unknown }).totalPages;
  if (typeof totalPages === 'number' && Number.isInteger(totalPages) && totalPages > 1) {
    if (totalPages > 10_000) throw new Error('Kataloqun səhifə sayı düzgün deyil');
    const batchSize = 4;
    for (let start = 2; start <= totalPages; start += batchSize) {
      const pages: number[] = Array.from({ length: Math.min(batchSize, totalPages - start + 1) }, (_, index) => start + index);
      const responses: T[] = await Promise.all(pages.map(requestPage));
      let latest: T | undefined;
      for (const [index, response] of responses.entries()) {
        if (!Array.isArray(response?.products) || response.pagination?.page !== pages[index] || typeof response.pagination.hasMore !== 'boolean') {
          throw new Error('Kataloqun səhifəsi düzgün deyil');
        }
        if (pages[index] === totalPages && response.pagination.hasMore) {
          throw new Error('Kataloq yüklənərkən səhifə sayı dəyişdi');
        }
        const page = normalizeCatalogPage(response);
        latest = page;
        for (const product of page.products) products.set(product.id, product);
      }
      if (latest && start + pages.length - 1 < totalPages) {
        publish?.({ ...first, products: [...products.values()], pagination: latest.pagination });
      }
    }
    return { ...first, products: [...products.values()], pagination: { ...first.pagination, hasMore: false } } as T;
  }

  // Ehtiyat: totalPages yoxdursa köhnə ardıcıl döngə
  let current = first;
  let page = 1;
  while (current.pagination?.hasMore) {
    const response = await requestPage(++page);
    if (!Array.isArray(response?.products) || response.pagination?.page !== page || typeof response.pagination.hasMore !== 'boolean') {
      throw new Error('Kataloqun səhifələnməsi düzgün deyil');
    }
    current = normalizeCatalogPage(response);
    for (const product of current.products) products.set(product.id, product);
    if (current.pagination?.hasMore) publish?.({ ...first, products: [...products.values()], pagination: current.pagination });
    if (page >= 10000 && current.pagination?.hasMore) throw new Error('Kataloq tam yüklənmədi');
  }
  return { ...first, products: [...products.values()], pagination: { ...first.pagination, hasMore: false } } as T;
}
