// In-memory rate limiter for API routes (per-instance; use Upstash in multi-instance prod).

type Entry = { count: number; resetAt: number }

const stores = new Map<string, Map<string, Entry>>()
const MAX_BUCKET_ENTRIES = 10_000
let lastCleanupAt = 0

export type RateLimitResult = {
  allowed: boolean
  remaining: number
  retryAfterSec: number
}

export type RateLimitTier = 'STRICT' | 'MODERATE' | 'LENIENT'

export interface RateLimitConfig {
  max: number
  windowMs: number
}

export const RATE_LIMIT_TIERS: Record<RateLimitTier, RateLimitConfig> = {
  STRICT: { max: 10, windowMs: 60 * 1000 }, // 10 requests per minute
  MODERATE: { max: 30, windowMs: 60 * 1000 }, // 30 requests per minute
  LENIENT: { max: 100, windowMs: 60 * 1000 }, // 100 requests per minute
}

export function getRateLimitTier(userRole: string): RateLimitTier {
  const role = userRole.toUpperCase()
  switch (role) {
    case 'SUPERADMIN':
    case 'ADMIN':
      return 'LENIENT'
    case 'MANAGER':
    case 'WAREHOUSE_STAFF':
      return 'MODERATE'
    default:
      return 'STRICT'
  }
}

export function getClientIp(req: { headers: { get(name: string): string | null } }): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    req.headers.get('x-real-ip') ??
    'unknown'
  )
}

export function checkRateLimit(
  bucket: string,
  key: string,
  max: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now()
  if (!Number.isSafeInteger(max) || max < 1 || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error('Invalid rate limit configuration')
  }
  if (now - lastCleanupAt >= 60_000) {
    for (const [name, entries] of stores) {
      for (const [entryKey, entry] of entries) if (entry.resetAt <= now) entries.delete(entryKey)
      if (!entries.size) stores.delete(name)
    }
    lastCleanupAt = now
  }
  let store = stores.get(bucket)
  if (!store) {
    store = new Map()
    stores.set(bucket, store)
  }

  const entry = store.get(key)
  const retryAfterSec = Math.ceil(windowMs / 1000)

  if (!entry || entry.resetAt <= now) {
    // Reject new identities while full; evicting live entries lets an attacker reset limits.
    if (!entry && store.size >= MAX_BUCKET_ENTRIES) return { allowed: false, remaining: 0, retryAfterSec }
    store.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: max - 1, retryAfterSec }
  }

  if (entry.count >= max) {
    const remainingMs = entry.resetAt - now
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil(remainingMs / 1000)),
    }
  }

  entry.count++
  return { allowed: true, remaining: max - entry.count, retryAfterSec }
}

export function checkRateLimitByTier(
  bucket: string,
  key: string,
  tier: RateLimitTier
): RateLimitResult {
  const config = RATE_LIMIT_TIERS[tier]
  return checkRateLimit(bucket, key, config.max, config.windowMs)
}

export function rateLimitResponse(message: string, retryAfterSec: number) {
  return {
    body: { error: message },
    status: 429,
    headers: {
      'Retry-After': String(retryAfterSec),
      'X-RateLimit-Remaining': '0',
    },
  } as const
}
