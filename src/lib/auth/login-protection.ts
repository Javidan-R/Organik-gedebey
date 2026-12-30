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
function client() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token && /^https:\/\//.test(url) ? new Redis({ url, token }) : null;
}
export async function reserveLoginAttempt(scope: 'admin' | 'customer', identity: string): Promise<RateLimitResult> {
  const digest = createHash('sha256').update(identity).digest('hex');
  const key = `lockout:${scope}:${digest}`;
  const redis = client();
  if (!redis) return checkRateLimit(`auth:${scope}:distributed`, digest, MAX_ATTEMPTS, WINDOW_SECONDS * 1000);
  const [count, ttl] = await redis.eval<[number], [number, number]>(reserveScript, [key], [WINDOW_SECONDS]);
  return { allowed: count <= MAX_ATTEMPTS, remaining: Math.max(0, MAX_ATTEMPTS - count), retryAfterSec: Math.max(1, ttl) };
}
