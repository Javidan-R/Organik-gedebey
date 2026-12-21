import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { basketTemplates } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { createTemplateSchema } from '@/lib/validations/tableTemplate';
import { requireCsrf } from '@/lib/csrf';
import { logger } from '@/lib/logger';

type Context = { params: Promise<{ id: string }> };
function failure(error: unknown) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
  if ((error as { code?: string })?.code === '23505' || (error as { cause?: { code?: string } })?.cause?.code === '23505') return NextResponse.json({ error: 'Bu keçid adı artıq istifadə olunur' }, { status: 409 });
  logger.error('Template mutation failed', { error });
  return NextResponse.json({ error: 'Dəyişikliyi yadda saxlamaq mümkün olmadı' }, { status: 500 });
}
export async function PUT(request: NextRequest, { params }: Context) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Yanlış ID' }, { status: 400 });
    const parsed = createTemplateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message, details: parsed.error.issues }, { status: 400 });
    const [template] = await db.update(basketTemplates).set({ ...parsed.data, updatedAt: new Date() }).where(eq(basketTemplates.id, id)).returning();
    if (!template) return NextResponse.json({ error: 'Şablon tapılmadı' }, { status: 404 });
    return NextResponse.json({ template });
  } catch (error) { return failure(error); }
}
export async function DELETE(request: NextRequest, { params }: Context) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Yanlış ID' }, { status: 400 });
    const [deleted] = await db.delete(basketTemplates).where(eq(basketTemplates.id, id)).returning({ id: basketTemplates.id });
    return deleted ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Şablon tapılmadı' }, { status: 404 });
  } catch (error) { return failure(error); }
}
