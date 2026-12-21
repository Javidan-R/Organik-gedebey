import { NextResponse } from 'next/server';
import { getCategoryIndex } from '@/lib/data/category-index';
import { logger } from '@/lib/logger';

export async function GET() {
  try {
    return NextResponse.json(await getCategoryIndex(), { headers: { 'Cache-Control': 'no-cache' } });
  } catch (error) {
    logger.error('GET /api/categories error:', { error });
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}

export { POST } from '@/app/api/admin/categories/route';
