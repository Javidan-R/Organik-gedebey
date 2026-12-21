// src/lib/audit.ts
// Audit logging system for tracking admin actions

import { db } from '@/lib/db'
import { auditLogs, type NewAuditLog } from '@/lib/db/schema/auditLogs'
import { type SessionUser } from '@/lib/auth'
import { logger } from '@/lib/logger'

export type AuditAction =
  | import('./security/securityMonitoring').SecurityEventType
  | import('./security/errorHandler').SecurityErrorType
  | 'USER_CREATE' | 'USER_UPDATE' | 'CATEGORY_ARCHIVE'
  | 'GDPR_REQUEST_CREATED' | 'GDPR_RIGHT_TO_ACCESS_COMPLETED' | 'GDPR_RIGHT_TO_ERASURE_COMPLETED' | 'GDPR_RIGHT_TO_PORTABILITY_COMPLETED'
  | 'CONSENT_RECORDED' | 'CONSENT_WITHDRAWN' | 'SESSION_INVALIDATED'
  | 'API_KEY_CREATED' | 'API_KEY_EXPIRED' | 'API_KEY_REVOKED' | 'API_KEY_DELETED' | 'API_KEY_PERMISSIONS_UPDATED'
  | 'INCIDENT_CREATED' | 'INCIDENT_ACKNOWLEDGED' | 'INCIDENT_RESOLVED' | 'INCIDENT_CLOSED'
  | 'USER_LOGIN'
  | 'SESSION_ROTATION' | 'LOGIN' | 'LOGOUT' | 'REGISTER' | 'PASSWORD_RESET' | 'TOKEN_REFRESH' | 'LOGIN_FAILURE'
  | 'USER_LOGOUT'
  | 'USER_BLOCK'
  | 'USER_UNBLOCK'
  | 'USER_ROLE_CHANGE'
  | 'USER_DELETE'
  | 'PRODUCT_CREATE'
  | 'PRODUCT_UPDATE'
  | 'PRODUCT_DELETE'
  | 'PRODUCT_ARCHIVE'
  | 'CATEGORY_CREATE'
  | 'CATEGORY_UPDATE'
  | 'CATEGORY_REORDER'
  | 'CATEGORY_DELETE'
  | 'ORDER_STATUS_CHANGE'
  | 'ORDER_CANCEL'
  | 'COUPON_CREATE'
  | 'COUPON_UPDATE'
  | 'COUPON_DELETE'
  | 'SETTINGS_UPDATE'
  | 'PASSWORD_CHANGE'
  | 'CSRF_VIOLATION'
  | 'RATE_LIMIT_EXCEEDED'

export type AuditResource =
  | 'SECURITY' | 'GDPR' | 'CONSENT' | 'SESSION' | 'API_KEY' | 'INCIDENT'
  | 'USER'
  | 'PRODUCT'
  | 'CATEGORY'
  | 'ORDER'
  | 'COUPON'
  | 'SETTINGS'
  | 'AUTH'
  | 'SYSTEM'

/**
 * Log an audit event
 */
export async function logAudit(params: {
  user: Pick<SessionUser, 'email' | 'role'> & { id: string | null } & Partial<Pick<SessionUser, 'name' | 'type'>>
  action: AuditAction
  resource: AuditResource
  resourceId?: string
  details?: Record<string, unknown>
  ipAddress?: string
  userAgent?: string
  success?: boolean
  errorMessage?: string
}): Promise<void> {
  try {
    const auditLog: NewAuditLog = {
      userId: params.user.id,
      userEmail: params.user.email,
      userRole: params.user.role,
      action: params.action,
      resource: params.resource,
      resourceId: params.resourceId || null,
      details: params.details || null,
      ipAddress: params.ipAddress || null,
      userAgent: params.userAgent || null,
      success: params.success ?? true,
      errorMessage: params.errorMessage || null,
    }

    await db.insert(auditLogs).values(auditLog)
  } catch (error) {
    // Log errors but don't throw - audit logging shouldn't break the main flow
    logger.error('[Audit] Failed to log audit event:', { error })
  }
}

/**
 * Get audit logs for a specific user
 */
export async function getUserAuditLogs(
  userId: string,
  limit: number = 50
): Promise<typeof auditLogs.$inferSelect[]> {
  try {
    const { eq, desc } = await import('drizzle-orm')
    return await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.userId, userId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
  } catch (error) {
    logger.error('[Audit] Failed to get user audit logs:', { error })
    return []
  }
}

/**
 * Get audit logs for a specific resource
 */
export async function getResourceAuditLogs(
  resource: AuditResource,
  resourceId: string,
  limit: number = 50
): Promise<typeof auditLogs.$inferSelect[]> {
  try {
    const { eq, and, desc } = await import('drizzle-orm')
    return await db
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.resource, resource),
          eq(auditLogs.resourceId, resourceId)
        )
      )
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
  } catch (error) {
    logger.error('[Audit] Failed to get resource audit logs:', { error })
    return []
  }
}

/**
 * Get recent audit logs for admin dashboard
 */
export async function getRecentAuditLogs(
  limit: number = 100
): Promise<typeof auditLogs.$inferSelect[]> {
  try {
    const { desc } = await import('drizzle-orm')
    return await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
  } catch (error) {
    logger.error('[Audit] Failed to get recent audit logs:', { error })
    return []
  }
}

/**
 * Get audit logs by action type
 */
export async function getAuditLogsByAction(
  action: AuditAction,
  limit: number = 50
): Promise<typeof auditLogs.$inferSelect[]> {
  try {
    const { eq, desc } = await import('drizzle-orm')
    return await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, action))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
  } catch (error) {
    logger.error('[Audit] Failed to get audit logs by action:', { error })
    return []
  }
}
