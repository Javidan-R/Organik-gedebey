import { z } from 'zod';

export const basketMediaUrlSchema = z.string().trim().min(1).max(2048).refine(value => {
  if (/[\\\u0000-\u001f]/.test(value)) return false;
  if (value.startsWith('/')) return /^\/(?!\/)/.test(value);
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'Lokal şəkil yolu və ya düzgün HTTP(S) ünvanı daxil edin');

export const basketMediaWriteSchema = z.array(z.object({
  type: z.enum(['image', 'video']),
  url: basketMediaUrlSchema,
  altText: z.string().optional(),
  displayOrder: z.number().optional(),
}));
