import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { sql, getTableName } from 'drizzle-orm';
import { z } from 'zod';
import { AuthError, requireAdminAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { aboutUsSections, aboutUsRegions, aboutUsStats } from '@/lib/db/schema';
import { logger } from '@/lib/logger';
import { aboutUsKinds, swapAdjacentAboutUsItems } from '@/lib/services/about-us-order';

const tables = { sections: aboutUsSections, regions: aboutUsRegions, stats: aboutUsStats };
const schema = z.object({ kind: z.enum(aboutUsKinds), movingId: z.uuid(), adjacentId: z.uuid() });

export async function PATCH(request: NextRequest) {
  try {
    await requireAdminAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    await requireCsrf(request);
    const input = schema.safeParse(await request.json().catch(() => null));
    if (!input.success) return NextResponse.json({ error: 'Sıralama məlumatı düzgün deyil' }, { status: 400 });

    const { kind, movingId, adjacentId } = input.data;
    const table = sql.identifier(getTableName(tables[kind]));
    const saved = await db.transaction(async tx => {
      // The editor can insert/delete as well as reorder. Lock writes for this small collection until the ranks are saved.
      await tx.execute(sql`lock table ${table} in share row exclusive mode`);
      const rows = await tx.execute<{ id: string }>(sql`
        select id from ${table} order by display_order asc nulls last, id asc
      `);
      const ordered = swapAdjacentAboutUsItems(rows.map(row => row.id), movingId, adjacentId);
      if (!ordered) return false;

      const ranks = sql.join(ordered.map((id, rank) => sql`(${id}::uuid, ${rank}::integer)`), sql`, `);
      await tx.execute(sql`
        update ${table} as item
        set display_order = ranked.position, updated_at = now()
        from (values ${ranks}) as ranked(id, position)
        where item.id = ranked.id and item.display_order is distinct from ranked.position
      `);
      return true;
    });

    if (saved) revalidateTag('about-us', { expire: 0 });
    return saved
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: 'Sıralama dəyişib. Siyahını yeniləyib yenidən cəhd edin.' }, { status: 409 });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[about-us] Sıralama saxlanmadı', { error });
    return NextResponse.json({ error: 'Sıralama saxlanmadı' }, { status: 500 });
  }
}
