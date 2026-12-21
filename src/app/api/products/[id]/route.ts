import { NextRequest, NextResponse } from 'next/server';
import { getPublicCatalog } from '@/lib/data/catalog';
import { logger } from '@/lib/logger';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: 'Etibarsız ID' }, { status: 400 });
  try {
    const data = await getPublicCatalog({ id, limit: 1 });
    if (!data.products.length) return NextResponse.json({ error: 'Məhsul tapılmadı' }, { status: 404 });
    return NextResponse.json({ product: data.products[0] }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logger.error('Public product detail failed', { error });
    return NextResponse.json({ error: 'Məhsul yüklənmədi' }, { status: 500 });
  }
}
export { PATCH, DELETE } from '@/app/api/admin/products/[id]/route';
