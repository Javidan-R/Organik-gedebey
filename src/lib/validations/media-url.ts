import { z } from 'zod';

/**
 * Media URL validator — absolute http(s) URLs and site-relative `/path`
 * dəyərlərinə icazə verir; `//host` (protocol-relative) və
 * credential-lu URL-lər rədd edilir. `categoryImage` ilə eyni qaydalar.
 */
export const mediaUrl = z.string().trim().max(2000).refine(value => {
  if (/[\\\u0000-\u001f]/.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'Şəkil URL-i etibarlı olmalıdır');

/** Optional/nullable variantı — form input-ları üçün. */
export const optionalMediaUrl = mediaUrl.nullable().optional().or(z.literal(''));
