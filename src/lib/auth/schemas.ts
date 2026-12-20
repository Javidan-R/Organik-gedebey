import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().min(5, 'Etibarlı email daxil edin').max(254, 'Email 254 simvoldan uzun ola bilməz').email('Etibarlı email daxil edin');
export const passwordRequirements = [
  { label: 'Ən az 8 simvol', test: (value: string) => value.length >= 8 },
  { label: 'Böyük və kiçik hərf', test: (value: string) => /[A-Z]/.test(value) && /[a-z]/.test(value) },
  { label: 'Ən az bir rəqəm', test: (value: string) => /[0-9]/.test(value) },
];
// bcrypt considers only the first 72 UTF-8 bytes; reject silent truncation.
export const passwordSchema = z.string().min(8, 'Şifrə ən az 8 simvol olmalıdır').max(72, 'Şifrə 72 simvoldan uzun ola bilməz')
  .refine(value => new TextEncoder().encode(value).length <= 72, 'Şifrə 72 baytdan uzun ola bilməz')
  .regex(/[A-Z]/, 'Şifrədə böyük hərf olmalıdır')
  .regex(/[a-z]/, 'Şifrədə kiçik hərf olmalıdır')
  .regex(/[0-9]/, 'Şifrədə rəqəm olmalıdır');

export const ADMIN_SPECIAL_CHARACTER = /[!@#$%^&*(),.?":{}|<>]/;
export const adminPasswordRequirements = [
  ...passwordRequirements,
  { label: 'Xüsusi simvol (!, @, #...)', test: (value: string) => ADMIN_SPECIAL_CHARACTER.test(value) },
];
export const adminPasswordSchema = passwordSchema.regex(ADMIN_SPECIAL_CHARACTER, 'Şifrədə xüsusi simvol olmalıdır');

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Şifrəni daxil edin').max(128, 'Şifrə 128 simvoldan uzun ola bilməz') });
export const signupSchema = z.object({
  email: emailSchema, password: passwordSchema,
  firstName: z.string().trim().min(2, 'Ad ən az 2 simvol olmalıdır').max(50, 'Ad 50 simvoldan uzun ola bilməz'),
  lastName: z.string().trim().min(2, 'Soyad ən az 2 simvol olmalıdır').max(50, 'Soyad 50 simvoldan uzun ola bilməz'),
  phone: z.preprocess(value => typeof value === 'string' ? value.replace(/[\s()\-]/g, '') || undefined : value,
    z.string().regex(/^\+?[0-9]{10,15}$/, 'Etibarlı telefon nömrəsi daxil edin').optional()),
});

export function validationFields(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join('.');
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}
