import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { AuthError, requireAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { errorLogs } from '@/lib/db/schema/errors';
import { logger } from '@/lib/logger';
import { parseErrorLogId } from '@/lib/services/errorLogs';

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const id = parseErrorLogId((await context.params).id);
    if (id === null) return NextResponse.json({ error: 'Jurnal nömrəsi düzgün deyil' }, { status: 400 });

    const [resolved] = await db.update(errorLogs)
      .set({ resolved: true, resolvedBy: user.id, resolvedAt: new Date() })
      .where(and(eq(errorLogs.id, id), eq(errorLogs.resolved, false)))
      .returning({ id: errorLogs.id });
    if (resolved) return NextResponse.json({ success: true });

    const [existing] = await db.select({ id: errorLogs.id }).from(errorLogs).where(eq(errorLogs.id, id)).limit(1);
    return existing
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: 'Jurnal qeydi tapılmadı' }, { status: 404 });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[error-logs] Qeyd həll edilə bilmədi', { error });
    return NextResponse.json({ error: 'Qeyd yenilənmədi' }, { status: 500 });
  }
}
