import { orders } from '@/lib/db/schema';

export const orderOverviewColumns = {
  id: orders.id,
  orderNumber: orders.orderNumber,
  status: orders.status,
  paymentStatus: orders.paymentStatus,
  createdAt: orders.createdAt,
  confirmedAt: orders.confirmedAt,
  preparingAt: orders.preparingAt,
  readyAt: orders.readyAt,
  outForDeliveryAt: orders.outForDeliveryAt,
  deliveredAt: orders.deliveredAt,
  cancelledAt: orders.cancelledAt,
  subtotal: orders.subtotal,
  total: orders.total,
  deliveryFee: orders.deliveryFee,
  discountAmount: orders.discountAmount,
  deliveryAddressText: orders.deliveryAddressText,
  pickupDate: orders.pickupDate,
  pickupTimeSlot: orders.pickupTimeSlot,
  pickupStatus: orders.pickupStatus,
  pickupSlotId: orders.pickupSlotId,
};
