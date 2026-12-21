import { z } from 'zod';

export const CUSTOMER_SETTINGS_PREFIX = 'customer.preferences.';
export const notificationPreferencesSchema = z.object({
  orderUpdates: z.boolean(), promotions: z.boolean(), newProducts: z.boolean(), newsletter: z.boolean(),
}).strict();
export const DEFAULT_NOTIFICATIONS = { orderUpdates: true, promotions: false, newProducts: false, newsletter: false };
export const profileUpdateSchema = z.object({
  firstName: z.string().trim().min(2, 'Ad ən az 2 simvol olmalıdır').max(50, 'Ad 50 simvoldan uzun ola bilməz'),
  lastName: z.string().trim().min(2, 'Soyad ən az 2 simvol olmalıdır').max(50, 'Soyad 50 simvoldan uzun ola bilməz'),
  phone: z.string().transform(value => value.replace(/[\s()\-]/g, '')).pipe(z.string().max(20, 'Telefon nömrəsi 20 simvoldan uzun ola bilməz').refine(value => !value || /^\+?[0-9]{10,15}$/.test(value), 'Etibarlı telefon nömrəsi daxil edin')),
  notifications: notificationPreferencesSchema.optional(),
}).strict();
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;
export type AccountPreferences = { firstName: string; lastName: string; phone: string | null; notifications: NotificationPreferences };
