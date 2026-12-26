// src/lib/security/storeSecurity.ts
// Security utilities for client-side store management

import { z } from 'zod'
import { logger } from '@/lib/logger'

/**
 * Store security configuration
 */
export const STORE_SECURITY_CONFIG = {
  enableEncryption: true,
  enablePersistence: true,
  maxStorageSize: 5 * 1024 * 1024, // 5MB max storage size
  enableSanitization: true,
  enableValidation: true,
}

/**
 * Sensitive data that should never be stored in client-side storage
 */
export const SENSITIVE_DATA_KEYS = [
  'password',
  'passwordHash',
  'creditCard',
  'ssn',
  'socialSecurityNumber',
  'bankAccount',
  'token',
  'secret',
  'apiKey',
  'privateKey',
]

/**
 * Check if data contains sensitive information
 */
export function containsSensitiveData(data: Record<string, unknown>): boolean {
  const dataString = JSON.stringify(data).toLowerCase()
  return SENSITIVE_DATA_KEYS.some(key => dataString.includes(key.toLowerCase()))
}

/**
 * Early-exit variant of containsSensitiveData.
 *
 * The JSON.stringify approach allocates a full serialized copy of the
 * partial on EVERY store set — with hundreds of products in the `products`
 * slice that is a ~1MB string built per cart/product update. This walker
 * checks keys and string values directly and bails on the first hit, so
 * clean data costs a traversal, not a serialization.
 */
const LOWERED_SENSITIVE_KEYS = SENSITIVE_DATA_KEYS.map(k => k.toLowerCase())

export function containsSensitiveDataFast(data: Record<string, unknown>): boolean {
  const stack: unknown[] = [data]
  const loweredKeys = LOWERED_SENSITIVE_KEYS
  const seen = new WeakSet<object>()

  while (stack.length) {
    const node = stack.pop()
    if (node === null || node === undefined) continue

    if (typeof node === 'string') {
      const lower = node.toLowerCase()
      if (loweredKeys.some(k => lower.includes(k))) return true
      continue
    }
    if (typeof node !== 'object' || seen.has(node)) continue
    seen.add(node)

    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      const lowerKey = key.toLowerCase()
      if (loweredKeys.some(k => lowerKey.includes(k))) return true
      if (typeof value === 'string') {
        const lower = value.toLowerCase()
        if (loweredKeys.some(k => lower.includes(k))) return true
      } else if (value !== null && typeof value === 'object') {
        stack.push(value)
      }
    }
  }
  return false
}

/**
 * Sanitize data before storing in client-side storage
 */
export function sanitizeStoreData<T extends Record<string, unknown>>(data: T): T {
  const seen = new WeakSet<object>()
  function sanitize(value: unknown): unknown {
    if (typeof value === 'string') return sanitizeStringValue(value)
    if (value === null || typeof value !== 'object' || value instanceof Date) return value
    if (seen.has(value)) return undefined
    seen.add(value)
    let result: unknown
    if (Array.isArray(value)) {
      result = value.map(sanitize)
    } else {
      result = Object.fromEntries(Object.entries(value).flatMap(([key, item]) => {
        if (['__proto__', 'constructor', 'prototype'].includes(key) ||
          LOWERED_SENSITIVE_KEYS.some(sensitiveKey => key.toLowerCase().includes(sensitiveKey))) return []
        return [[key, sanitize(item)]]
      }))
    }
    seen.delete(value)
    return result
  }
  return sanitize(data) as T
}

/**
 * Sanitize individual string values
 */
function sanitizeStringValue(value: string): string {
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim()
}

/**
 * Validate data structure before storing
 */
export function validateStoreData(data: unknown, schema: z.ZodSchema): unknown {
  try {
    return schema.parse(data)
  } catch (error) {
    logger.error('[Store Security] Data validation failed:', { error })
    return null
  }
}

/**
 * Check storage size limits
 */
export function checkStorageSize(data: Record<string, unknown>): boolean {
  const dataSize = new Blob([JSON.stringify(data)]).size
  return dataSize <= STORE_SECURITY_CONFIG.maxStorageSize
}

/**
 * Encrypt sensitive data for storage (basic implementation)
 * In production, use proper encryption libraries
 */
export function encryptData(data: string): string {
  if (typeof window === 'undefined') return data
  
  try {
    // Simple base64 encoding (not real encryption, use proper encryption in production)
    return btoa(encodeURIComponent(data))
  } catch (error) {
    logger.error('[Store Security] Encryption failed:', { error })
    return data
  }
}

/**
 * Decrypt data from storage
 */
export function decryptData(encryptedData: string): string {
  if (typeof window === 'undefined') return encryptedData
  
  try {
    return decodeURIComponent(atob(encryptedData))
  } catch (error) {
    logger.error('[Store Security] Decryption failed:', { error })
    return encryptedData
  }
}

/**
 * Safe localStorage wrapper with security checks
 */
export const secureLocalStorage = {
  setItem(key: string, value: unknown): boolean {
    try {
      // Check for sensitive data
      if (typeof value === 'object' && value !== null && containsSensitiveData(value as Record<string, unknown>)) {
        logger.warn(`[Store Security] Attempted to store sensitive data with key: ${key}`)
        return false
      }
      
      // Sanitize data
      const sanitizedValue = typeof value === 'object' && value !== null 
        ? sanitizeStoreData(value as Record<string, unknown>)
        : value
      
      // Check size
      if (typeof sanitizedValue === 'object' && !checkStorageSize(sanitizedValue as Record<string, unknown>)) {
        logger.warn(`[Store Security] Data too large for key: ${key}`)
        return false
      }
      
      // Store data
      const serialized = JSON.stringify(sanitizedValue)
      localStorage.setItem(key, encryptData(serialized))
      return true
    } catch (error) {
      logger.error('[Store Security] Failed to set localStorage item:', error)
      return false
    }
  },

  getItem<T>(key: string, schema?: z.ZodSchema): T | null {
    try {
      const item = localStorage.getItem(key)
      if (!item) return null
      
      const decrypted = decryptData(item)
      const parsed = JSON.parse(decrypted)
      
      // Validate if schema provided
      if (schema) {
        return validateStoreData(parsed, schema) as T
      }
      
      return parsed as T
    } catch (error) {
      logger.error('[Store Security] Failed to get localStorage item:', error)
      return null
    }
  },

  removeItem(key: string): void {
    try {
      localStorage.removeItem(key)
    } catch (error) {
      logger.error('[Store Security] Failed to remove localStorage item:', error)
    }
  },

  clear(): void {
    try {
      localStorage.clear()
    } catch (error) {
      logger.error('[Store Security] Failed to clear localStorage:', error)
    }
  },
}

/**
 * Safe sessionStorage wrapper with security checks
 */
export const secureSessionStorage = {
  setItem(key: string, value: unknown): boolean {
    try {
      // Check for sensitive data
      if (typeof value === 'object' && value !== null && containsSensitiveData(value as Record<string, unknown>)) {
        logger.warn(`[Store Security] Attempted to store sensitive data with key: ${key}`)
        return false
      }
      
      // Sanitize data
      const sanitizedValue = typeof value === 'object' && value !== null 
        ? sanitizeStoreData(value as Record<string, unknown>)
        : value
      
      // Check size
      if (typeof sanitizedValue === 'object' && !checkStorageSize(sanitizedValue as Record<string, unknown>)) {
        logger.warn(`[Store Security] Data too large for key: ${key}`)
        return false
      }
      
      // Store data
      const serialized = JSON.stringify(sanitizedValue)
      sessionStorage.setItem(key, encryptData(serialized))
      return true
    } catch (error) {
      logger.error('[Store Security] Failed to set sessionStorage item:', error)
      return false
    }
  },

  getItem<T>(key: string, schema?: z.ZodSchema): T | null {
    try {
      const item = sessionStorage.getItem(key)
      if (!item) return null
      
      const decrypted = decryptData(item)
      const parsed = JSON.parse(decrypted)
      
      // Validate if schema provided
      if (schema) {
        return validateStoreData(parsed, schema) as T
      }
      
      return parsed as T
    } catch (error) {
      logger.error('[Store Security] Failed to get sessionStorage item:', error)
      return null
    }
  },

  removeItem(key: string): void {
    try {
      sessionStorage.removeItem(key)
    } catch (error) {
      logger.error('[Store Security] Failed to remove sessionStorage item:', error)
    }
  },

  clear(): void {
    try {
      sessionStorage.clear()
    } catch (error) {
      logger.error('[Store Security] Failed to clear sessionStorage:', error)
    }
  },
}

/**
 * Schema validation for common store data structures
 */
export const STORE_SCHEMAS = {
  cart: z.object({
    items: z.array(z.object({
      productId: z.string().uuid(),
      variantId: z.string().uuid().optional(),
      qty: z.number().int().min(1).max(100),
    })).max(50),
    updatedAt: z.string().datetime().optional(),
  }),

  userPreferences: z.object({
    locale: z.string().optional(),
    theme: z.enum(['light', 'dark']).optional(),
    currency: z.string().optional(),
    notifications: z.boolean().optional(),
  }),

  recentSearches: z.array(z.string().max(100)).max(10),
}

/**
 * Clear all sensitive data from storage
 */
export function clearSensitiveData(): void {
  try {
    // Clear known sensitive keys
    SENSITIVE_DATA_KEYS.forEach(key => {
      secureLocalStorage.removeItem(key)
      secureSessionStorage.removeItem(key)
    })
    
    // Clear any keys that might contain sensitive data
    const allKeys = [...Object.keys(localStorage), ...Object.keys(sessionStorage)]
    allKeys.forEach(key => {
      if (SENSITIVE_DATA_KEYS.some(sensitive => 
        key.toLowerCase().includes(sensitive.toLowerCase()))) {
        secureLocalStorage.removeItem(key)
        secureSessionStorage.removeItem(key)
      }
    })
  } catch (error) {
    logger.error('[Store Security] Failed to clear sensitive data:', error)
  }
}

/**
 * Perform store security health check
 */
type SecurityHealthCheckResult = {
  healthy: boolean
  issues: string[]
  recommendations: string[]
}

export function performStoreSecurityHealthCheck(): SecurityHealthCheckResult {
  const issues: string[] = []
  const recommendations: string[] = []

  // Check for localStorage availability
  try {
    localStorage.setItem('test', 'test')
    localStorage.removeItem('test')
  } catch {
    issues.push('localStorage is not available or disabled')
  }

  // Check for sessionStorage availability
  try {
    sessionStorage.setItem('test', 'test')
    sessionStorage.removeItem('test')
  } catch {
    issues.push('sessionStorage is not available or disabled')
  }

  // Check storage size
  try {
    const testData = new Array(10000).fill('test').join('')
    localStorage.setItem('sizeTest', testData)
    localStorage.removeItem('sizeTest')
  } catch {
    recommendations.push('Storage is nearly full, consider implementing data cleanup')
  }

  // Check for sensitive data in storage
  try {
    const allKeys = [...Object.keys(localStorage), ...Object.keys(sessionStorage)]
    const sensitiveKeysFound = allKeys.filter(key => 
      SENSITIVE_DATA_KEYS.some(sensitive => 
        key.toLowerCase().includes(sensitive.toLowerCase()))
    )
    
    if (sensitiveKeysFound.length > 0) {
      issues.push(`Found potentially sensitive keys in storage: ${sensitiveKeysFound.join(', ')}`)
    }
  } catch (error) {
    logger.error('[Store Security] Failed to check for sensitive data:', error)
  }

  return {
    healthy: issues.length === 0,
    issues,
    recommendations,
  }
}
