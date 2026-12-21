import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { AuthError, requireAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { errorLogs } from '@/lib/db/schema/errors';
import { logger } from '@/lib/logger';
import { parseErrorLogId } from '@/lib/services/errorLogs';

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const id = parseErrorLogId((await context.params).id);
    if (id === null) return NextResponse.json({ error: 'Jurnal nömrəsi düzgün deyil' }, { status: 400 });
    const [deleted] = await db.delete(errorLogs).where(eq(errorLogs.id, id)).returning({ id: errorLogs.id });
    if (!deleted) return NextResponse.json({ error: 'Jurnal qeydi tapılmadı' }, { status: 404 });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[error-logs] Qeyd silinmədi', { error });
    return NextResponse.json({ error: 'Qeyd silinmədi' }, { status: 500 });
  }
}
