import { z } from 'zod';
export const campaignSchema = z.object({
  id: z.string().uuid().optional(), productId: z.string().uuid(), variantId: z.string().uuid(),
  arrivalAt: z.string().datetime(), cutoffAt: z.string().datetime(), capacity: z.number().int().min(1).max(100000),
  maxPerCustomer: z.number().int().min(1).max(100), feePercent: z.number().positive().max(100).multipleOf(0.01),
  paymentInstructions: z.string().trim().min(10).max(2000), enabled: z.boolean(), updatedAt: z.string().datetime().optional(),
}).refine(v => new Date(v.cutoffAt) < new Date(v.arrivalAt), { message: 'Qəbulun son vaxtı gəliş tarixindən əvvəl olmalıdır' });
export const reservationSchema = z.object({ id: z.string().uuid(), campaignId: z.string().uuid(), quantity: z.number().int().min(1).max(100),
  quotedUnitPrice: z.string(), quotedFeeTotal: z.string(), campaignVersion: z.string().datetime(), acceptedTerms: z.literal(true) });
export const requestSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().optional(),
  quantity: z.number().int().min(1).max(100),
  note: z.string().trim().max(500).optional(),
});
export const customerActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('wish'), productId: z.string().uuid(), saved: z.boolean() }),
  z.object({ action: z.literal('reserve'), reservation: reservationSchema }),
  z.object({ action: z.literal('request'), request: requestSchema }),
  z.object({ action: z.literal('cancel'), id: z.string().uuid() }),
]);
export const adminActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('campaign'), campaign: campaignSchema }),
  z.object({ action: z.literal('close'), id: z.string().uuid() }),
  z.object({ action: z.literal('paid'), id: z.string().uuid(), accountId: z.string().uuid(), paymentReference: z.string().trim().min(6).max(120) }),
  z.object({ action: z.literal('ready'), id: z.string().uuid() }),
  z.object({ action: z.literal('fulfill'), id: z.string().uuid(), orderId: z.string().uuid() }),
  z.object({ action: z.literal('cancel'), id: z.string().uuid() }),
  z.object({ action: z.literal('refund'), id: z.string().uuid(), refundReference: z.string().trim().min(6).max(120) }),
  z.object({ action: z.literal('request-status'), id: z.string().uuid(), status: z.enum(['IN_PROGRESS', 'CONVERTED', 'DECLINED']), adminNote: z.string().trim().max(1000).optional() }),
]);
