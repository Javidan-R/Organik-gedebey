// src/lib/csrf.ts
// Enhanced CSRF protection for admin API routes with HMAC-based validation

import { AuthError } from '@/lib/auth/server'
import { cookies } from 'next/headers'
import { createHmac, timingSafeEqual, randomBytes } from 'crypto'

const CSRF_SECRET = (() => {
  const secret = process.env.CSRF_SECRET;
  if (!secret) {
    throw new Error('CSRF_SECRET environment variable is required. Please set it in your environment configuration.');
  }
  if (secret.length < 32) {
    throw new Error('CSRF_SECRET must be at least 32 characters long for security.');
  }
  return secret;
})();
const CSRF_COOKIE_NAME = 'csrf_token'
const CSRF_HEADER_NAME = 'x-csrf-token'
const CSRF_TOKEN_LENGTH = 32

/**
 * Generate a cryptographically secure random token
 */
function generateToken(): string {
  return randomBytes(CSRF_TOKEN_LENGTH).toString('hex')
}

/**
 * Generate HMAC signature for token using crypto API
 */
function generateSignature(token: string): string {
  return createHmac('sha256', CSRF_SECRET).update(token).digest('hex')
}

/**
 * Generate and set CSRF token in cookie with signature
 */
export async function generateCsrfToken(): Promise<string> {
  const token = generateToken()
  const signature = generateSignature(token)
  const signedToken = `${token}.${signature}`
  
  const cookieStore = await cookies()
  
  cookieStore.set(CSRF_COOKIE_NAME, signedToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 60 * 60 * 24, // 24 hours
    path: '/',
  })
  
  return token // Return unsigned token for client use
}

/**
 * Validate CSRF token from request with signature verification
 */
export async function validateCsrfToken(request: Request): Promise<boolean> {
  try {
    const cookieStore = await cookies()
    const cookieToken = cookieStore.get(CSRF_COOKIE_NAME)?.value
    const headerToken = request.headers.get(CSRF_HEADER_NAME)
    
    if (!cookieToken || !headerToken) {
      return false
    }
    
    // Split cookie token into token and signature
    const parts = cookieToken.split('.')
    const [storedToken, storedSignature] = parts
    if (parts.length !== 2 || !/^[a-f0-9]{64}$/.test(storedToken ?? '') || !/^[a-f0-9]{64}$/.test(storedSignature ?? '')) {
      return false
    }
    
    // Verify signature
    const expectedSignature = generateSignature(storedToken)
    if (!timingSafeEqual(Buffer.from(storedSignature), Buffer.from(expectedSignature))) {
      return false
    }
    
    // Constant-time comparison to prevent timing attacks
    if (storedToken.length !== headerToken.length) {
      return false
    }
    
    // Use timing-safe comparison if available
    if (typeof timingSafeEqual !== 'undefined') {
      const storedBuffer = Buffer.from(storedToken)
      const headerBuffer = Buffer.from(headerToken)
      try {
        return timingSafeEqual(storedBuffer, headerBuffer)
      } catch {
        return false
      }
    } else {
      // Fallback constant-time comparison
      let result = 0
      for (let i = 0; i < storedToken.length; i++) {
        result |= storedToken.charCodeAt(i) ^ headerToken.charCodeAt(i)
      }
      return result === 0
    }
  } catch {
    return false
  }
}

/**
 * Middleware wrapper to validate CSRF for admin routes
 */
export async function requireCsrf(request: Request): Promise<void> {
  const isValid = await validateCsrfToken(request)
  if (!isValid) {
    throw new AuthError('Sorğunu təsdiqləmək mümkün olmadı. Səhifəni yeniləyin.', 403)
  }
}

/**
 * Get CSRF token for client-side usage (unsigned)
 */
export async function getCsrfToken(): Promise<string | null> {
  try {
    const cookieStore = await cookies()
    const signedToken = cookieStore.get(CSRF_COOKIE_NAME)?.value
    if (!signedToken) return null
    
    const [token] = signedToken.split('.')
    return token || null
  } catch {
    return null
  }
}

export { CSRF_COOKIE_NAME, CSRF_HEADER_NAME }
