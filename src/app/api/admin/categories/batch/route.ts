import { assertManagedPermission } from '@/lib/auth/role-policy-server';
// src/app/api/admin/categories/batch/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { categories } from '@/lib/db/schema';
import { inArray } from 'drizzle-orm';
import { logger } from '@/lib/logger';
import { requireCsrf } from '@/lib/csrf';
import { logAudit } from '@/lib/audit';
import { getClientIp } from '@/lib/rate-limit';
import { z } from 'zod';

const batchSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
  action: z.enum(['archive', 'unarchive', 'activate', 'deactivate', 'delete']),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    await assertManagedPermission(user.role, 'categories:write');
    await requireCsrf(request);
    const body = await request.json().catch(() => null);
    const { ids, action } = batchSchema.parse(body);
    if (action === 'delete' && !['ADMIN', 'SUPERADMIN'].includes(user.role)) {
      return NextResponse.json({ error: 'Silmək üçün administrator icazəsi tələb olunur' }, { status: 403 });
    }

    let result;

    switch (action) {
      case 'archive':
        result = await db
          .update(categories)
          .set({
            archived: true,
            isActive: false,
            updatedBy: user.id,
            updatedAt: new Date(),
          })
          .where(inArray(categories.id, ids))
          .returning({ id: categories.id });
        break;

      case 'unarchive':
        result = await db
          .update(categories)
          .set({
            archived: false,
            updatedBy: user.id,
            updatedAt: new Date(),
          })
          .where(inArray(categories.id, ids))
          .returning({ id: categories.id });
        break;

      case 'activate':
        result = await db
          .update(categories)
          .set({
            isActive: true,
            updatedBy: user.id,
            updatedAt: new Date(),
          })
          .where(inArray(categories.id, ids))
          .returning({ id: categories.id });
        break;

      case 'deactivate':
        result = await db
          .update(categories)
          .set({
            isActive: false,
            updatedBy: user.id,
            updatedAt: new Date(),
          })
          .where(inArray(categories.id, ids))
          .returning({ id: categories.id });
        break;

      case 'delete':
        // Əvvəlcə alt kateqoriyaları yoxla
        const children = await db
          .select({ parentId: categories.parentId })
          .from(categories)
          .where(inArray(categories.parentId, ids));
        if (children.length > 0) {
          return NextResponse.json(
            {
              error: 'Seçilmiş kateqoriyaların alt kateqoriyaları var. Əvvəlcə onları silin.',
              hasChildren: true,
            },
            { status: 400 }
          );
        }
        result = await db
          .delete(categories)
          .where(inArray(categories.id, ids))
          .returning({ id: categories.id });
        break;

      default:
        return NextResponse.json({ error: 'Dəstəklənməyən əməliyyat' }, { status: 400 });
    }

    if (['archive', 'unarchive', 'activate', 'deactivate', 'delete'].includes(action)) {
      revalidateTag('categories', { expire: 0 });
      revalidateTag('category-tree', { expire: 0 });
      revalidateTag('catalog', { expire: 0 });
    }
    if (action === 'delete') {
      await logAudit({
        user,
        action: 'CATEGORY_DELETE',
        resource: 'CATEGORY',
        details: { batch: true, count: result.length },
        ipAddress: getClientIp(request),
        userAgent: request.headers.get('user-agent') || undefined,
        success: true,
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      count: result.length,
      action,
    });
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
    logger.error('Category batch error:', { error });
    return NextResponse.json({ error: 'Batch əməliyyatı uğursuz oldu' }, { status: 500 });
  }
}
