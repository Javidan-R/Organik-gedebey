// src/app/api/baskets/[id]/archive/route.ts
// Səbəti arxivləmə

import { requireAuth, AuthError } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { baskets } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { logger } from '@/lib/logger';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(_req, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    const { id } = await params;
    const result = await db.update(baskets)
      .set({ archived: true })
      .where(eq(baskets.id, id))
      .returning()

    if (!result || result.length === 0) {
      return NextResponse.json({ error: 'Səbət tapılmadı' }, { status: 404 })
    }

    return NextResponse.json({ success: true, basket: result[0] })
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[baskets/[id]/archive] error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
