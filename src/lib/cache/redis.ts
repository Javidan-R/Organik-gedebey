import { Redis } from '@upstash/redis';

// Redis cache configuration for advanced caching strategies
let redis: Redis | null = null;
 
export function getRedisClient() {
  if (redis === null && process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    try {
      const url = process.env.UPSTASH_REDIS_REST_URL;
      const host = new URL(url).hostname;
      // Placeholder/typo URL-lər (məs. "https://...") Upstash client-də
      // UrlError atır — real host tələb et, olmursa cache sadəcə söndürülür.
      if (new URL(url).protocol === 'https:' && host.includes('.') && !host.startsWith('...')) {
        redis = new Redis({ url, token: process.env.UPSTASH_REDIS_REST_TOKEN });
      }
    } catch {
      redis = null;
    }
  }
  return redis;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client) return null;
  
  try {
    const data = await client.get(key);
    return data ? JSON.parse(data as string) : null;
  } catch (error) {
    console.error('[Cache Get Error]', error);
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttl: number = 3600): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  
  try {
    await client.set(key, JSON.stringify(value), { ex: ttl });
  } catch (error) {
    console.error('[Cache Set Error]', error);
  }
}

export async function cacheDelete(key: string): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  
  try {
    await client.del(key);
  } catch (error) {
    console.error('[Cache Delete Error]', error);
  }
}

export async function cacheInvalidatePattern(pattern: string): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  
  try {
    const keys = await client.keys(pattern);
    if (keys.length > 0) {
      await client.del(...keys);
    }
  } catch (error) {
    console.error('[Cache Invalidate Error]', error);
  }
}
