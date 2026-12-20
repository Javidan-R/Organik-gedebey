import { z } from 'zod';

export const addressSchema = z.object({
  type: z.enum(['HOME', 'WORK', 'OTHER']),
  label: z.string().trim().max(100).default(''),
  fullName: z.string().trim().min(2, 'Ad və soyad tələb olunur').max(200),
  phone: z.string().transform(value => value.replace(/[\s()\-]/g, '')).pipe(z.string().regex(/^\+?\d{10,15}$/, 'Etibarlı telefon daxil edin')),
  city: z.string().trim().min(2, 'Şəhər tələb olunur').max(100),
  district: z.string().trim().max(100).default(''),
  street: z.string().trim().min(5, 'Küçə və ünvanı daxil edin').max(255),
  building: z.string().trim().max(50).default(''),
  apartment: z.string().trim().max(50).default(''),
  notes: z.string().trim().max(1000).default(''),
  isDefault: z.boolean().default(false),
}).strict();
export const addressPatchSchema = addressSchema.partial().refine(value => Object.keys(value).length > 0, 'Dəyişiklik göndərin');
export type AddressDraft = z.infer<typeof addressSchema>;
