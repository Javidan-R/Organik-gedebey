import { type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { financePayments } from '@/lib/db/schema';
import { requireAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { financeError, financeResponse, financeRoles } from '@/lib/services/admin-finance';

type Params = { params: Promise<{ id: string }> };
const condition = async ({ params }: Params) => eq(financePayments.id, z.uuid().parse((await params).id));

export async function GET(request: NextRequest, context: Params) {
  try {
    await requireAuth(request, [...financeRoles]);
    const [payment] = await db.select().from(financePayments).where(await condition(context));
    return payment ? financeResponse({ payment }) : financeResponse({ error: 'Qeyd tapılmadı.' }, 404);
  } catch (error) { return financeError(error); }
}

export async function PATCH(request: NextRequest, context: Params) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const { note } = z.object({ note: z.string().trim().max(1000) }).strict().parse(await request.json().catch(() => null));
    const [payment] = await db.update(financePayments).set({ note, updatedAt: new Date() }).where(await condition(context)).returning();
    return payment ? financeResponse({ payment }) : financeResponse({ error: 'Qeyd tapılmadı.' }, 404);
  } catch (error) { return financeError(error); }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    return financeResponse({ error: 'Təsdiqlənmiş maliyyə qeydinin silinməsi qalıqları poza bilər. Bu əməliyyat üçün geri qaytarma qeydi tələb olunur.' }, 409);
  } catch (error) { return financeError(error); }
}
