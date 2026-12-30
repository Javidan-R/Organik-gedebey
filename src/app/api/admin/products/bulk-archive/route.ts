import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { products } from '@/lib/db/schema';
import { inArray } from 'drizzle-orm';
import { logger } from '@/lib/logger';

const schema = z.object({ ids: z.array(z.string().uuid()).min(1).max(500), archived: z.boolean() });

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    await assertManagedPermission(user.role, 'products:archive');
    await requireCsrf(request);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Məhsul seçimi düzgün deyil' }, { status: 400 });
    const ids = [...new Set(parsed.data.ids)];
    const updated = await db.update(products)
      .set({ archived: parsed.data.archived, updatedAt: new Date() })
      .where(inArray(products.id, ids)).returning({ id: products.id });
    const changedIds = updated.map(row => row.id);
    if (changedIds.length) {
      revalidateTag('catalog', { expire: 0 });
      revalidateTag('home-catalog', { expire: 0 });
    }
    return NextResponse.json({ ids: changedIds, missingIds: ids.filter(id => !changedIds.includes(id)), archived: parsed.data.archived });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('Bulk product archive failed', { error });
    return NextResponse.json({ error: 'Toplu əməliyyat alınmadı' }, { status: 500 });
  }
}
