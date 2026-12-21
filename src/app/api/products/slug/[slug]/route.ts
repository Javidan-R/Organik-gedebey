import { NextRequest, NextResponse } from 'next/server';
import { getPublicCatalog } from '@/lib/data/catalog';
import { getProductStockStatus } from '@/lib/utils/productFormatter';
import { logger } from '@/lib/logger';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!slug || slug.length > 255) return NextResponse.json({ error: 'Etibarsız ünvan' }, { status: 400 });
  try {
    const data = await getPublicCatalog({ slug, limit: 1 });
    const product = data.products[0];
    if (!product) return NextResponse.json({ error: 'Məhsul tapılmadı' }, { status: 404 });
    const related = product.categoryId ? await getPublicCatalog({ categoryId: product.categoryId, limit: 9 }) : null;
    const relatedProducts = related?.products.filter(item => item.id !== product.id).slice(0, 8) ?? [];
    const totalStock = product.stock ?? 0;
    const averageRating = product.reviews?.length ? product.reviews.reduce((sum, review) => sum + review.rating, 0) / product.reviews.length : 0;
    return NextResponse.json({
      product: { ...product, totalStock, averageRating, stockStatus: getProductStockStatus(product) },
      relatedProducts, recentlyViewed: [],
      seo: { title: product.metaTitle || product.name, description: product.metaDescription || product.shortDescription || product.description, canonical: `/products/${product.slug}`, ogImage: product.images?.[0]?.url || '' },
      meta: { totalReviews: product.reviews?.length ?? 0, averageRating, totalStock, isInStock: totalStock > 0 },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logger.error('Product slug lookup failed', { error });
    return NextResponse.json({ error: 'Məhsul yüklənmədi' }, { status: 500 });
  }
}
