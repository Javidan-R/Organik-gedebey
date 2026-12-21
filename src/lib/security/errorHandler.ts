// src/lib/security/errorHandler.ts
// Enhanced error handling with security considerations

import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { logAudit } from '@/lib/audit'

/**
 * Security error types
 */
export enum SecurityErrorType {
  AUTHENTICATION_FAILED = 'AUTHENTICATION_FAILED',
  AUTHORIZATION_FAILED = 'AUTHORIZATION_FAILED',
  CSRF_VIOLATION = 'CSRF_VIOLATION',
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  INVALID_INPUT = 'INVALID_INPUT',
  SQL_INJECTION_ATTEMPT = 'SQL_INJECTION_ATTEMPT',
  XSS_ATTEMPT = 'XSS_ATTEMPT',
  DATA_EXFILTRATION_ATTEMPT = 'DATA_EXFILTRATION_ATTEMPT',
  MALFORMED_REQUEST = 'MALFORMED_REQUEST',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
}

/**
 * Security error class
 */
export class SecurityError extends Error {
  constructor(
    message: string,
    public type: SecurityErrorType,
    public statusCode: number = 400,
    public details?: Record<string, unknown>
  ) {
    super(message)
    this.name = 'SecurityError'
  }
}

/**
 * Application error class
 */
export class AppError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500,
    public isOperational: boolean = true,
    public details?: Record<string, unknown>
  ) {
    super(message)
    this.name = 'AppError'
    Error.captureStackTrace(this, this.constructor)
  }
}

/**
 * Database error class
 */
export class DatabaseError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 500, true, details)
    this.name = 'DatabaseError'
  }
}

/**
 * Validation error class
 */
export class ValidationError extends AppError {
  constructor(message: string, public validationErrors?: Array<{ field: string; message: string }>) {
    super(message, 400, true, { validationErrors })
    this.name = 'ValidationError'
  }
}

/**
 * Format error for client response (sanitized)
 */
export function formatClientError(error: Error): {
  error: string
  details?: Record<string, unknown>
  statusCode: number
} {
  // Log the full error for debugging
  logger.error('[ErrorHandler]', {
    message: error.message,
    name: error.name,
    stack: error.stack,
  })

  // Return sanitized error to client
  if (error instanceof SecurityError) {
    return {
      error: sanitizeErrorMessage(error.message),
      details: error.type === SecurityErrorType.VALIDATION_ERROR ? error.details : undefined,
      statusCode: error.statusCode,
    }
  }

  if (error instanceof ValidationError) {
    return {
      error: sanitizeErrorMessage(error.message),
      details: { validationErrors: error.validationErrors },
      statusCode: error.statusCode,
    }
  }

  if (error instanceof AppError) {
    return {
      error: error.isOperational ? sanitizeErrorMessage(error.message) : 'Server xətası',
      details: error.isOperational ? error.details : undefined,
      statusCode: error.statusCode,
    }
  }

  // Generic error
  return {
    error: 'Server xətası',
    statusCode: 500,
  }
}

/**
 * Sanitize error messages to prevent information leakage
 */
function sanitizeErrorMessage(message: string): string {
  // Remove potentially sensitive information
  return message
    .replace(/password/gi, '*****')
    .replace(/token/gi, '*****')
    .replace(/secret/gi, '*****')
    .replace(/key/gi, '*****')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '*****@*****.***') // Email addresses
    .replace(/\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, '***-***-****') // Phone numbers
    .substring(0, 200) // Limit length
}

/**
 * Handle API errors with security logging
 */
export async function handleApiError(
  error: unknown,
  request?: Request,
  user?: { id: string; email: string; role: string }
): Promise<NextResponse> {
  const ipAddress = request?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
                    request?.headers.get('x-real-ip') || 
                    'unknown'

  // Log security events
  if (error instanceof SecurityError) {
    await logAudit({
      user: user || { id: null, email: 'anonymous', name: 'Anonymous', role: 'ANONYMOUS', type: 'customer' },
      action: error.type,
      resource: 'SECURITY',
      details: {
        error: error.message,
        ...error.details,
      },
      ipAddress,
      userAgent: request?.headers.get('user-agent') || undefined,
      success: false,
      errorMessage: error.message,
    })
  }

  // Format error response
  const formattedError = error instanceof Error ? formatClientError(error) : {
    error: 'Server xətası',
    statusCode: 500,
  }

  return NextResponse.json(
    {
      error: formattedError.error,
      details: formattedError.details,
    },
    { status: formattedError.statusCode }
  )
}

/**
 * Async error wrapper for API routes
 */
export function withErrorHandling<T>(
  handler: () => Promise<T>,
  errorHandler?: (error: unknown) => Promise<NextResponse>
): Promise<T | NextResponse> {
  return handler().catch((error) => {
    if (errorHandler) {
      return errorHandler(error)
    }
    return handleApiError(error)
  })
}

/**
 * Validate error is operational (safe to show to client)
 */
export function isOperationalError(error: Error): boolean {
  if (error instanceof AppError) {
    return error.isOperational
  }
  return false
}

/**
 * Critical error handler (should restart server)
 */
export function handleCriticalError(error: Error): void {
  logger.error('[CRITICAL ERROR]', {
    message: error.message,
    name: error.name,
    stack: error.stack,
  })

  // In production, you might want to restart the server
  if (process.env.NODE_ENV === 'production') {
    console.error('Critical error occurred. Server restart recommended.')
    // process.exit(1) // Uncomment if you want auto-restart
  }
}

/**
 * Rate limit exceeded error
 */
export function createRateLimitError(retryAfter: number): SecurityError {
  return new SecurityError(
    'Çox sayıda sorğu. Zəhmət olmasa bir az gözləyin.',
    SecurityErrorType.RATE_LIMIT_EXCEEDED,
    429,
    { retryAfter }
  )
}

/**
 * CSRF violation error
 */
export function createCsrfError(): SecurityError {
  return new SecurityError(
    'CSRF token validation failed',
    SecurityErrorType.CSRF_VIOLATION,
    403
  )
}

/**
 * Authentication error
 */
export function createAuthError(message: string = 'Giriş tələb olunur'): SecurityError {
  return new SecurityError(
    message,
    SecurityErrorType.AUTHENTICATION_FAILED,
    401
  )
}

/**
 * Authorization error
 */
export function createAuthzError(message: string = 'İcazəniz yoxdur'): SecurityError {
  return new SecurityError(
    message,
    SecurityErrorType.AUTHORIZATION_FAILED,
    403
  )
}

/**
 * Input validation error
 */
export function createValidationError(
  message: string,
  validationErrors?: Array<{ field: string; message: string }>
): ValidationError {
  return new ValidationError(message, validationErrors)
}

/**
 * SQL injection attempt error
 */
export function createSqlInjectionError(): SecurityError {
  return new SecurityError(
    'Yanlış sorğu formatı',
    SecurityErrorType.SQL_INJECTION_ATTEMPT,
    400
  )
}

/**
 * XSS attempt error
 */
export function createXssError(): SecurityError {
  return new SecurityError(
    'Yanlış məlumat formatı',
    SecurityErrorType.XSS_ATTEMPT,
    400
  )
}

/**
 * Global error logger
 */
export function logGlobalError(error: Error, context?: string): void {
  logger.error(`[Global Error${context ? ` - ${context}` : ''}]`, {
    message: error.message,
    name: error.name,
    stack: error.stack,
  })
}