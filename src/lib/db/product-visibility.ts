import { and, eq, isNull, or, type SQL } from 'drizzle-orm';
import { products, categories } from './schema';

/**
 * `archived`/`isActive` sütunları nullable-dır — NULL dəyərlər
 * "arxivlənməyib / aktiv" sayılır. `eq(col, false)` NULL sətirləri
 * tamamilə gizlətdiyi üçün bütün "görünən" sorğuları bu şərtlə
 * birləşdiririk (basket-lardakı visibleBaskets ilə eyni qayda).
 */
export const visibleProducts: SQL | undefined = or(
  eq(products.archived, false),
  isNull(products.archived),
);

/** "Arxivlənməyib" kateqoriya — `isActive`-dən asılı olmayaraq (admin ağacı üçün). */
export const notArchivedCategories: SQL | undefined = or(
  eq(categories.archived, false),
  isNull(categories.archived),
);

export const visibleCategories: SQL | undefined = and(
  notArchivedCategories,
  or(eq(categories.isActive, true), isNull(categories.isActive)),
);

/** Yalnız "arxivlənməyib" məhsullar — kateqoriya tələb etməyən sorğular üçün. */
export const notArchivedProducts: SQL | undefined = visibleProducts;
