import { z } from 'zod';

const categoryImage = z.string().refine(value => {
  if (/[\\\u0000-\u001f]/.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'Şəkil URL-i etibarlı olmalıdır');

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, 'Kateqoriya adı ən az 2 simvol olmalıdır').max(255),
  slug: z.string().min(2).max(255).optional(),
  description: z.string().nullable().optional(),
  imageUrl: categoryImage.nullable().optional(),
  imageId: z.string().nullable().optional(),
  imageAlt: z.string().max(255).nullable().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Rəng HEX formatında olmalıdır').nullable().optional(),
  icon: z.string().nullable().optional(),
  parentId: z.string().uuid('Parent ID UUID formatında olmalıdır').nullable().optional(),
  displayOrder: z.number().int().min(0).default(0),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  metaTitle: z.string().max(255).nullable().optional(),
  metaDescription: z.string().max(500).nullable().optional(),
  metaKeywords: z.string().max(255).nullable().optional(),
});

export const updateCategorySchema = createCategorySchema.partial().extend({
  archived: z.boolean().optional(),
});
