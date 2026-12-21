import { type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { financePurchases } from '@/lib/db/schema';
import { requireAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { financeError, financeResponse, financeRoles } from '@/lib/services/admin-finance';

type Params = { params: Promise<{ id: string }> };
const condition = async ({ params }: Params) => eq(financePurchases.id, z.uuid().parse((await params).id));

export async function GET(request: NextRequest, context: Params) {
  try {
    await requireAuth(request, [...financeRoles]);
    const [purchase] = await db.select().from(financePurchases).where(await condition(context));
    return purchase ? financeResponse({ purchase }) : financeResponse({ error: 'Qeyd tapılmadı.' }, 404);
  } catch (error) { return financeError(error); }
}

export async function PATCH(request: NextRequest, context: Params) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const { note } = z.object({ note: z.string().trim().max(1000) }).strict().parse(await request.json().catch(() => null));
    const [purchase] = await db.update(financePurchases).set({ note, updatedAt: new Date() }).where(await condition(context)).returning();
    return purchase ? financeResponse({ purchase }) : financeResponse({ error: 'Qeyd tapılmadı.' }, 404);
  } catch (error) { return financeError(error); }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    return financeResponse({ error: 'Təsdiqlənmiş maliyyə qeydinin silinməsi qalıqları poza bilər. Bu əməliyyat üçün geri qaytarma qeydi tələb olunur.' }, 409);
  } catch (error) { return financeError(error); }
}
