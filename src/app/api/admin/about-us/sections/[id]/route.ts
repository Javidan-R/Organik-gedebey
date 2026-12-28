// src/app/api/admin/about-us/sections/[id]/route.ts (full refactored)
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { db } from '@/lib/db';
import { aboutUsSections } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { optionalMediaUrl } from '@/lib/validations/media-url';
import { requireAdminAuth, AuthError } from '@/lib/auth';
import { logger } from '@/lib/logger';

const sectionUpdateSchema = z.object({
  title: z.string().min(1).optional(),
  subtitle: z.string().nullable().optional(),
  description: z.string().min(1).optional(),
  imageUrl: optionalMediaUrl,
  videoUrl: optionalMediaUrl,
  displayOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  sectionType: z.enum(['hero', 'story', 'values', 'regions', 'team', 'cta']).optional(),
  metadata: z.any().optional(),
});
 
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'Bölmə ID-si yanlışdır' }, { status: 400 });
    }
    const body = await request.json();
    const parsed = sectionUpdateSchema.parse(body);

    const [updated] = await db
      .update(aboutUsSections)
      .set({
        ...parsed,
        updatedAt: new Date(),
      })
      .where(eq(aboutUsSections.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Bölmə tapılmadı' }, { status: 404 });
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
    logger.error('PUT /admin/about-us/sections/[id] error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'Bölmə ID-si yanlışdır' }, { status: 400 });
    }
    await db.delete(aboutUsSections).where(eq(aboutUsSections.id, id));
    revalidateTag('about-us', { expire: 0 });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('DELETE /admin/about-us/sections/[id] error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}