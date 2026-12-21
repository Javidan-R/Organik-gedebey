import { z } from 'zod';
const optionalText = z.string().nullish().transform(value => value ?? undefined);
const amount = z.coerce.number().finite();
const currencyCode = z.string().regex(/^[A-Z]{3}$/);
export const financeAccountFields = z.object({
  name: z.string().trim().min(2).max(255),
  type: z.enum(['cash', 'pos', 'bank', 'wallet']),
  currency: currencyCode,
});
export const financeAccountPatch = financeAccountFields.partial();
export const supplierContract = z.object({
  id: z.string(), name: z.string(), phone: optionalText, email: optionalText,
  address: optionalText, note: optionalText, paymentTermDays: z.number().nullish().transform(value => value ?? undefined), isActive: z.boolean().nullish().transform(value => value ?? undefined),
});
export const accountContract = z.object({
  id: z.string(), name: z.string(), type: z.enum(['cash', 'bank', 'pos', 'wallet']),
  balance: amount.default(0), currency: currencyCode.nullish().transform(value => value ?? undefined),
});
export const expenseContract = z.object({
  id: z.string(), date: z.string(), category: z.string(), amount, description: optionalText, accountId: optionalText,
});
export const purchaseContract = z.object({
  id: z.string(), date: z.string(), supplierId: z.string(), productId: z.string().nullable().transform(value => value ?? ""), variantId: optionalText,
  qty: amount, unitCost: amount, paid: amount.nullish().transform(value => value ?? undefined), accountId: optionalText, note: optionalText,
});
export const paymentContract = z.object({
  id: z.string(), date: z.string(), supplierId: z.string(), accountId: z.string(), amount, note: optionalText,
});
export function financeCollection<T>(value: unknown, key: string, schema: z.ZodType<T>): T[] {
  const rows = Array.isArray(value) ? value : z.record(z.string(), z.unknown()).parse(value)[key];
  return z.array(schema).parse(rows);
}
export function financeEntity<T>(value: unknown, key: string, schema: z.ZodType<T>): T {
  const object = z.record(z.string(), z.unknown()).parse(value);
  return schema.parse(object[key] ?? object);
}
