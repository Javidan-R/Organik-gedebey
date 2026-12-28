import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { categories } from '@/lib/db/schema';
import { and, eq } from 'drizzle-orm';
import { visibleCategories } from '@/lib/db/product-visibility';
import { logger } from '@/lib/logger';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: 'Etibarsız ID' }, { status: 400 });
  try {
    const category = await db.query.categories.findFirst({
      where: and(eq(categories.id, id), visibleCategories),
      columns: { id: true, name: true, slug: true, description: true, imageUrl: true, parentId: true, color: true, icon: true },
    });
    if (!category) return NextResponse.json({ error: 'Kateqoriya tapılmadı' }, { status: 404 });
    return NextResponse.json({ ...category, image: category.imageUrl }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logger.error('Category lookup failed', { error });
    return NextResponse.json({ error: 'Kateqoriya yüklənmədi' }, { status: 500 });
  }
}
