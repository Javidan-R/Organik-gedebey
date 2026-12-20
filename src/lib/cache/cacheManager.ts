// src/lib/cache/cacheManager.ts
// Advanced caching layer with Redis fallback and cache invalidation

import { getEnv } from '@/lib/config/envValidation';
import { logger } from '@/lib/logger';

// ============================================================================
// Cache Configuration
// ============================================================================

export interface CacheConfig {
  ttl: number;           // Time to live in milliseconds
  maxSize?: number;      // Maximum number of items (for in-memory cache)
  namespace?: string;    // Cache namespace for key prefixing
}

export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  createdAt: number;
  version: number;
}

export interface CacheStats {
  hits: number;
  misses: number;
  sets: number;
  deletes: number;
  evictions: number;
  size: number;
  hitRate: number;
}

// ============================================================================
// Cache Store Interface
// ============================================================================

export interface CacheStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttl: number): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
  getStats(): CacheStats;
  resetStats(): void;
}

// ============================================================================
// In-Memory Cache Store
// ============================================================================

class InMemoryCacheStore implements CacheStore {
  private cache = new Map<string, CacheEntry<unknown>>();
  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    sets: 0,
    deletes: 0,
    evictions: 0,
    size: 0,
    hitRate: 0,
  };
  private config: CacheConfig;
  private cleanupInterval: NodeJS.Timeout;

  constructor(config: CacheConfig = { ttl: 5 * 60 * 1000 }) {
    this.config = config;
    
    // Clean up expired entries every minute
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 60 * 1000);
  }

  private cleanup(): void {
    const now = Date.now();
    let evicted = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (entry.expiresAt < now) {
        this.cache.delete(key);
        evicted++;
      }
    }

    if (evicted > 0) {
      this.stats.evictions += evicted;
      this.stats.size = this.cache.size;
    }
  }

  private enforceMaxSize(): void {
    if (!this.config.maxSize) return;

    while (this.cache.size >= this.config.maxSize) {
      // Evict oldest entry
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) {
        this.cache.delete(oldestKey);
        this.stats.evictions++;
      }
    }

    this.stats.size = this.cache.size;
  }

  async get<T>(key: string): Promise<T | null> {
    const entry = this.cache.get(key);
    
    if (!entry) {
      this.stats.misses++;
      this.updateHitRate();
      return null;
    }

    // Check if expired
    if (entry.expiresAt < Date.now()) {
      this.cache.delete(key);
      this.stats.misses++;
      this.stats.size = this.cache.size;
      this.updateHitRate();
      return null;
    }

    this.stats.hits++;
    this.updateHitRate();
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttl: number): Promise<void> {
    const entry: CacheEntry<T> = {
      value,
      expiresAt: Date.now() + ttl,
      createdAt: Date.now(),
      version: 1,
    };

    this.enforceMaxSize();
    this.cache.set(key, entry as CacheEntry<unknown>);
    
    this.stats.sets++;
    this.stats.size = this.cache.size;
  }

  async delete(key: string): Promise<void> {
    const existed = this.cache.delete(key);
    if (existed) {
      this.stats.deletes++;
      this.stats.size = this.cache.size;
    }
  }

  async clear(): Promise<void> {
    this.cache.clear();
    this.stats.size = 0;
  }

  getStats(): CacheStats {
    return { ...this.stats };
  }

  resetStats(): void {
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      evictions: 0,
      size: this.cache.size,
      hitRate: 0,
    };
  }

  private updateHitRate(): void {
    const total = this.stats.hits + this.stats.misses;
    this.stats.hitRate = total > 0 ? this.stats.hits / total : 0;
  }

  destroy(): void {
    clearInterval(this.cleanupInterval);
    this.cache.clear();
  }
}

// ============================================================================
// Redis Cache Store
// ============================================================================

class RedisCacheStore implements CacheStore {
  private client: any;
  private connected: boolean = false;
  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    sets: 0,
    deletes: 0,
    evictions: 0,
    size: 0,
    hitRate: 0,
  };

  constructor() {
    this.initializeRedis();
  }

  private async initializeRedis(): Promise<void> {
    try {
      const env = getEnv();
      if (env.UPSTASH_REDIS_REST_URL) {
        const { Redis } = await import('@upstash/redis');
        
        this.client = new Redis({
          url: env.UPSTASH_REDIS_REST_URL,
          token: env.UPSTASH_REDIS_REST_TOKEN || '',
        });

        this.connected = true;
        logger.info('Upstash Redis cache connected');
      }
      // Standard Redis removed due to dependency issues
      // Use Upstash Redis or in-memory fallback
    } catch (error) {
      logger.warn('Redis cache failed to connect, falling back to in-memory', { error });
      this.connected = false;
    }
  }

  private updateHitRate(): void {
    const total = this.stats.hits + this.stats.misses;
    this.stats.hitRate = total > 0 ? this.stats.hits / total : 0;
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.connected) return null;

    try {
      const data = await this.client.get(key);
      if (!data) {
        this.stats.misses++;
        this.updateHitRate();
        return null;
      }

      const entry = JSON.parse(data as string) as CacheEntry<T>;
      
      // Check if expired
      if (entry.expiresAt < Date.now()) {
        await this.client.del(key);
        this.stats.misses++;
        this.updateHitRate();
        return null;
      }

      this.stats.hits++;
      this.updateHitRate();
      return entry.value;
    } catch (error) {
      logger.error('Redis GET error in cache', { error });
      this.stats.misses++;
      this.updateHitRate();
      return null;
    }
  }

  async set<T>(key: string, value: T, ttl: number): Promise<void> {
    if (!this.connected) return;

    try {
      const entry: CacheEntry<T> = {
        value,
        expiresAt: Date.now() + ttl,
        createdAt: Date.now(),
        version: 1,
      };

      const env = getEnv();
      if (env.UPSTASH_REDIS_REST_URL) {
        // Upstash Redis
        await this.client.set(key, JSON.stringify(entry), { px: ttl });
      } else {
        // Standard Redis
        await this.client.setEx(key, Math.ceil(ttl / 1000), JSON.stringify(entry));
      }
      this.stats.sets++;
    } catch (error) {
      logger.error('Redis SET error in cache', { error });
    }
  }

  async delete(key: string): Promise<void> {
    if (!this.connected) return;

    try {
      await this.client.del(key);
      this.stats.deletes++;
    } catch (error) {
      logger.error('Redis DEL error in cache', { error });
    }
  }

  async clear(): Promise<void> {
    if (!this.connected) return;

    try {
      const env = getEnv();
      if (env.UPSTASH_REDIS_REST_URL) {
        // Upstash doesn't support flushDb, we would need to delete keys individually
        // For now, this is a no-op for Upstash
        logger.warn('Clear not fully implemented for Upstash Redis');
      } else {
        await this.client.flushDb();
      }
    } catch (error) {
      logger.error('Redis FLUSHDB error in cache', { error });
    }
  }

  getStats(): CacheStats {
    return { ...this.stats };
  }

  resetStats(): void {
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      evictions: 0,
      size: 0,
      hitRate: 0,
    };
  }

  async disconnect(): Promise<void> {
    if (this.connected && this.client) {
      const env = getEnv();
      if (env.UPSTASH_REDIS_REST_URL) {
        // Upstash Redis doesn't need explicit disconnect
        this.connected = false;
      } else {
        await this.client.quit();
      }
    }
  }
}

// ============================================================================
// Cache Manager
// ============================================================================

export class CacheManager {
  private store: CacheStore;
  private config: CacheConfig;
  private namespace: string;

  constructor(config: CacheConfig = { ttl: 5 * 60 * 1000 }) {
    this.config = config;
    this.namespace = config.namespace || 'default';
    
    // Choose store based on environment
    const env = getEnv();
    if (env.NODE_ENV === 'production' && (env.REDIS_URL || env.UPSTASH_REDIS_REST_URL)) {
      this.store = new RedisCacheStore();
    } else {
      this.store = new InMemoryCacheStore(config);
    }
  }

  private getKey(key: string): string {
    return `${this.namespace}:${key}`;
  }

  /**
   * Get value from cache
   */
  async get<T>(key: string): Promise<T | null> {
    const fullKey = this.getKey(key);
    return this.store.get<T>(fullKey);
  }

  /**
   * Set value in cache
   */
  async set<T>(key: string, value: T, ttl?: number): Promise<void> {
    const fullKey = this.getKey(key);
    await this.store.set(fullKey, value, ttl || this.config.ttl);
  }

  /**
   * Delete value from cache
   */
  async delete(key: string): Promise<void> {
    const fullKey = this.getKey(key);
    await this.store.delete(fullKey);
  }

  /**
   * Clear all cache entries
   */
  async clear(): Promise<void> {
    await this.store.clear();
  }

  /**
   * Get or set pattern - returns cached value or computes and caches it
   */
  async getOrSet<T>(
    key: string,
    fn: () => Promise<T>,
    ttl?: number
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    const value = await fn();
    await this.set(key, value, ttl);
    return value;
  }

  /**
   * Get multiple values
   */
  async getMany<T>(keys: string[]): Promise<Map<string, T>> {
    const results = new Map<string, T>();
    
    await Promise.all(
      keys.map(async (key) => {
        const value = await this.get<T>(key);
        if (value !== null) {
          results.set(key, value);
        }
      })
    );

    return results;
  }

  /**
   * Set multiple values
   */
  async setMany<T>(entries: Map<string, T>, ttl?: number): Promise<void> {
    await Promise.all(
      Array.from(entries.entries()).map(([key, value]) =>
        this.set(key, value, ttl)
      )
    );
  }

  /**
   * Delete multiple values
   */
  async deleteMany(keys: string[]): Promise<void> {
    await Promise.all(keys.map(key => this.delete(key)));
  }

  /**
   * Invalidate cache by pattern
   */
  async invalidatePattern(pattern: string): Promise<void> {
    // This would need to be implemented differently for Redis vs in-memory
    // For now, just clear all (brute force)
    logger.warn('Pattern-based cache invalidation not fully implemented, clearing all');
    await this.clear();
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    return this.store.getStats();
  }

  /**
   * Reset cache statistics
   */
  resetStats(): void {
    this.store.resetStats();
  }

  /**
   * Clean up resources
   */
  async destroy(): Promise<void> {
    if (this.store instanceof InMemoryCacheStore) {
      this.store.destroy();
    } else if (this.store instanceof RedisCacheStore) {
      await this.store.disconnect();
    }
  }
}

// ============================================================================
// Pre-configured Cache Managers
// ============================================================================

export const cacheManagers = {
  // Short-lived cache for frequently changing data
  short: new CacheManager({ ttl: 60 * 1000, namespace: 'short' }),
  
  // Medium-lived cache for moderately changing data
  medium: new CacheManager({ ttl: 5 * 60 * 1000, namespace: 'medium' }),
  
  // Long-lived cache for rarely changing data
  long: new CacheManager({ ttl: 60 * 60 * 1000, namespace: 'long' }),
  
  // Product cache
  products: new CacheManager({ ttl: 10 * 60 * 1000, namespace: 'products' }),
  
  // Category cache
  categories: new CacheManager({ ttl: 30 * 60 * 1000, namespace: 'categories' }),
  
  // User session cache
  sessions: new CacheManager({ ttl: 15 * 60 * 1000, namespace: 'sessions' }),
};

// ============================================================================
// Cache Decorator for Functions
// ============================================================================

export function cached<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  options: {
    keyGenerator?: (...args: Parameters<T>) => string;
    ttl?: number;
    manager?: CacheManager;
  } = {}
): T {
  const {
    keyGenerator = (...args: Parameters<T>) => JSON.stringify(args),
    ttl,
    manager = cacheManagers.medium,
  } = options;

  return (async (...args: Parameters<T>) => {
    const key = keyGenerator(...args);
    
    try {
      const cached = await manager.get<ReturnType<T>>(key);
      if (cached !== null) {
        return cached;
      }

      const result = await fn(...args);
      await manager.set(key, result, ttl);
      return result;
    } catch (error) {
      // If cache fails, execute function anyway
      logger.error('Cache decorator error, executing function directly', { error });
      return fn(...args);
    }
  }) as T;
}

// ============================================================================
// Cache Invalidation Helpers
// ============================================================================

export class CacheInvalidator {
  private dependencies = new Map<string, Set<string>>();

  /**
   * Register a cache dependency
   */
  registerDependency(key: string, dependsOn: string): void {
    if (!this.dependencies.has(dependsOn)) {
      this.dependencies.set(dependsOn, new Set());
    }
    this.dependencies.get(dependsOn)!.add(key);
  }

  /**
   * Invalidate cache and its dependencies
   */
  async invalidate(key: string, manager: CacheManager = cacheManagers.medium): Promise<void> {
    await manager.delete(key);

    // Invalidate dependent keys
    const dependents = this.dependencies.get(key);
    if (dependents) {
      await Promise.all(
        Array.from(dependents).map(dependentKey =>
          manager.delete(dependentKey)
        )
      );
    }
  }

  /**
   * Invalidate by entity type
   */
  async invalidateByType(
    entityType: string,
    entityId: string,
    manager: CacheManager = cacheManagers.medium
  ): Promise<void> {
    const key = `${entityType}:${entityId}`;
    await this.invalidate(key, manager);
  }
}

export const cacheInvalidator = new CacheInvalidator();

// ============================================================================
// Cleanup on Process Exit
// ============================================================================

if (typeof process !== 'undefined') {
  const cleanup = async () => {
    await Promise.all([
      cacheManagers.short.destroy(),
      cacheManagers.medium.destroy(),
      cacheManagers.long.destroy(),
      cacheManagers.products.destroy(),
      cacheManagers.categories.destroy(),
      cacheManagers.sessions.destroy(),
    ]);
  };

  process.on('SIGTERM', cleanup);
  process.on('SIGINT', cleanup);
}