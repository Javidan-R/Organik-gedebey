import { and, eq, inArray, isNull, lt, notInArray, notLike } from 'drizzle-orm';
import { orders } from '@/lib/db/schema';
import { OPEN_STAGES, STALE_MINUTES } from '@/lib/operations/contracts';
import { PICKUP_ADDRESS_MARKERS } from '@/lib/commerce/order-view';

export function orderAttentionConditions(now = new Date()) {
  const open = inArray(orders.status, [...OPEN_STAGES]);
  const stale = and(open, lt(orders.updatedAt, new Date(now.getTime() - STALE_MINUTES * 60_000)))!;
  const unassigned = and(inArray(orders.status, ['READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY']),
    isNull(orders.pickupDate), isNull(orders.pickupSlotId), isNull(orders.courierId),
    notInArray(orders.deliveryAddressText, [...PICKUP_ADDRESS_MARKERS]), notLike(orders.orderNumber, 'POS-%'))!;
  const unpaid = and(eq(orders.status, 'DELIVERED'), eq(orders.paymentStatus, 'UNPAID'))!;
  return { open, stale, unassigned, unpaid };
}
