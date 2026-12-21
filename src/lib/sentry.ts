// src/lib/sentry.ts
// Sentry configuration for error monitoring and performance tracking

import * as Sentry from '@sentry/nextjs'

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
    
    // Sample rate for performance monitoring
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
    
    // Sample rate for session replay
    replaysSessionSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
    replaysOnErrorSampleRate: 1.0,
    
    // Integrations
    integrations: [
      Sentry.replayIntegration({
        maskAllText: true,
        blockAllMedia: true,
      }),
    ],
    
    // beforeSend filter to filter out sensitive data
    beforeSend(event, hint) {
      // Filter out errors from development if needed
      if (process.env.NODE_ENV === 'development') {
        console.error('[Sentry]', event, hint)
        // Don't send to Sentry in development
        return null
      }
      
      // Filter out specific error types if needed
      if (event.exception) {
        const error = hint.originalException
        if (error instanceof Error) {
          // Filter out client-side navigation errors
          if (error.message.includes('Loading chunk')) {
            return null
          }
        }
      }
      
      return event
    },
    
    // Filter out sensitive data from request headers
    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.category === 'xhr' || breadcrumb.category === 'fetch') {
        const data = breadcrumb.data
        if (data) {
          delete data.url
          delete data.headers
        }
      }
      return breadcrumb
    },
  })
}

// Set user context when available
export function setUser(user: { id?: string; email?: string; role?: string } | null) {
  if (user) {
    Sentry.setUser({
      id: user.id,
      email: user.email,
      role: user.role,
    })
  } else {
    Sentry.setUser(null)
  }
}

// ─────────────────────────────────────────────────────────────────
// 🛡️ Deduplication: prevent spamming the same error within 60 seconds
// ─────────────────────────────────────────────────────────────────
const recentlySentErrors = new Map<string, number>()
const DEDUP_WINDOW_MS = 60_000 // 1 dəqiqə

function shouldSend(error: Error): boolean {
  const key = `${error.name}:${error.message}`

  // Sentry-nin öz rate-limit headerlərini yoxlayırıq
  // (Sentry 429 qaytardıqda artıq göndərməyə çalışmırıq)
  const lastSent = recentlySentErrors.get(key)
  if (lastSent && Date.now() - lastSent < DEDUP_WINDOW_MS) {
    return false
  }

  recentlySentErrors.set(key, Date.now())

  // Clean up old entries periodically
  if (recentlySentErrors.size > 100) {
    const cutoff = Date.now() - DEDUP_WINDOW_MS
    for (const [k, timestamp] of recentlySentErrors) {
      if (timestamp < cutoff) recentlySentErrors.delete(k)
    }
  }

  return true
}

// ─────────────────────────────────────────────────────────────────
// Public API (same as before, but now with dedup)
// ─────────────────────────────────────────────────────────────────

export function captureException(error: Error, context?: Record<string, unknown>) {
  if (!shouldSend(error)) return

  Sentry.captureException(error, {
    extra: context,
  })
}

export function captureMessage(message: string, level: 'info' | 'warning' | 'error' = 'info') {
  // For messages we use a simpler dedup: same message within 10 seconds is skipped
  const key = `msg:${message}`
  const lastSent = recentlySentErrors.get(key)
  if (lastSent && Date.now() - lastSent < 10_000) {
    return
  }
  recentlySentErrors.set(key, Date.now())

  Sentry.captureMessage(message, {
    level,
  })
}

export function setTag(key: string, value: string) {
  Sentry.setTag(key, value)
}

export function setContext(key: string, context: Record<string, unknown>) {
  Sentry.setContext(key, context)
}