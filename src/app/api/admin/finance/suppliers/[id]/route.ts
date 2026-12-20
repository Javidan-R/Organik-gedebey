import { type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { financeSuppliers } from '@/lib/db/schema';
import { requireAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { financeError, financeResponse, financeRoles, supplierInput } from '@/lib/services/admin-finance';

type Params = { params: Promise<{ id: string }> };
const condition = async ({ params }: Params) => eq(financeSuppliers.id, z.uuid().parse((await params).id));

export async function GET(request: NextRequest, context: Params) {
  try {
    await requireAuth(request, [...financeRoles]);
    const [supplier] = await db.select().from(financeSuppliers).where(await condition(context));
    return supplier ? financeResponse({ supplier }) : financeResponse({ error: 'Tədarükçü tapılmadı.' }, 404);
  } catch (error) { return financeError(error); }
}

export async function PATCH(request: NextRequest, context: Params) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const values = supplierInput.omit({ paymentTermDays: true }).partial().extend({ paymentTermDays: z.number().int().min(0).max(365).optional(), isActive: z.boolean().optional() }).parse(await request.json().catch(() => null));
    const [supplier] = await db.update(financeSuppliers).set({ ...values, updatedAt: new Date() }).where(await condition(context)).returning();
    return supplier ? financeResponse({ supplier }) : financeResponse({ error: 'Tədarükçü tapılmadı.' }, 404);
  } catch (error) { return financeError(error); }
}

export async function DELETE(request: NextRequest, context: Params) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const [supplier] = await db.update(financeSuppliers).set({ isActive: false, updatedAt: new Date() }).where(await condition(context)).returning();
    return supplier ? financeResponse({ supplier }) : financeResponse({ error: 'Tədarükçü tapılmadı.' }, 404);
  } catch (error) { return financeError(error); }
}
