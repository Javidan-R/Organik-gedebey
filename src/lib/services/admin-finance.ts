import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { financeConflict } from './financeAccounts';
import { z } from 'zod';

export const financeRoles = ['ADMIN', 'MANAGER', 'SUPERADMIN'] as const;
export const supplierInput = z.object({
  name: z.string().trim().min(2).max(255),
  phone: z.string().trim().max(20).nullish(),
  email: z.union([z.literal(''), z.email()]).nullish(),
  address: z.string().trim().max(1000).nullish(),
  note: z.string().trim().max(1000).nullish(),
  paymentTermDays: z.number().int().min(0).max(365).default(7),
});
export const money = z.number().min(0).max(99_999_999.99)
  .refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 1e-5, 'Məbləğ ən çox iki onluq rəqəm qəbul edir.');
export const paymentInput = z.object({
  supplierId: z.uuid(), accountId: z.uuid(), date: z.iso.date(),
  amount: money.refine(value => value > 0), note: z.string().trim().max(1000).optional(),
});
export const purchaseInput = z.object({
  supplierId: z.uuid(), productId: z.uuid(), variantId: z.uuid(), date: z.iso.date(),
  qty: z.number().int().min(1).max(1_000_000), unitCost: money, paid: money.default(0),
  accountId: z.union([z.uuid(), z.literal('')]).nullish(), note: z.string().trim().max(1000).optional(),
}).superRefine((value, context) => {
  const cost = Math.round(value.unitCost * 100) * value.qty;
  if (cost > 9_999_999_999 || Math.round(value.paid * 100) > cost || (value.paid > 0 && !value.accountId)) {
    context.addIssue({ code: 'custom', path: ['paid'], message: 'Alış həddini, ödəniş məbləğini və hesabı yoxlayın.' });
  }
});

export function financeResponse(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export function financeError(error: unknown) {
  if (error instanceof AuthError) return financeResponse({ error: error.message }, error.status);
  if (error instanceof z.ZodError) return financeResponse({ error: error.issues[0]?.message, details: error.issues }, 400);
  if (financeConflict(error)) return financeResponse({ error: 'Əlaqəli maliyyə qeydi mövcud deyil və ya istifadə olunur.' }, 409);
  logger.error('Admin finance operation failed', { error });
  return financeResponse({ error: 'Maliyyə əməliyyatı tamamlanmadı.' }, 500);
}
