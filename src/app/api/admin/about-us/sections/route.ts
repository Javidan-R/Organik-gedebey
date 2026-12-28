// src/app/api/admin/about-us/sections/route.ts (full refactored)
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { db } from '@/lib/db';
import { aboutUsSections } from '@/lib/db/schema';
import { asc } from 'drizzle-orm';
import { z } from 'zod';
import { optionalMediaUrl } from '@/lib/validations/media-url';
import { requireAdminAuth, AuthError } from '@/lib/auth';
import { logger } from '@/lib/logger';

const sectionSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().nullable().optional(),
  description: z.string().min(1),
  imageUrl: optionalMediaUrl,
  videoUrl: optionalMediaUrl,
  displayOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  sectionType: z.enum(['hero', 'story', 'values', 'regions', 'team', 'cta']),
  metadata: z.any().optional(),
});
 
export async function GET(request: NextRequest) {
  try {
    await requireAdminAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);

    const sections = await db
      .select()
      .from(aboutUsSections)
      .orderBy(asc(aboutUsSections.displayOrder), asc(aboutUsSections.id));

    return NextResponse.json(sections);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('GET /admin/about-us/sections error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdminAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    const body = await request.json();
    const parsed = sectionSchema.parse(body);

    const [newSection] = await db
      .insert(aboutUsSections)
      .values({
        ...parsed,
        id: undefined,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    revalidateTag('about-us', { expire: 0 });
    return NextResponse.json(newSection, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 });
    }
    logger.error('POST /admin/about-us/sections error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}