// src/app/api/admin/about-us/stats/[id]/route.ts (refactored)
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { db } from '@/lib/db';
import { aboutUsStats } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireAdminAuth, AuthError } from '@/lib/auth';
import { logger } from '@/lib/logger';

const statUpdateSchema = z.object({
  label: z.string().min(1).optional(),
  value: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  icon: z.string().nullable().optional(),
  displayOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminAuth(req, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'Statistika ID-si yanlışdır' }, { status: 400 });
    }
    const body = await req.json();
    const parsed = statUpdateSchema.parse(body);

    const [updated] = await db
      .update(aboutUsStats)
      .set({
        ...parsed,
        updatedAt: new Date(),
      })
      .where(eq(aboutUsStats.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Statistika tapılmadı' }, { status: 404 });
    }

    revalidateTag('about-us', { expire: 0 });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 });
    }
    logger.error('PUT /admin/about-us/stats/[id] error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminAuth(req, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'Statistika ID-si yanlışdır' }, { status: 400 });
    }
    await db.delete(aboutUsStats).where(eq(aboutUsStats.id, id));
    revalidateTag('about-us', { expire: 0 });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('DELETE /admin/about-us/stats/[id] error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}