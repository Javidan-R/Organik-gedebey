// src/app/api/admin/finance/expenses/route.ts
// Admin Finance Expenses API

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, AuthError } from '@/lib/auth'
import { requireCsrf } from '@/lib/csrf'
import { db } from '@/lib/db'
import { expenses } from '@/lib/db/schema'
import { eq, gte, lt, sql, desc, and, ilike, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { optionalMediaUrl } from '@/lib/validations/media-url'
import { logger } from '@/lib/logger';
import { parsePaginationParams } from '@/lib/validation';
import { businessDayRange, isBusinessDate } from '@/lib/commerce/reporting';

const createExpenseSchema = z.object({
  category: z.enum(['SUPPLIES', 'DELIVERY', 'RENT', 'UTILITIES', 'SALARIES', 'MARKETING', 'OTHER']),
  description: z.string().trim().min(5, 'Təsvir ən az 5 simvol olmalıdır').max(1000),
  amount: z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/).refine(value => Number(value) > 0),
  date: z.iso.date().optional(),
  paymentMethod: z.string().optional(),
  receiptUrl: optionalMediaUrl,
})

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN'])
    
    const { searchParams } = new URL(request.url)
    if (searchParams.get('view') === 'summary') {
      // The timestamp is stored in UTC without a timezone by the database driver.
      const day = sql<string>`((${expenses.date} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Baku')::date::text`;
      const rows = await db.select({
        date: day,
        category: expenses.category,
        amount: sql<string>`sum(${expenses.amount})`,
      }).from(expenses).groupBy(day, expenses.category);
      return NextResponse.json({ rows });
    }

    const { page, limit } = parsePaginationParams(searchParams)
    const category = searchParams.get('category')
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')
    const search = searchParams.get('search')

    const conditions: SQL[] = []
    if (category) {
      const value = expenses.category.enumValues.find(option => option === category);
      if (!value) return NextResponse.json({ error: 'Filtr dəyəri düzgün deyil' }, { status: 400 });
      conditions.push(eq(expenses.category, value));
    }
    if (dateFrom) {
      if (!isBusinessDate(dateFrom)) return NextResponse.json({ error: 'Tarix aralığı düzgün deyil' }, { status: 400 });
      conditions.push(gte(expenses.date, businessDayRange(dateFrom).start))
    }
    if (dateTo) {
      if (!isBusinessDate(dateTo)) return NextResponse.json({ error: 'Tarix aralığı düzgün deyil' }, { status: 400 });
      conditions.push(lt(expenses.date, businessDayRange(dateTo).end))
    }
    if (search) {
      const term = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push(ilike(expenses.description, term))
    }

    const offset = (page - 1) * limit

    const expensesData = await db.query.expenses.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      with: {
        createdBy: {
          columns: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
      orderBy: [desc(expenses.date), desc(expenses.id)],
      limit,
      offset,
    })

    const totalResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(expenses)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
    const count = Number(totalResult[0]?.count ?? 0)

    // The finance table obtains its totals from the grouped summary.
    const categoryTotals = searchParams.get('includeTotals') === 'false' ? undefined : await db
      .select({
        category: expenses.category,
        total: sql<string>`COALESCE(SUM(CAST(${expenses.amount} AS DECIMAL)), '0')`,
        count: sql<number>`COUNT(*)`,
      })
      .from(expenses)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .groupBy(expenses.category)

    return NextResponse.json({
      expenses: expensesData,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
      categoryTotals,
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('Finance expenses GET error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireCsrf(request)
    const session = await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN'])
    const userId = session.user?.id

    const body = await request.json()
    const validatedData = createExpenseSchema.parse(body)

    const [newExpense] = await db
      .insert(expenses)
      .values({
        category: validatedData.category,
        description: validatedData.description,
        amount: validatedData.amount,
        date: validatedData.date ? new Date(validatedData.date) : new Date(),
        paymentMethod: validatedData.paymentMethod,
        receiptUrl: validatedData.receiptUrl || null,
        createdBy: userId,
      })
      .returning()

    return NextResponse.json({ expense: newExpense }, { status: 201 })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 })
    }
    logger.error('Finance expenses POST error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
