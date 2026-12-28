// src/app/api/basket-templates/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { basketTemplates, basketTypeEnum } from '@/lib/db/schema';
import { eq, desc, and, sql } from 'drizzle-orm';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import { parsePaginationParams } from '@/lib/validation';

// ═══════════════════════════════════════════════════════════════
// GET /api/basket-templates
// ═══════════════════════════════════════════════════════════════
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = z.enum(basketTypeEnum.enumValues).nullable().safeParse(searchParams.get('type'));
    if (!type.success) return NextResponse.json({ error: 'Səbət şablonunun növü düzgün deyil' }, { status: 400 });
    const placement = z.literal('home-table').nullable().safeParse(searchParams.get('placement'));
    if (!placement.success) return NextResponse.json({ error: 'Süfrənin yerləşimi düzgün deyil' }, { status: 400 });
    const { limit, offset } = parsePaginationParams(searchParams);

    const conditions = [eq(basketTemplates.isActive, true), eq(basketTemplates.isPublic, true)];
    if (type.data) conditions.push(eq(basketTemplates.type, type.data));
    if (placement.data) conditions.push(sql`${basketTemplates.config}->>'placement' = ${placement.data}`);

    const templates = await db
      .select()
      .from(basketTemplates)
      .where(and(...conditions))
      .orderBy(desc(basketTemplates.displayOrder), desc(basketTemplates.createdAt), desc(basketTemplates.id))
      .limit(limit)
      .offset(offset);

    return NextResponse.json({ templates });
  } catch (error) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined;
    logger.error('[Basket Templates GET]', { code, error });
    const unavailable = ['42P01', '42703', 'ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'CONNECT_TIMEOUT'].includes(String(code));
    return NextResponse.json(
      { error: unavailable ? 'Səbət şablonları müvəqqəti əlçatan deyil' : 'Server xətası baş verdi' },
      { status: unavailable ? 503 : 500 }
    );
  }
}
