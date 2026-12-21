// src/lib/validation/inputSanitizer.ts
// Input validation and sanitization utilities

import { z } from 'zod'

/**
 * Sanitize string input to prevent XSS attacks
 */
export function sanitizeString(input: string): string {
  if (typeof input !== 'string') return ''
  
  return input
    .replace(/[<>]/g, '') // Remove angle brackets
    .replace(/javascript:/gi, '') // Remove javascript: protocol
    .replace(/on\w+=/gi, '') // Remove event handlers
    .trim()
}

/**
 * Sanitize HTML content (basic version)
 */
export function sanitizeHtml(input: string): string {
  if (typeof input !== 'string') return ''
  
  // Remove dangerous tags and attributes
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '')
    .replace(/<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi, '')
    .replace(/on\w+\s*=/gi, '') // Remove event handlers
    .replace(/javascript:/gi, '') // Remove javascript: protocol
    .trim()
}

/**
 * Validate and sanitize email
 */
export function sanitizeEmail(email: string): string {
  if (typeof email !== 'string') return ''
  
  return email.toLowerCase().trim()
}

/**
 * Validate and sanitize phone number
 */
export function sanitizePhone(phone: string): string {
  if (typeof phone !== 'string') return ''
  
  // Keep only digits and common phone characters
  return phone.replace(/[^\d+\-\s()]/g, '').trim()
}

/**
 * Sanitize URL to prevent XSS
 */
export function sanitizeUrl(url: string): string {
  if (typeof url !== 'string') return ''
  const trimmed = url.trim()
  if (!trimmed) return ''

  // Relative path-lər (/uploads/..., ./..., ../...) — yeni URL() onları reject edir,
  // amma tətbiq daxilində etibarlıdır
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed
  if (trimmed.startsWith('./') || trimmed.startsWith('../')) return trimmed
  // Yalnız raster data-URI (svg script riskinə görə istisna)
  if (/^data:image\/(png|jpe?g|gif|webp|avif);/i.test(trimmed)) return trimmed

  try {
    const parsed = new URL(trimmed)

    // Only allow http and https protocols
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return ''
    }

    return trimmed
  } catch {
    return ''
  }
}

/**
 * Sanitize numeric input
 */
export function sanitizeNumber(input: unknown): number {
  if (typeof input === 'number') return input
  if (typeof input === 'string') {
    const num = parseFloat(input)
    return isNaN(num) ? 0 : num
  }
  return 0
}

/**
 * Sanitize boolean input
 */
export function sanitizeBoolean(input: unknown): boolean {
  if (typeof input === 'boolean') return input
  if (typeof input === 'string') {
    return input.toLowerCase() === 'true'
  }
  if (typeof input === 'number') {
    return input !== 0
  }
  return false
}

/**
 * Deep sanitize object
 */
export function sanitizeObject<T extends Record<string, unknown>>(obj: T): T {
  const sanitized: Record<string, unknown> = {}
  
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      sanitized[key] = sanitizeString(value)
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map(item => 
        typeof item === 'string' ? sanitizeString(item) : item
      )
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeObject(value as Record<string, unknown>)
    } else {
      sanitized[key] = value
    }
  }
  
  return sanitized as T
}

/**
 * Zod schema for safe string input
 */
export const safeStringSchema = z.string()
  .max(1000, 'Input too long')
  .transform(sanitizeString)

/**
 * Zod schema for safe HTML input
 */
export const safeHtmlSchema = z.string()
  .max(10000, 'HTML content too long')
  .transform(sanitizeHtml)

/**
 * Zod schema for safe email
 */
export const safeEmailSchema = z.string()
  .email('Invalid email format')
  .max(254, 'Email too long')
  .transform(sanitizeEmail)

/**
 * Zod schema for safe URL
 */
export const safeUrlSchema = z.string()
  .url('Invalid URL format')
  .max(500, 'URL too long')
  .transform(sanitizeUrl)

/**
 * Validate SQL injection patterns
 */
export function containsSqlInjection(input: string): boolean {
  const sqlPatterns = [
    /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|EXEC|UNION|WHERE)\b)/i,
    /(--|;|\/\*|\*\/)/,
    /(\bOR\b.*=.*\bOR\b)/i,
    /(\bAND\b.*=.*\bAND\b)/i,
    /(\bXOR\b.*=.*\bXOR\b)/i,
    /(\'|\"|`)/, // Quotes that could escape strings
  ]
  
  return sqlPatterns.some(pattern => pattern.test(input))
}

/**
 * Validate XSS patterns
 */
export function containsXss(input: string): boolean {
  const xssPatterns = [
    /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
    /javascript:/gi,
    /on\w+\s*=/gi,
    /<iframe\b/i,
    /<object\b/i,
    /<embed\b/i,
    /eval\s*\(/gi,
    /expression\s*\(/gi,
  ]
  
  return xssPatterns.some(pattern => pattern.test(input))
}

/**
 * Comprehensive input validation
 */
export function validateInput(input: string, options: {
  checkSqlInjection?: boolean
  checkXss?: boolean
  maxLength?: number
  minLength?: number
}): { valid: boolean; error?: string } {
  if (typeof input !== 'string') {
    return { valid: false, error: 'Input must be a string' }
  }
  
  if (options.minLength && input.length < options.minLength) {
    return { valid: false, error: `Input must be at least ${options.minLength} characters` }
  }
  
  if (options.maxLength && input.length > options.maxLength) {
    return { valid: false, error: `Input must be at most ${options.maxLength} characters` }
  }
  
  if (options.checkSqlInjection && containsSqlInjection(input)) {
    return { valid: false, error: 'Input contains potentially malicious SQL patterns' }
  }
  
  if (options.checkXss && containsXss(input)) {
    return { valid: false, error: 'Input contains potentially malicious XSS patterns' }
  }
  
  return { valid: true }
}

/**
 * Request body sanitizer middleware
 */
export function sanitizeRequestBody<T extends Record<string, unknown>>(body: T): T {
  const sanitized: Record<string, unknown> = sanitizeObject(body)
  
  // Additional validation for common fields
  if ('email' in sanitized && typeof sanitized.email === 'string') {
    sanitized.email = sanitizeEmail(sanitized.email)
  }
  
  if ('phone' in sanitized && typeof sanitized.phone === 'string') {
    sanitized.phone = sanitizePhone(sanitized.phone)
  }
  
  if ('url' in sanitized && typeof sanitized.url === 'string') {
    sanitized.url = sanitizeUrl(sanitized.url)
  }
  
  return sanitized as T
}