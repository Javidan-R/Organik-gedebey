// src/app/api/admin/basket-templates/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { basketTemplates } from '@/lib/db/schema';
import { eq, desc, like, and, type SQL } from 'drizzle-orm';
import { createTemplateSchema } from '@/lib/validations/tableTemplate';
import { requireCsrf } from '@/lib/csrf';
import { logger } from '@/lib/logger';

// ═══════════════════════════════════════════════════════════════
// Zod Validation Schema
// ═══════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════
// GET /api/admin/basket-templates
// ═══════════════════════════════════════════════════════════════
export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const isActive = searchParams.get('isActive');
    const search = searchParams.get('search');

    const conditions: SQL[] = [];
    if (type) {
      const value = basketTemplates.type.enumValues.find(option => option === type);
      if (!value) return NextResponse.json({ error: 'Filtr dəyəri düzgün deyil' }, { status: 400 });
      conditions.push(eq(basketTemplates.type, value));
    }
    if (isActive === 'true') conditions.push(eq(basketTemplates.isActive, true));
    if (isActive === 'false') conditions.push(eq(basketTemplates.isActive, false));
    if (search) conditions.push(like(basketTemplates.name, `%${search}%`));

    const templates = await db
      .select()
      .from(basketTemplates)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(basketTemplates.displayOrder), desc(basketTemplates.createdAt));

    return NextResponse.json({ templates });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    logger.error('[Basket Templates GET]', error);
    return NextResponse.json(
      { error: 'Server xətası baş verdi' },
      { status: 500 }
    );
  }
}

// ═══════════════════════════════════════════════════════════════
// POST /api/admin/basket-templates
// ═══════════════════════════════════════════════════════════════
export async function POST(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Yanlış JSON formatı' },
        { status: 400 }
      );
    }

    const parsed = createTemplateSchema.safeParse(body);
    if (!parsed.success) {
      logger.warn('[Basket Templates POST] Validation error', {
        issues: parsed.error.issues,
      });
      return NextResponse.json(
        {
          error: 'Validasiya xətası',
          details: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    const validatedData = parsed.data;

    // Slug unikallığını yoxla
    const existing = await db
      .select({ id: basketTemplates.id })
      .from(basketTemplates)
      .where(eq(basketTemplates.slug, validatedData.slug))
      .limit(1);
    if (existing.length > 0) {
      return NextResponse.json(
        { error: 'Bu slug artıq mövcuddur' },
        { status: 409 }
      );
    }

    const [newTemplate] = await db
      .insert(basketTemplates)
      .values({
        name: validatedData.name,
        slug: validatedData.slug,
        description: validatedData.description || '',
        type: validatedData.type,
        basePrice: validatedData.basePrice,
        suggestedPrice: validatedData.suggestedPrice || null,
        marginPercent: validatedData.marginPercent ?? 30,
        isPublic: validatedData.isPublic ?? true,
        categoryId: validatedData.categoryId || null,
        image: validatedData.image || '',
        tags: validatedData.tags || [],
        config: validatedData.config,
        displayOrder: validatedData.displayOrder || 0,
        isActive: validatedData.isActive ?? true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return NextResponse.json({ template: newTemplate }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    logger.error('[Basket Templates POST]', error);
    return NextResponse.json(
      { error: 'Server xətası baş verdi' },
      { status: 500 }
    );
  }
}
