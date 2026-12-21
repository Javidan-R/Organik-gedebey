// src/app/api/admin/users/export/route.ts
// Admin Users Export API

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, AuthError } from '@/lib/auth'
import { db } from '@/lib/db'
import { users, orders } from '@/lib/db/schema'
import { asc, desc } from 'drizzle-orm'
import { logger } from '@/lib/logger';
import { csvCell } from '@/lib/utils/download';
import { parseAdminUserFilters } from '@/lib/admin/user-filters';
  
export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN'])
    
    const { searchParams } = new URL(request.url)
    const format = searchParams.get('format') || 'json'
    const filter = parseAdminUserFilters(searchParams)
    if (!filter || (format !== 'csv' && format !== 'json')) {
      return NextResponse.json({ error: 'İxrac filtri və ya formatı düzgün deyil' }, { status: 400 })
    }

    const usersData = await db.query.users.findMany({
      columns: { passwordHash: false, tokenVersion: false },
      where: filter.where,
      with: {
        addresses: {
          columns: {
            id: true,
            city: true,
            street: true,
            isDefault: true,
          },
        },
        orders: {
          columns: {
            id: true,
            total: true,
            status: true,
            createdAt: true,
          },
          orderBy: [desc(orders.createdAt)],
          limit: 5,
        },
      },
      orderBy: [desc(users.createdAt), asc(users.id)],
    })

    // Transform data for export
    const exportData = usersData.map(user => ({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      isBlocked: user.isBlocked,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified,
      totalOrders: user.totalOrders,
      totalSpent: user.totalSpent,
      loyaltyPoints: user.loyaltyPoints,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      addresses: user.addresses,
      recentOrders: user.orders,
    }))

    if (format === 'csv') {
      const columns = [
        'id', 'firstName', 'lastName', 'email', 'phone', 'role', 'isActive', 'isBlocked',
        'isEmailVerified', 'isPhoneVerified', 'totalOrders', 'totalSpent', 'loyaltyPoints',
        'createdAt', 'lastLoginAt', 'addresses', 'recentOrders',
      ] as const
      const rows = exportData.map(user => columns.map(key => {
        const value = user[key]
        return csvCell(value !== null && typeof value === 'object' ? JSON.stringify(value) : value)
      }).join(','))
      const csv = '\uFEFF' + [columns.map(csvCell).join(','), ...rows].join('\r\n')

      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Cache-Control': 'private, no-store',
          'Content-Disposition': 'attachment; filename=users-export.csv',
        },
      })
    }

    return NextResponse.json({ 
      users: exportData,
      total: exportData.length,
      exportedAt: new Date().toISOString()
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('Users export GET error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
