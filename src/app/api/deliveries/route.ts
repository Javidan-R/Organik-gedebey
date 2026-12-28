// app/api/deliveries/route.ts
import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

import { eq, desc, and, sql } from 'drizzle-orm'
import { deliveries, orders, users } from '@/lib/db/schema'
import { requireAuth, AuthError } from "@/lib/auth"
import { logger } from '@/lib/logger'
import { parsePaginationParams } from '@/lib/validation'

const DELIVERY_STATUSES = ['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'RETURNED'] as const

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(request, ["ADMIN", "MANAGER", "COURIER"])

    const { searchParams } = new URL(request.url)
    const { page, limit } = parsePaginationParams(searchParams)
    const status = searchParams.get("status")
    const courierId = searchParams.get("courierId")

    if (courierId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(courierId)) {
      return NextResponse.json({ error: 'Kuryer identifikatoru düzgün deyil' }, { status: 400 })
    }

    // Build query
    const conditions = []

    if (status && status !== "all") {
      if (!DELIVERY_STATUSES.includes(status as (typeof DELIVERY_STATUSES)[number])) {
        return NextResponse.json({ error: 'Status düzgün deyil' }, { status: 400 })
      }
      conditions.push(eq(deliveries.status, status as (typeof DELIVERY_STATUSES)[number]))
    }

    if (courierId) {
      conditions.push(eq(deliveries.courierId, courierId))
    }

    // For couriers, only show their deliveries
    if (session.user.role === "COURIER") {
      conditions.push(eq(deliveries.courierId, session.user.id))
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const offset = (page - 1) * limit

    const [rows, [countRow]] = await Promise.all([
      db
        .select({
          delivery: deliveries,
          order: {
            id: orders.id,
            orderNumber: orders.orderNumber,
            customerName: orders.customerName,
            customerPhone: orders.customerPhone,
            deliveryAddressText: orders.deliveryAddressText,
            total: orders.total,
            status: orders.status,
          },
          courier: {
            id: users.id,
            firstName: users.firstName,
            lastName: users.lastName,
            phone: users.phone,
          },
        })
        .from(deliveries)
        .leftJoin(orders, eq(deliveries.orderId, orders.id))
        .leftJoin(users, eq(deliveries.courierId, users.id))
        .where(where)
        .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
        .limit(limit)
        .offset(offset),
      db.select({ count: sql<number>`count(*)` }).from(deliveries).where(where),
    ])

    const count = Number(countRow?.count ?? 0)
    return NextResponse.json({
      deliveries: rows.map(d => ({
        ...d.delivery,
        order: d.order,
        courier: d.courier,
      })),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error("Deliveries GET error:", { error })
    return NextResponse.json(
      { error: "Çatdırılmalar yüklənərkən xəta" },
      { status: 500 }
    )
  }
}
