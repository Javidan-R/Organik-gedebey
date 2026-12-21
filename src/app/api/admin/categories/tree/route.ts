// src/app/api/admin/categories/tree/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { categories } from '@/lib/db/schema';
import { eq, desc, and, getTableColumns } from 'drizzle-orm';
import { buildCategoryTree } from '@/lib/category-helpers';
import { logger } from '@/lib/logger';

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);

    const searchParams = request.nextUrl.searchParams;
    const includeArchived = searchParams.get('includeArchived') === 'true';

    const whereConditions = [];
    if (!includeArchived) {
      whereConditions.push(eq(categories.archived, false));
    }

    const allCategories = await db.select({ ...getTableColumns(categories), id: categories.id, parentId: categories.parentId }).from(categories)
      .where(and(...whereConditions))
      .orderBy(desc(categories.isFeatured), desc(categories.displayOrder), desc(categories.createdAt));

    // Kateqoriyaları ağac strukturuna çevir
    const tree = buildCategoryTree(allCategories as (typeof categories.$inferSelect)[]);

    return NextResponse.json({ tree });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('Category tree GET error:', { error });
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}