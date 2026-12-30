import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { canAssignStaffRole } from '@/lib/auth/staff-roles';
import { adminPasswordSchema, passwordSchema } from '@/lib/auth/schemas';
import { ACCOUNT_ROLES, STAFF_LOGIN_ROLES } from '@/lib/auth/staff-roles';
import { userRecord } from '@/lib/db/user-record';
// src/app/api/admin/users/route.ts
// Admin Users CRUD API

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, AuthError, canActOnRole, invalidateUserCache } from '@/lib/auth'
import { db } from '@/lib/db'
import { users, notifications } from '@/lib/db/schema'
import { eq, and, desc, asc, sql } from 'drizzle-orm'
import { z } from 'zod'
import { requireCsrf } from '@/lib/csrf'
import { checkRateLimitByTier, getRateLimitTier, getClientIp, rateLimitResponse } from '@/lib/rate-limit'
import { logAudit } from '@/lib/audit'
import { sanitizeString, sanitizeEmail } from '@/lib/validation/inputSanitizer'
import { logger } from '@/lib/logger';
import { isValidUUID, parsePaginationParams } from '@/lib/validation';
import { parseAdminUserFilters } from '@/lib/admin/user-filters';
import { changeUserRole, ForbiddenError } from '@/lib/services/userService';
 
// Validation schemas
const createUserSchema = z.object({
  email: z.string().email('Düzgün email formatı daxil edin'),
  phone: z.string().optional(),
  firstName: z.string().min(1, 'Ad mütləqdir'),
  lastName: z.string().min(1, 'Soyad mütləqdir'),
  role: z.enum(ACCOUNT_ROLES).exclude(['SUPERADMIN']),
  password: passwordSchema,
  isActive: z.boolean().default(true),
}).refine(data => data.role !== 'COURIER' || /^\+?[0-9]{10,15}$/.test(data.phone ?? ''), { path: ['phone'], message: 'Kuryer üçün etibarlı telefon məcburidir' })

const updateUserSchema = z.object({
  email: z.string().email('Düzgün email formatı daxil edin').optional(),
  phone: z.string().optional(),
  firstName: z.string().min(1, 'Ad mütləqdir').optional(),
  lastName: z.string().min(1, 'Soyad mütləqdir').optional(),
  role: z.enum(ACCOUNT_ROLES).optional(),
  isActive: z.boolean().optional(),
  reason: z.string().trim().min(3, 'Səbəb ən azı 3 simvol olmalıdır').max(500).optional(),
})

// GET - Fetch users with filtering, sorting, and pagination
export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER'])
    const ipAddress = getClientIp(request)
    const tier = getRateLimitTier(session.user.role)
    const rateLimitResult = checkRateLimitByTier('admin:users:get', `${session.user.id}:${ipAddress}`, tier)
    
    if (!rateLimitResult.allowed) {
      const { body, status, headers } = rateLimitResponse('Çox sayıda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec)
      return NextResponse.json(body, { status, headers })
    }
    
    const { searchParams } = new URL(request.url)

    // Dublikat qrupları: eyni telefon (son 9 rəqəm) və ya eyni
    // normallaşdırılmış ad altında bir neçə hesab ola bilər.
    // Hər iki açarı birləşdirib (union-find) qruplaşdırırıq.
    if (searchParams.get('view') === 'duplicates') {
      const allUsers = await db.query.users.findMany({
        columns: {
          id: true, email: true, firstName: true, lastName: true,
          phone: true, role: true, isActive: true, isBlocked: true,
          createdAt: true,
        },
        extras: {
          orderCount: sql<number>`(select count(*)::int from orders o where o.user_id = "users"."id")`.as('order_count'),
        },
        orderBy: [asc(users.createdAt)],
      })

      const normName = (s: string | null) =>
        (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zəöüğşı]/g, ' ').replace(/\s+/g, ' ').trim()
      const normPhone = (s: string | null) => {
        const d = (s ?? '').replace(/\D/g, '')
        return d.length >= 9 ? d.slice(-9) : null
      }

      // union-find
      const parent = new Map<string, string>()
      const find = (x: string): string => {
        let r = x
        while (parent.get(r) !== r) r = parent.get(r)!
        let c = x
        while (parent.get(c) !== c) { const n = parent.get(c)!; parent.set(c, r); c = n }
        return r
      }
      const union = (a: string, b: string) => {
        const ra = find(a), rb = find(b)
        if (ra !== rb) parent.set(ra, rb)
      }
      for (const u of allUsers) parent.set(u.id, u.id)

      const byKey = new Map<string, string[]>()
      const addKey = (key: string | null, id: string) => {
        if (!key) return
        const list = byKey.get(key) ?? []
        list.push(id)
        byKey.set(key, list)
      }
      for (const u of allUsers) {
        addKey(u.phone ? `ph:${normPhone(u.phone)}` : null, u.id)
        const full = normName(`${u.firstName ?? ''} ${u.lastName ?? ''}`)
        addKey(full.length >= 5 ? `nm:${full}` : null, u.id)
        const first = normName(u.firstName ?? '')
        const lastInitial = normName(u.lastName ?? '').slice(0, 1)
        addKey(first && lastInitial ? `fi:${first}.${lastInitial}` : null, u.id)
      }
      for (const ids of byKey.values()) {
        for (let i = 1; i < ids.length; i++) union(ids[0], ids[i])
      }

      const groups = new Map<string, typeof allUsers>()
      for (const u of allUsers) {
        const root = find(u.id)
        const g = groups.get(root) ?? []
        g.push(u)
        groups.set(root, g)
      }

      const result = [...groups.values()]
        .filter((g) => g.length > 1)
        .map((g) => ({
          users: g.map((u) => ({
            id: u.id, email: u.email, firstName: u.firstName,
            lastName: u.lastName, phone: u.phone, role: u.role,
            isActive: u.isActive, isBlocked: u.isBlocked,
            createdAt: u.createdAt, orderCount: u.orderCount,
          })),
        }))
        .sort((a, b) => b.users.length - a.users.length)

      return NextResponse.json({
        groups: result,
        totalGroups: result.length,
        totalUsers: result.reduce((n, g) => n + g.users.length, 0),
      })
    }

    const filter = parseAdminUserFilters(searchParams)
    if (!filter) return NextResponse.json({ error: 'İstifadəçi filtri düzgün deyil' }, { status: 400 })
    const sortBy = searchParams.get('sortBy') || 'createdAt'
    const sortOrder = searchParams.get('sortOrder') || 'desc'
    const { page: requestedPage, limit, offset } = parsePaginationParams(searchParams)
    const [counts] = await db.select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`(count(*) filter (where ${users.isActive} and not ${users.isBlocked}))::int`,
      blocked: sql<number>`(count(*) filter (where ${users.isBlocked}))::int`,
    }).from(users).where(filter.where)
    const statistics = counts ?? { total: 0, active: 0, blocked: 0 }
    const totalPages = Math.max(1, Math.ceil(statistics.total / limit))
    const explicitOffset = searchParams.has('offset')
    const page = Math.min(totalPages, explicitOffset ? Math.floor(offset / limit) + 1 : requestedPage)

    // Build order by
    const orderByColumn = sortBy === 'firstName' ? users.firstName 
                        : sortBy === 'lastName' ? users.lastName
                        : sortBy === 'email' ? users.email
                        : sortBy === 'role' ? users.role
                        : users.createdAt
    
    const orderByDirection = sortOrder === 'asc' ? asc : desc

    // Fetch users with counts
    const usersData = await db.query.users.findMany({
      columns: { passwordHash: false, tokenVersion: false },
      extras: {
        orderCount: sql<number>`(select count(*)::int from orders o where o.user_id = "users"."id")`.as('order_count'),
        notificationCount: sql<number>`(select count(*)::int from notifications n where n.user_id = "users"."id")`.as('notification_count'),
      },

      where: filter.where,
      with: {
        addresses: {
          columns: {
            id: true,
          },
        },
      },
      orderBy: [orderByDirection(orderByColumn), asc(users.id)],
      limit,
      offset: explicitOffset ? offset : (page - 1) * limit,
    })

    return NextResponse.json({
      users: usersData.map(user => ({ ...user, _count: { orders: user.orderCount, notifications: user.notificationCount } })),
      statistics,
      pagination: {
        page,
        limit,
        total: statistics.total,
        totalPages,
      },
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('Users GET error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

// POST - Create new user
export async function POST(request: NextRequest) {
  try {
    await requireCsrf(request)
    
    const session = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER'])
    await assertManagedPermission(session.user.role, 'users:manage');
    const adminId = session.user.id
    const adminRole = session.user.role
    const ipAddress = getClientIp(request)
    const tier = getRateLimitTier(session.user.role)
    const rateLimitResult = checkRateLimitByTier('admin:users:create', `${adminId}:${ipAddress}`, tier)
    
    if (!rateLimitResult.allowed) {
      const { body, status, headers } = rateLimitResponse('Çox sayıda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec)
      return NextResponse.json(body, { status, headers })
    }
    
    const body = await request.json()
    const validatedData = createUserSchema.parse(body)
    await assertManagedPermission(session.user.role, 'users:assign-role');

    if (validatedData.role && !canAssignStaffRole(adminRole, validatedData.role)) return NextResponse.json({ error: 'Bu rolu təyin etməyə icazəniz yoxdur' }, { status: 403 });

    if (STAFF_LOGIN_ROLES.some(role => role === validatedData.role)) adminPasswordSchema.parse(validatedData.password);

    // Sanitize inputs
    const sanitizedEmail = sanitizeEmail(validatedData.email)
    const sanitizedFirstName = sanitizeString(validatedData.firstName)
    const sanitizedLastName = sanitizeString(validatedData.lastName)
    const sanitizedPhone = validatedData.phone ? sanitizeString(validatedData.phone) : null

    // Validate role hierarchy - admin can only create lower level users
    if (!canAssignStaffRole(adminRole, validatedData.role)) {
      return NextResponse.json({ error: 'Siz bu səviyyəli istifadəçi yarada bilməzsiniz' }, { status: 403 })
    }

    // Hash password with higher salt rounds for security
    const bcrypt = await import('bcryptjs')
    const passwordHash = await bcrypt.hash(validatedData.password, 12)

    const [newUser] = await db
      .insert(users)
      .values({
        email: sanitizedEmail,
        phone: sanitizedPhone,
        firstName: sanitizedFirstName,
        lastName: sanitizedLastName,
        role: validatedData.role,
        passwordHash,
        isActive: validatedData.isActive,
        isBlocked: !validatedData.isActive,
      })
      .returning()

    // Create notification for admin
    await db.insert(notifications).values({
      userId: adminId,
      type: 'SYSTEM',
      title: 'Yeni istifadəçi yaradıldı',
      message: `${sanitizedFirstName} ${sanitizedLastName} (${sanitizedEmail}) uğurla yaradıldı.`,
      channel: 'APP',
    })

    // Log audit event
    await logAudit({
      user: session.user,
      action: 'USER_CREATE',
      resource: 'USER',
      resourceId: newUser.id,
      details: { 
        email: sanitizedEmail,
        role: validatedData.role,
        createdBy: adminId
      },
      ipAddress,
      userAgent: request.headers.get('user-agent') || undefined,
      success: true,
    })

    return NextResponse.json({
      user: userRecord(newUser),
      message: 'İstifadəçi uğurla yaradıldı',
    }, { status: 201 })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 })
    }
    logger.error('Users POST error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

// PATCH - Update user (bulk update not supported, use individual user routes)
export async function PATCH(request: NextRequest) {
  try {
    await requireCsrf(request)
    
    const session = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER'])
    await assertManagedPermission(session.user.role, 'users:manage');
    const adminId = session.user.id
    const adminRole = session.user.role
    const ipAddress = getClientIp(request)
    const tier = getRateLimitTier(session.user.role)
    const rateLimitResult = checkRateLimitByTier('admin:users:update', `${adminId}:${ipAddress}`, tier)
    
    if (!rateLimitResult.allowed) {
      const { body, status, headers } = rateLimitResponse('Çox sayıda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec)
      return NextResponse.json(body, { status, headers })
    }
    
    const body = await request.json()
    const { id, ...updateData } = body
    
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ error: 'İstifadəçi ID mütləqdir' }, { status: 400 })
    }

    const validatedData = updateUserSchema.parse(updateData)

    // Get target user for validation
    const targetUser = await db.query.users.findFirst({
      where: eq(users.id, id),
    })

    if (!targetUser) {
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 404 })
    }

    // Check if trying to assign SUPERADMIN role
    if (validatedData.role === 'SUPERADMIN' && adminRole !== 'SUPERADMIN') {
      return NextResponse.json({ error: 'Siz SUPERADMIN rolu təyin edə bilməzsiniz' }, { status: 403 })
    }

    // Check role hierarchy
    if (!canActOnRole(adminRole, targetUser.role)) {
      return NextResponse.json({ error: 'Siz bu istifadəçinin rolunu dəyişə bilməzsiniz' }, { status: 403 })
    }

    // Prevent self-role change
    if (id === adminId && validatedData.role && validatedData.role !== adminRole) {
      return NextResponse.json({ error: 'Öz rolunuzu dəyişə bilməzsiniz' }, { status: 400 })
    }

    if (validatedData.role && !canAssignStaffRole(adminRole, validatedData.role)) return NextResponse.json({ error: 'Bu rolu təyin etməyə icazəniz yoxdur' }, { status: 403 });

    // Rol dəyişikliyi: səbəb məcburidir və audit-də ayrıca qeyd olunur
    const roleChanging = validatedData.role !== undefined && validatedData.role !== targetUser.role;
    if (roleChanging && !validatedData.reason) {
      return NextResponse.json({ error: 'Rol dəyişikliyi üçün səbəb göstərilməlidir' }, { status: 400 })
    }

    if (roleChanging) await assertManagedPermission(session.user.role, 'users:assign-role');

    // Sanitize inputs — `role`/`reason` ayrıca `changeUserRole` service-ində
    const { reason: _reason, role: _role, ...persistable } = validatedData;
    const sanitizedUpdateData = {
      ...persistable,
      email: validatedData.email ? sanitizeEmail(validatedData.email) : undefined,
      firstName: validatedData.firstName ? sanitizeString(validatedData.firstName) : undefined,
      lastName: validatedData.lastName ? sanitizeString(validatedData.lastName) : undefined,
      phone: validatedData.phone ? sanitizeString(validatedData.phone) : undefined,
    }

    const [updatedUser] = await db
      .update(users)
      .set({
        ...sanitizedUpdateData,
        tokenVersion: sql`${users.tokenVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning()

    if (!updatedUser) {
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 404 })
    }

    // Create notification for admin
    await db.insert(notifications).values({
      userId: adminId,
      type: 'SYSTEM',
      title: 'İstifadəçi yeniləndi',
      message: `${updatedUser.firstName} ${updatedUser.lastName} (${updatedUser.email}) məlumatları yeniləndi.`,
      channel: 'APP',
    })

    // Log audit event
    await logAudit({
      user: session.user,
      action: 'USER_UPDATE',
      resource: 'USER',
      resourceId: id,
      details: { 
        changes: validatedData,
        targetUser: `${updatedUser.firstName} ${updatedUser.lastName} (${updatedUser.email})`
      },
      ipAddress,
      userAgent: request.headers.get('user-agent') || undefined,
      success: true,
    })

    // Rol dəyişikliyi — tək mənbə: userService.changeUserRole
    if (roleChanging) {
      await changeUserRole({
        actor: session.user,
        targetId: id,
        newRole: validatedData.role!,
        reason: validatedData.reason ?? '',
        ipAddress,
        userAgent: request.headers.get('user-agent') ?? undefined,
      })
      const refreshed = await db.query.users.findFirst({ where: eq(users.id, id) });
      if (refreshed) Object.assign(updatedUser, refreshed);
    }

    return NextResponse.json({
      user: userRecord(updatedUser),
      message: 'İstifadəçi uğurla yeniləndi',
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 })
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 })
    }
    const patchStatus = (error as { status?: number }).status;
    if (patchStatus === 404 || patchStatus === 409) {
      return NextResponse.json({ error: error instanceof Error ? error.message : 'Xəta' }, { status: patchStatus })
    }
    logger.error('Users PATCH error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

// DELETE - Delete user (soft delete)
export async function DELETE(request: NextRequest) {
  try {
    await requireCsrf(request)
    
    const session = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER'])
    await assertManagedPermission(session.user.role, 'users:manage');
    const adminId = session.user.id
    const adminRole = session.user.role
    const ipAddress = getClientIp(request)
    const tier = getRateLimitTier(session.user.role)
    const rateLimitResult = checkRateLimitByTier('admin:users:delete', `${adminId}:${ipAddress}`, tier)
    
    if (!rateLimitResult.allowed) {
      const { body, status, headers } = rateLimitResponse('Çox sayıda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec)
      return NextResponse.json(body, { status, headers })
    }
    
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ error: 'İstifadəçi ID mütləqdir' }, { status: 400 })
    }

    // Get target user for validation
    const targetUser = await db.query.users.findFirst({
      where: eq(users.id, id),
    })

    if (!targetUser) {
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 404 })
    }

    // Prevent self-deletion
    if (id === adminId) {
      return NextResponse.json({ error: 'Özünüzü silə bilməzsiniz' }, { status: 400 })
    }

    // Check role hierarchy
    if (!canActOnRole(adminRole, targetUser.role)) {
      return NextResponse.json({ error: 'Siz bu istifadəçini silə bilməzsiniz' }, { status: 403 })
    }

    const [deletedUser] = await db
      .update(users)
      .set({
        isActive: false,
        isBlocked: true,
        blockedReason: 'Silindi',
        tokenVersion: sql`${users.tokenVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, id), eq(users.role, targetUser.role)))
      .returning()

    if (!deletedUser) {
      return NextResponse.json({ error: 'Hesab dəyişdirilib. Səhifəni yeniləyin.' }, { status: 409 })
    }
    invalidateUserCache(id)

    // Create notification for admin
    await db.insert(notifications).values({
      userId: adminId,
      type: 'SYSTEM',
      title: 'İstifadəçi silindi',
      message: `${deletedUser.firstName} ${deletedUser.lastName} (${deletedUser.email}) silindi.`,
      channel: 'APP',
    })

    // Log audit event
    await logAudit({
      user: session.user,
      action: 'USER_DELETE',
      resource: 'USER',
      resourceId: id,
      details: { 
        targetUser: `${deletedUser.firstName} ${deletedUser.lastName} (${deletedUser.email})`
      },
      ipAddress,
      userAgent: request.headers.get('user-agent') || undefined,
      success: true,
    })

    return NextResponse.json({
      user: userRecord(deletedUser),
      message: 'İstifadəçi uğurla silindi',
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('Users DELETE error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}