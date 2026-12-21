import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { financeAccounts, financeLedger } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import { financeAccountPatch } from '@/lib/commerce/finance-contracts';
import { readFinanceAccounts, financeConflict } from '@/lib/services/financeAccounts';
type Context = { params: Promise<{ id: string }> };
function failed(error: unknown) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 });
  if (financeConflict(error)) return NextResponse.json({ error: 'Əməliyyatları olan hesab silinə bilməz' }, { status: 409 });
  logger.error('[finance/accounts/id] request failed', { error });
  return NextResponse.json({ error: 'Hesab əməliyyatı tamamlanmadı' }, { status: 500 });
}
export async function GET(request: NextRequest, { params }: Context) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);
    const id = z.uuid().parse((await params).id);
    const [account] = await readFinanceAccounts(eq(financeAccounts.id, id));
    if (!account) return NextResponse.json({ error: 'Hesab tapılmadı' }, { status: 404 });
    return NextResponse.json({ account: { ...account, balance: Number(account.balance) } });
  } catch (error) { return failed(error); }
}
export async function PATCH(request: NextRequest, { params }: Context) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const id = z.uuid().parse((await params).id);
    const values = financeAccountPatch.parse(await request.json().catch(() => null));
    if (!Object.keys(values).length) return NextResponse.json({ error: 'Dəyişiklik tələb olunur' }, { status: 400 });
    const result = await db.transaction(async tx => {
      const [current] = await tx.select({ currency: financeAccounts.currency })
        .from(financeAccounts).where(eq(financeAccounts.id, id)).limit(1).for('update');
      if (!current) return { status: 404 } as const;
      if (values.currency && values.currency !== current.currency) {
        const [entry] = await tx.select({ id: financeLedger.id })
          .from(financeLedger).where(eq(financeLedger.accountId, id)).limit(1);
        if (entry) return { status: 409 } as const;
      }
      await tx.update(financeAccounts).set({ ...values, updatedAt: new Date() }).where(eq(financeAccounts.id, id));
      const [account] = await readFinanceAccounts(eq(financeAccounts.id, id), tx);
      return { status: 200, account: { ...account, balance: Number(account.balance) } } as const;
    });
    if (result.status === 404) return NextResponse.json({ error: 'Hesab tapılmadı' }, { status: 404 });
    if (result.status === 409) return NextResponse.json({ error: 'Əməliyyatı olan hesabın valyutası dəyişdirilə bilməz' }, { status: 409 });
    return NextResponse.json({ account: result.account });
  } catch (error) { return failed(error); }
}
export async function DELETE(request: NextRequest, { params }: Context) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const id = z.uuid().parse((await params).id);
    const [account] = await db.delete(financeAccounts).where(eq(financeAccounts.id, id)).returning({ id: financeAccounts.id });
    if (!account) return NextResponse.json({ error: 'Hesab tapılmadı' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) { return failed(error); }
}
