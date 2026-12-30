import { calendarDay } from './pickup';
import { ORDER_LABELS, ORDER_TRANSITIONS } from './rules';

export type OrderMoney = {
  subtotal: string;
  total: string;
  deliveryFee: string | null;
  discountAmount: string | null;
  bonusAmount?: string | null;
};

export type OrderFulfillment = {
  deliveryAddressText: string;
  deliveryDate?: string | null;
  deliveryTimeSlot?: string | null;
  pickupDate: string | null;
  pickupTimeSlot: string | null;
  pickupStatus?: string | null;
  pickupSlotId?: string | null;
  orderNumber?: string;
};

export type OrderStageDates = {
  createdAt: string;
  confirmedAt?: string | null;
  preparingAt?: string | null;
  readyAt?: string | null;
  outForDeliveryAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
};

export type OrderOverview = OrderMoney & OrderFulfillment & OrderStageDates & {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod?: string;
};

const pickupLabels: Record<string, string> = {
  PENDING: 'Hazırlanma gözlənilir',
  PREPARING: 'Hazırlanır',
  READY: 'Mağazada təhvilə hazırdır',
  COLLECTED: 'Mağazadan götürülüb',
  CANCELLED: 'Ləğv edildi',
  EXPIRED: 'Təhvil müddəti bitib',
};

export const paymentMethodLabels: Record<string, string> = {
  CASH_ON_DELIVERY: 'Nağd ödəniş',
  CARD: 'Kartla ödəniş',
  BANK_TRANSFER: 'Bank köçürməsi',
};

export const paymentLabels: Record<string, string> = {
  UNPAID: 'Ödəniş gözlənilir',
  PAID: 'Ödənilib',
  PARTIALLY_PAID: 'Qismən ödənilib',
  PARTIALLY_REFUNDED: 'Qismən geri qaytarılıb',
  REFUNDED: 'Geri qaytarılıb',
};

export function orderDate(value: string, includeTime = false) {
  return new Date(value).toLocaleString('az-AZ', { timeZone: 'Asia/Baku', dateStyle: 'medium', ...(includeTime ? { timeStyle: 'short' } : {}) });
}

export const PICKUP_ADDRESS_MARKERS = ['Özü götürmə', 'Özü götürmə (Mağaza)'] as const;

export function isPickupOrder(order: { pickupDate?: string | Date | null; pickupSlotId?: string | null; deliveryAddressText?: string }) {
  return Boolean(order.pickupDate || order.pickupSlotId || PICKUP_ADDRESS_MARKERS.some(marker => marker === order.deliveryAddressText?.trim()));
}

export function fulfillmentSummary(order: OrderFulfillment) {
  if (order.orderNumber?.startsWith('POS-')) return { label: 'Mağaza satışı', detail: '', status: null };
  if (!isPickupOrder(order)) return { label: 'Çatdırılma', detail: [order.deliveryAddressText.trim(), order.deliveryDate && orderDate(order.deliveryDate), order.deliveryTimeSlot?.replace('-', '–')].filter(Boolean).join(' · '), status: null };
  return {
    label: 'Mağazadan təhvil',
    detail: [order.pickupDate && orderDate(order.pickupDate), order.pickupTimeSlot?.replace('-', '–')].filter(Boolean).join(' · '),
    status: order.pickupStatus ? pickupLabels[order.pickupStatus] ?? order.pickupStatus : null,
  };
}

export function orderStatusLabel(status: string, pickup: boolean) {
  if (pickup && status === 'DELIVERED') return 'Mağazadan götürülüb';
  return ORDER_LABELS[status] ?? status;
}

/** Pickup orders can be handed over directly once ready. */
export function allowedOrderTransitions(status: string, hasPickupReservation: boolean) {
  return hasPickupReservation && status === 'READY_FOR_DELIVERY'
    ? ['DELIVERED', 'CANCELLED'] : ORDER_TRANSITIONS[status] ?? [];
}

export function orderWorkflow(pickup: boolean, dates?: OrderStageDates) {
  return [
    { status: 'PENDING', label: 'Qeydə alındı', date: dates?.createdAt },
    { status: 'CONFIRMED', label: 'Mağaza təsdiqlədi', date: dates?.confirmedAt },
    { status: 'PREPARING', label: 'Hazırlanır', date: dates?.preparingAt },
    { status: 'READY_FOR_DELIVERY', label: pickup ? 'Mağazada hazırdır' : 'Yola çıxmağa hazırdır', date: dates?.readyAt },
    ...(pickup ? [] : [{ status: 'OUT_FOR_DELIVERY', label: 'Yoldadır', date: dates?.outForDeliveryAt }]),
    { status: 'DELIVERED', label: pickup ? 'Təhvil alındı' : 'Çatdırıldı', date: dates?.deliveredAt },
  ];
}

export function orderActionLabel(status: string, pickup: boolean) {
  const labels: Record<string, string> = {
    CONFIRMED: 'Sifarişi təsdiqlə', PREPARING: 'Hazırlamağa başla',
    READY_FOR_DELIVERY: 'Hazır kimi qeyd et', OUT_FOR_DELIVERY: 'Çatdırılmaya ver',
    DELIVERED: pickup ? 'Mağazada təhvil verildi' : 'Ünvana təhvil verildi',
    CANCELLED: 'Sifarişi ləğv et', REFUNDED: 'Geri ödənişi qeyd et',
  };
  return labels[status] ?? orderStatusLabel(status, pickup);
}

export function orderNeedsPayment(order: Pick<OrderOverview, 'total' | 'paymentStatus'>) {
  return Number(order.total) > 0 && order.paymentStatus === 'UNPAID';
}

export function orderHasPayment(order: Pick<OrderOverview, 'paymentStatus'>) {
  return order.paymentStatus === 'PAID' || order.paymentStatus === 'PARTIALLY_REFUNDED';
}

export function pickupWindowEnded(order: { pickupDate?: string | Date | null; pickupTimeSlot?: string | null }, now = new Date()) {
  if (!order.pickupDate) return false;
  const date = new Date(order.pickupDate);
  const end = order.pickupTimeSlot?.match(/^\d{2}:\d{2}-(\d{2}:\d{2})$/)?.[1];
  if (!end || !Number.isFinite(date.getTime())) return false;
  return new Date(`${calendarDay(date)}T${end}:00+04:00`).getTime() <= now.getTime();
}

/** Actions available to an operator given the order's current fulfillment and payment. */
export function availableOrderActions(order: OrderOverview) {
  return allowedOrderTransitions(order.status, isPickupOrder(order))
    .filter(status => status !== 'REFUNDED' || orderHasPayment(order));
}
