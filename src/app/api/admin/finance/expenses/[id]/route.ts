// src/app/api/admin/finance/expenses/[id]/route.ts
// Admin Finance Expense Details API

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, AuthError } from '@/lib/auth'
import { requireCsrf } from '@/lib/csrf'
import { db } from '@/lib/db'
import { expenses } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { optionalMediaUrl } from '@/lib/validations/media-url'
import { logger } from '@/lib/logger';
 
const updateExpenseSchema = z.object({
  category: z.enum(['SUPPLIES', 'DELIVERY', 'RENT', 'UTILITIES', 'SALARIES', 'MARKETING', 'OTHER']).optional(),
  description: z.string().trim().min(5).max(1000).optional(),
  amount: z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/).refine(value => Number(value) > 0).optional(),
  date: z.iso.date().optional(),
  paymentMethod: z.string().optional(),
  receiptUrl: optionalMediaUrl,
})

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN'])
    
    const { id } = await params
    if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Xərc ID-si yanlışdır." }, { status: 400 })

    const expense = await db.query.expenses.findFirst({
      where: eq(expenses.id, id),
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
    })

    if (!expense) {
      return NextResponse.json({ error: 'Xərc tapılmadı' }, { status: 404 })
    }

    return NextResponse.json({ expense })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('Finance expense GET error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireCsrf(request)
    await requireAuth(request, ['ADMIN', 'SUPERADMIN'])
    
    const { id } = await params
    if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Xərc ID-si yanlışdır." }, { status: 400 })
    const body = await request.json()
    const validatedData = updateExpenseSchema.parse(body)

    const { date, ...values } = validatedData
    const updateData = {
      ...values,
      ...(date ? { date: new Date(date) } : {}),
      updatedAt: new Date(),
    }


    const [updatedExpense] = await db
      .update(expenses)
      .set(updateData)
      .where(eq(expenses.id, id))
      .returning()

    if (!updatedExpense) {
      return NextResponse.json({ error: 'Xərc tapılmadı' }, { status: 404 })
    }

    return NextResponse.json({ expense: updatedExpense })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 })
    }
    logger.error('Finance expense PATCH error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireCsrf(request)
    await requireAuth(request, ['ADMIN', 'SUPERADMIN'])
    
    const { id } = await params
    if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Xərc ID-si yanlışdır." }, { status: 400 })

    const [deletedExpense] = await db
      .delete(expenses)
      .where(eq(expenses.id, id))
      .returning()

    if (!deletedExpense) {
      return NextResponse.json({ error: 'Xərc tapılmadı' }, { status: 404 })
    }

    return NextResponse.json({ message: 'Xərc uğurla silindi' })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('Finance expense DELETE error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
