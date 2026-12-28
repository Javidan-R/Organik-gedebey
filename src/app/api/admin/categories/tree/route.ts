// src/app/api/admin/categories/tree/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { categories, products } from '@/lib/db/schema';
import { eq, asc, and, getTableColumns, sql } from 'drizzle-orm';
import { buildCategoryTree } from '@/lib/category-helpers';
import { notArchivedCategories, visibleProducts } from '@/lib/db/product-visibility';
import { logger } from '@/lib/logger';

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);

    const searchParams = request.nextUrl.searchParams;
    const includeArchived = searchParams.get('includeArchived') === 'true';

    const whereConditions = [];
    if (!includeArchived) {
      whereConditions.push(notArchivedCategories);
    }

    //(displayOrder artan — storefront/catalog.ts ilə eyni konvensiya)
    const allCategories = await db
      .select({
        ...getTableColumns(categories),
        id: categories.id,
        parentId: categories.parentId,
        productsCount: sql<number>`(
          select count(*)::int from ${products}
          where ${products.categoryId} = ${categories.id}
            and ${visibleProducts}
        )`,
      })
      .from(categories)
      .where(and(...whereConditions))
      .orderBy(asc(categories.displayOrder), asc(categories.createdAt));

    // Kateqoriyaları ağac strukturuna çevir
    type TreeNode = ReturnType<typeof buildCategoryTree>[number] & {
      productsCount?: number;
      children: TreeNode[];
    };
    const withCounts = (nodes: TreeNode[]): TreeNode[] =>
      nodes.map((node) => {
        const count = node.productsCount ?? 0;
        return {
          ...node,
          productsCount: count,
          _count: { products: count },
          children: withCounts(node.children ?? []),
        };
      });
    const tree = withCounts(
      buildCategoryTree(allCategories as (typeof categories.$inferSelect)[]) as TreeNode[],
    );

    return NextResponse.json({ tree });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('Category tree GET error:', { error });
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}