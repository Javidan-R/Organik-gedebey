import { type NextRequest } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { financeAccounts, financeLedger, financePayments, financeSuppliers } from '@/lib/db/schema';
import { requireAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { financeError, financeResponse, financeRoles, paymentInput } from '@/lib/services/admin-finance';

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, [...financeRoles]);
    const payments = await db.select().from(financePayments).orderBy(desc(financePayments.date), desc(financePayments.id));
    return financeResponse({ payments });
  } catch (error) { return financeError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requireAuth(request, [...financeRoles]);
    await requireCsrf(request);
    const input = paymentInput.parse(await request.json().catch(() => null));
    return await db.transaction(async tx => {
      const [supplier] = await tx.select({ id: financeSuppliers.id }).from(financeSuppliers)
        .where(eq(financeSuppliers.id, input.supplierId)).for('share');
      const [account] = await tx.select({ id: financeAccounts.id }).from(financeAccounts)
        .where(and(eq(financeAccounts.id, input.accountId), eq(financeAccounts.currency, 'AZN'))).for('share');
      if (!supplier || !account) return financeResponse({ error: 'Tədarükçünü və AZN hesabını yoxlayın.' }, 409);
      const date = new Date(input.date);
      const amount = input.amount.toFixed(2);
      const [payment] = await tx.insert(financePayments).values({ ...input, date, amount }).returning();
      await tx.insert(financeLedger).values({
        date, amount, accountId: account.id, type: 'out', refKind: 'payment', refId: payment.id, memo: input.note,
      });
      return financeResponse({ payment }, 201);
    });
  } catch (error) { return financeError(error); }
}
