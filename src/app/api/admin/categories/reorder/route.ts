import { assertManagedPermission } from '@/lib/auth/role-policy-server';
// src/app/api/admin/categories/reorder/route.ts

import { revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { categories } from '@/lib/db/schema';
import { asc, eq, inArray } from 'drizzle-orm';
import { logAudit } from '@/lib/audit';
import { requireCsrf } from '@/lib/csrf';
import { logger } from '@/lib/logger';
import { z } from 'zod';

const reorderSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().uuid(),
      displayOrder: z.number().int().min(0),
      parentId: z.string().uuid().nullable(),
    })
  ).min(1).max(1000).refine(items => new Set(items.map(item => item.id)).size === items.length, 'Kateqoriya təkrarlanır'),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await assertManagedPermission(user.role, 'categories:write');
    await requireCsrf(request);

    const { items } = reorderSchema.parse(await request.json().catch(() => null));
    const ids = items.map(item => item.id);

    const saved = await db.transaction(async tx => {
      const rows = await tx.select({ id: categories.id, parentId: categories.parentId }).from(categories)
        .where(inArray(categories.id, ids)).orderBy(asc(categories.id)).for('update');
      const parents = new Map(rows.map(row => [row.id, row.parentId]));
      if (items.some(item => !parents.has(item.id) || parents.get(item.id) !== item.parentId)) return false;

      const updatedAt = new Date();
      for (const item of items) {
        await tx.update(categories).set({ displayOrder: item.displayOrder, updatedBy: user.id, updatedAt })
          .where(eq(categories.id, item.id));
      }
      return true;
    });

    if (!saved) return NextResponse.json({ error: 'Kateqoriya ağacı dəyişib. Siyahını yeniləyin.' }, { status: 409 });
    await logAudit({ user, action: 'CATEGORY_REORDER', resource: 'CATEGORY', details: { count: ids.length }, success: true });
    revalidateTag('categories', { expire: 0 });
    revalidateTag('catalog', { expire: 0 });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validasiya xətası', details: error.issues },
        { status: 400 }
      );
    }
    logger.error('Category reorder error:', { error });
    return NextResponse.json({ error: 'Sıralama yenilənə bilmədi' }, { status: 500 });
  }
}