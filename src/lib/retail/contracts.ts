import { z } from 'zod';
import { isBusinessDate } from '../commerce/reporting';

export const kindLabels = { receipt: 'Mal qəbulu', sale: 'Satış', damage: 'Xarab', expense: 'Xərc', stock: 'Stok sayımı' };
export const expenseCategories = { rent: 'Kirayə', utilities: 'Kommunal', electricity: 'İşıq', water: 'Su', gas: 'Qaz', packaging: 'Qablaşdırma', transport: 'Nəqliyyat', payroll: 'Əmək haqqı', marketing: 'Marketinq', other: 'Digər' };
export const damageReasons = { storage: 'Saxlanma', expiration: 'Son istifadə tarixi', transport: 'Daşınma', other: 'Digər' };
function keys<T extends Record<string, string>>(labels: T) {
  return Object.keys(labels) as (keyof T & string)[];
}

export const kindField = z.enum(['receipt', 'sale', 'damage', 'expense', 'stock']);
export const units = ['kq', 'l', 'ədəd'] as const;
export const dateField = z.string().refine(isBusinessDate);
const money = z.string().regex(/^\d{1,8}(?:[.,]\d{1,2})?$/);
const quantity = z.string().regex(/^\d{1,7}(?:[.,]\d{1,3})?$/);
const photo = z.string().max(1_400_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/);
const entryFields = {
  day: dateField,
  note: z.string().trim().max(500).default(''),
};
const productFields = { ...entryFields, productId: z.uuid(), quantity };
// Ümumi alış: məhsul göstərilmədən cəmi məbləğ ("filankəsdən 100 manatlıq mal aldım").
const receiptSchema = z.object({
  kind: z.literal('receipt'), ...entryFields, price: money,
  supplier: z.string().trim().max(120).default(''),
  productId: z.uuid().optional(), quantity: quantity.optional(),
  general: z.literal(true).optional(),
}).superRefine((entry, ctx) => {
  if (entry.general) {
    if (entry.productId || entry.quantity) ctx.addIssue({ code: 'custom', message: 'Ümumi alışda məhsul və miqdar göstərilmir.' });
  } else if (!entry.productId || !entry.quantity) {
    ctx.addIssue({ code: 'custom', message: 'Məhsul və miqdar tələb olunur.' });
  }
});
export const entrySchema = z.discriminatedUnion('kind', [
  receiptSchema,
  z.object({ kind: z.literal('stock'), ...productFields, price: money }),
  z.object({ kind: z.literal('sale'), ...productFields, price: money, discount: money }),
  z.object({ kind: z.literal('damage'), ...productFields, category: z.enum(keys(damageReasons)), photo: photo.nullable().optional() }),
  z.object({ kind: z.literal('expense'), ...entryFields, price: money, category: z.enum(keys(expenseCategories)) }),
]);
const requestId = z.uuid();
const reason = z.string().trim().min(3).max(500);
export const commandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('add'), requestId, entry: entrySchema }),
  z.object({ action: z.literal('edit'), requestId, reason, id: z.uuid(), version: z.int().positive(), entry: entrySchema }),
  z.object({ action: z.literal('delete'), requestId, reason, id: z.uuid(), version: z.int().positive() }),
  z.object({ action: z.literal('product'), requestId, name: z.string().trim().min(1).max(120), unit: z.enum(units), category: z.string().trim().min(1).max(120).default('Digər'), minimum: quantity }),
  z.object({ action: z.literal('settings'), requestId, reason, budgetPercent: z.int().min(0).max(100), marginTarget: z.int().min(0).max(100), idleDays: z.int().min(1).max(365) }),
  z.object({ action: z.literal('close'), requestId, reason, day: dateField }),
]);
export type Command = z.infer<typeof commandSchema>;
export type EntryInput = z.infer<typeof entrySchema>;
export type Kind = EntryInput['kind'];

export function fixed(value: string, decimals: number) {
  const [whole, fraction = ''] = value.replace(',', '.').split('.');
  return BigInt(whole + fraction.padEnd(decimals, '0'));
}
