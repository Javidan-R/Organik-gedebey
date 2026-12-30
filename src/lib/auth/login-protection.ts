import { Redis } from '@upstash/redis';
import { createHash } from 'node:crypto';
import { checkRateLimit, type RateLimitResult } from '@/lib/rate-limit';

const WINDOW_SECONDS = 900;
const MAX_ATTEMPTS = 10;
const reserveScript = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {count, redis.call('TTL', KEYS[1])}
`;
let cached: Redis | null | undefined;
function client() {
  if (cached !== undefined) return cached;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  cached = null;
  if (!url || !token) return cached;
  try {
    const parsed = new URL(url);
    // Placeholder/env typo qoruması: real Upstash host-u həmişə nöqtə ilə
    // ayrılmış domain-dir (məs. "xxx.upstash.io"); "https://..." kimi
    // nat_placeholder dəyərlər Upstash HttpClient-də UrlError atır.
    const host = parsed.hostname;
    const looksReal = parsed.protocol === 'https:' && host.includes('.') && !host.startsWith('...');
    if (looksReal) cached = new Redis({ url, token });
  } catch {
    cached = null;
  }
  return cached;
}
export async function reserveLoginAttempt(scope: 'admin' | 'customer', identity: string): Promise<RateLimitResult> {
  const digest = createHash('sha256').update(identity).digest('hex');
  const key = `lockout:${scope}:${digest}`;
  const redis = client();
  if (!redis) return checkRateLimit(`auth:${scope}:distributed`, digest, MAX_ATTEMPTS, WINDOW_SECONDS * 1000);
  try {
    const [count, ttl] = await redis.eval<[number], [number, number]>(reserveScript, [key], [WINDOW_SECONDS]);
    return { allowed: count <= MAX_ATTEMPTS, remaining: Math.max(0, MAX_ATTEMPTS - count), retryAfterSec: Math.max(1, ttl) };
  } catch {
    return checkRateLimit(`auth:${scope}:distributed`, digest, MAX_ATTEMPTS, WINDOW_SECONDS * 1000);
  }
}
