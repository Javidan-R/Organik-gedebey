import { z } from 'zod';

export const variantMoney = z.union([z.string().trim().regex(/^\d+(?:[.,]\d{1,2})?$/, 'Qiyməti ən çox 2 onluq rəqəmlə daxil edin'), z.number().finite().min(0).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 1e-7, 'Qiyməti ən çox 2 onluq rəqəmlə daxil edin')])
  .transform(value => Number(String(value).replace(',', '.')))
  .pipe(z.number().min(0).max(100000)).transform(value => value.toFixed(2));
const contents = z.array(z.union([z.string(), z.object({ content: z.string(), displayOrder: z.number().int().min(0).optional() })])).max(100)
  .transform(rows => rows.map((value, index) => typeof value === 'string' ? { content: value.trim(), displayOrder: index } : { content: value.content.trim(), displayOrder: value.displayOrder ?? index }))
  .refine(rows => rows.every(value => value.content.length > 0 && value.content.length <= 1000), 'Tərkib sətri boş ola bilməz');
const extras = z.array(z.union([z.string(), z.object({ extra: z.string(), displayOrder: z.number().int().min(0).optional() })])).max(100)
  .transform(rows => rows.map((value, index) => typeof value === 'string' ? { extra: value.trim(), displayOrder: index } : { extra: value.extra.trim(), displayOrder: value.displayOrder ?? index }))
  .refine(rows => rows.every(value => value.extra.length > 0 && value.extra.length <= 1000), 'Əlavə sətri boş ola bilməz');

export const basketVariantWriteSchema = z.object({
  id: z.string().uuid().optional(), variant: z.enum(['econom', 'standard', 'premium']),
  price: variantMoney.refine(value => Number(value) > 0, 'Paketin satış qiyməti 0-dan böyük olmalıdır'),
  originalPrice: z.preprocess(value => value === '' || value === undefined ? null : value, variantMoney.nullable()),
  stock: z.number().int().min(0).max(1000000).optional(),
  updatedAt: z.string().datetime().optional(), gift: z.string().max(1000).nullable().optional(),
  contents: contents.optional(), extras: extras.optional(),
}).refine(value => value.originalPrice === null || Number(value.originalPrice) > Number(value.price), {
  path: ['originalPrice'], message: 'Əvvəlki qiymət satış qiymətindən böyük olmalıdır',
});
export const basketVariantsWriteSchema = z.array(basketVariantWriteSchema).min(1, 'Ən azı bir paket saxlayın').max(3).superRefine((variants, context) => {
  if (new Set(variants.map(v => v.variant)).size !== variants.length) context.addIssue({ code: 'custom', message: 'Hər paket növü yalnız bir dəfə seçilə bilər' });
  const ids = variants.flatMap(v => v.id ? [v.id] : []);
  if (new Set(ids).size !== ids.length) context.addIssue({ code: 'custom', message: 'Variant ID-si təkrarlana bilməz' });
});
export const basketCompositionWriteSchema = z.array(z.object({
  productId: z.string().uuid(), productVariantId: z.string().uuid().nullable().optional(),
  basketVariantId: z.string().uuid().nullable().optional(),
  quantity: z.union([z.string(), z.number()]).transform(value => Number(value)).pipe(z.number().finite().positive().max(10000)).transform(String),
  unit: z.string().trim().min(1).max(50).default('ədəd'), displayOrder: z.number().int().min(0).optional(),
  highlight: z.boolean().optional(),
})).max(100);
