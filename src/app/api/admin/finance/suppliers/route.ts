import { type NextRequest } from 'next/server';
import { asc, ilike } from 'drizzle-orm';
import { db } from '@/lib/db';
import { financeSuppliers } from '@/lib/db/schema';
import { requireAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { financeError, financeResponse, financeRoles, supplierInput } from '@/lib/services/admin-finance';

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, [...financeRoles]);
    const search = request.nextUrl.searchParams.get('search')?.trim().slice(0, 100);
    const suppliers = await db.select().from(financeSuppliers)
      .where(search ? ilike(financeSuppliers.name, `%${search}%`) : undefined)
      .orderBy(asc(financeSuppliers.name), asc(financeSuppliers.id));
    return financeResponse({ suppliers });
  } catch (error) { return financeError(error); }
}

export async function POST(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const values = supplierInput.parse(await request.json().catch(() => null));
    const [supplier] = await db.insert(financeSuppliers).values(values).returning();
    return financeResponse({ supplier }, 201);
  } catch (error) { return financeError(error); }
}
