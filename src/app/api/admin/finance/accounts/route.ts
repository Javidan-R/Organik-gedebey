import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { financeAccounts } from '@/lib/db/schema';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import { financeAccountSchema, readFinanceAccounts } from '@/lib/services/financeAccounts';

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);
    const accounts = await readFinanceAccounts();
    return NextResponse.json({ accounts: accounts.map(account => ({ ...account, balance: Number(account.balance) })) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[finance/accounts] GET failed', { error });
    return NextResponse.json({ error: 'Hesablar yüklənmədi' }, { status: 500 });
  }
}
export async function POST(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const values = financeAccountSchema.parse(await request.json().catch(() => null));
    const [account] = await db.insert(financeAccounts).values(values).returning();
    return NextResponse.json({ account: { ...account, balance: 0 } }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 });
    logger.error('[finance/accounts] POST failed', { error });
    return NextResponse.json({ error: 'Hesab yaradılmadı' }, { status: 500 });
  }
}
