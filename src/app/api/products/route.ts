import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getPublicCatalog, getPublicCategory } from '@/lib/data/catalog';
import { logger } from '@/lib/logger';

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  tableOccasion: z.enum(['breakfast', 'family', 'gift']).optional(),
  search: z.string().trim().max(100).optional(),
  categoryId: z.string().uuid().optional(),
  categorySlug: z.string().trim().min(1).max(180).optional(),
  ids: z.string().transform(value => value.split(',')).pipe(z.array(z.string().uuid()).min(1).max(50)).optional(),
  featured: z.enum(['true', 'false']).optional(),
  includeCategories: z.enum(['true', 'false']).optional(),
});
export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: 'Sorğu parametrləri düzgün deyil', details: parsed.error.issues }, { status: 400 });
  try {
    const { categorySlug, ...options } = parsed.data;
    let categoryId = options.categoryId;
    if (categorySlug) {
      const category = await getPublicCategory(categorySlug);
      if (!category || (categoryId && categoryId !== category.id)) return NextResponse.json({ error: 'Kateqoriya tapılmadı' }, { status: 404 });
      categoryId = category.id;
    }
    const data = await getPublicCatalog({ ...options, categoryId, includeAllCategories: !categorySlug, featured: parsed.data.featured === 'true', includeCategories: parsed.data.includeCategories !== 'false' });
    return NextResponse.json({ success: true, ...data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logger.error('Public catalogue failed', { error });
    return NextResponse.json({ error: 'Məhsullar yüklənmədi' }, { status: 500 });
  }
}
// Preserve the legacy write URL while using the protected, canonical implementation.
export async function POST(request: NextRequest) {
  const { POST: createProduct } = await import('@/app/api/admin/products/route');
  return createProduct(request);
}
