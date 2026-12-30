import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { products } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    await assertManagedPermission(user.role, 'products:archive');
    await requireCsrf(request);
    const { id } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: 'Etibarsız ID' }, { status: 400 });
    const [product] = await db.update(products).set({ archived: false, updatedAt: new Date() }).where(eq(products.id, id)).returning({ id: products.id, archived: products.archived });
    if (!product) return NextResponse.json({ error: 'Məhsul tapılmadı' }, { status: 404 });
    revalidateTag('catalog', { expire: 0 });
    revalidateTag('home-catalog', { expire: 0 });
    return NextResponse.json({ success: true, product });
  } catch (error) {
    return NextResponse.json({ error: error instanceof AuthError ? error.message : 'Əməliyyat tamamlanmadı' }, { status: error instanceof AuthError ? error.status : 500 });
  }
}
