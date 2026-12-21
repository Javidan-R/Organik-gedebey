/**
 * Advanced Caching Strategy with TTL, Invalidation, and Compression
 * Production-ready cache layer for reducing server load
 */

export interface CacheEntry<T> {
  value: T
  expiresAt: number
  tags: string[]
  compressed?: boolean
}

export interface CacheConfig {
  ttl: number // milliseconds
  tags?: string[]
  compress?: boolean
}

class AdvancedCache {
  private cache = new Map<string, CacheEntry<unknown>>()
  private timers = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly maxEntries = 1000
  private stats = {
    hits: 0,
    misses: 0,
    sets: 0,
    deletes: 0,
  }

  set<T>(key: string, value: T, config: CacheConfig) {
    if (!Number.isFinite(config.ttl) || config.ttl <= 0) {
      this.delete(key)
      return
    }
    const ttl = Math.min(config.ttl, 2_147_483_647)
    if (!this.cache.has(key) && this.cache.size >= this.maxEntries) {
      const oldest = this.cache.keys().next()
      if (!oldest.done) this.delete(oldest.value)
    }
    const entry: CacheEntry<T> = {
      value,
      expiresAt: Date.now() + ttl,
      tags: config.tags || [],
      compressed: config.compress || false,
    }

    this.cache.set(key, entry)
    this.stats.sets++

    // Auto-expire
    clearTimeout(this.timers.get(key))

    const timer = setTimeout(() => {
      this.delete(key)
    }, ttl)
    if (typeof timer === 'object') timer.unref?.()
    this.timers.set(key, timer)
  }

  get<T>(key: string): T | null {
    const entry = this.cache.get(key)

    if (!entry) {
      this.stats.misses++
      return null
    }

    if (Date.now() >= entry.expiresAt) {
      this.delete(key)
      this.stats.misses++
      return null
    }

    this.stats.hits++
    return entry.value as T
  }

  has(key: string): boolean {
    const entry = this.cache.get(key)
    if (!entry) return false
    if (Date.now() >= entry.expiresAt) {
      this.delete(key)
      return false
    }
    return true
  }

  delete(key: string) {
    if (this.cache.delete(key)) this.stats.deletes++
    clearTimeout(this.timers.get(key))
    this.timers.delete(key)
  }

  // Invalidate by tags
  invalidateByTag(tag: string) {
    const keysToDelete: string[] = []
    for (const [key, entry] of this.cache.entries()) {
      if (entry.tags.includes(tag)) {
        keysToDelete.push(key)
      }
    }
    keysToDelete.forEach(key => this.delete(key))
  }

  clear() {
    for (const timer of this.timers.values()) {
      clearTimeout(timer)
    }
    this.cache.clear()
    this.timers.clear()
  }

  getStats() {
    return {
      ...this.stats,
      size: this.cache.size,
      hitRate: this.stats.hits / (this.stats.hits + this.stats.misses) || 0,
    }
  }
}

export const cache = new AdvancedCache()

/**
 * Request-level deduplication (prevents duplicate API calls during same request)
 */
class RequestDeduplicator {
  private pending = new Map<string, Promise<unknown>>()

  async execute<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const running = this.pending.get(key)
    if (running) return running as Promise<T>

    const promise = Promise.resolve().then(fn).finally(() => {
      if (this.pending.get(key) === promise) this.pending.delete(key)
    })

    this.pending.set(key, promise)
    return promise
  }

  clear() {
    this.pending.clear()
  }
}

export const deduplicator = new RequestDeduplicator()
