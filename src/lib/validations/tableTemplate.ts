import { z } from 'zod';

export const templateProductSchema = z.object({
  productId: z.string().uuid(),
  productVariantId: z.string().uuid().nullable().optional(),
  quantity: z.coerce.number().int().min(1).max(100).transform(String),
  unit: z.string().max(30).default('ədəd'),
});
export const createTemplateSchema = z.object({
  name: z.string().trim().min(2).max(255),
  slug: z.string().min(2).max(255).regex(/^[a-z0-9-]+$/),
  description: z.string().max(2000).default(''),
  type: z.enum(['gence', 'gedebey', 'sheki', 'lenkaran', 'ramazan', 'custom']).default('custom'),
  basePrice: z.string().regex(/^\d+(\.\d{1,2})?$/).default('0'),
  suggestedPrice: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
  marginPercent: z.number().int().min(0).max(100).default(30),
  isPublic: z.boolean().default(true),
  categoryId: z.string().uuid().optional(),
  image: z.union([z.string().url(), z.string().regex(/^\/[^/]/), z.literal('')]).refine(value => {
    if (!value || value.startsWith('/')) return true;
    const url = new URL(value);
    return url.protocol === 'https:' && ['res.cloudinary.com', 'images.unsplash.com', 'qadin.net', 'encrypted-tbn0.gstatic.com'].includes(url.hostname);
  }, 'Şəkil üçün lokal yol və ya dəstəklənən HTTPS mənbəyi istifadə edin.').optional(),
  tags: z.array(z.string().max(50)).max(15).optional(),
  config: z.object({
    placement: z.literal('home-table').optional(),
    occasion: z.enum(['breakfast', 'family', 'gift']).optional(),
    products: z.array(templateProductSchema).max(30).default([]),
    defaultContents: z.array(z.string()).optional(),
    defaultExtras: z.array(z.string()).optional(),
  }).superRefine((value, ctx) => {
    if (value.placement === 'home-table' && !value.products.length) ctx.addIssue({ code: 'custom', path: ['products'], message: 'Ən azı bir məhsul seçin' });
    const keys = value.products.map(p => `${p.productId}:${p.productVariantId || ''}`);
    if (new Set(keys).size !== keys.length) ctx.addIssue({ code: 'custom', path: ['products'], message: 'Eyni variantı iki dəfə əlavə etməyin' });
  }),
  displayOrder: z.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});
export type TableTemplate = z.infer<typeof createTemplateSchema> & { id: string };
