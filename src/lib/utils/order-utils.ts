// src/lib/utils/order-utils.ts

import {
  OrderFull,
  OrderStatusDisplay,
  PaymentMethodDisplay,
  OrderItem,
} from '@/types/orders';
import type { PickupStatus } from '@/types/pickup';

// ════════════════════════════════════════════════════════════════════════════
// STATUS MAPPING (Order)
// ════════════════════════════════════════════════════════════════════════════

/**
 * Converts a database order status to frontend display status
 */
export function toDisplayStatus(status: string): OrderStatusDisplay {
  const map: Record<string, OrderStatusDisplay> = {
    PENDING: 'pending',
    CONFIRMED: 'confirmed',
    PREPARING: 'preparing',
    READY_FOR_DELIVERY: 'ready_for_delivery',
    OUT_FOR_DELIVERY: 'out_for_delivery',
    DELIVERED: 'delivered',
    CANCELLED: 'cancelled',
    REFUNDED: 'refunded',
  };
  return map[status] || 'pending';
}

/**
 * Converts a frontend display status to database order status
 */
export function fromDisplayStatus(display: OrderStatusDisplay | string): string {
  const map: Record<string, string> = {
    pending: 'PENDING',
    confirmed: 'CONFIRMED',
    preparing: 'PREPARING',
    ready_for_delivery: 'READY_FOR_DELIVERY',
    out_for_delivery: 'OUT_FOR_DELIVERY',
    delivered: 'DELIVERED',
    cancelled: 'CANCELLED',
    refunded: 'REFUNDED',
  };
  return map[display.toLowerCase()] || display;
}

/**
 * Converts a database payment method to frontend display payment method
 */
export function toDisplayPaymentMethod(method: string | null): PaymentMethodDisplay {
  if (!method) return 'cash';
  const map: Record<string, PaymentMethodDisplay> = {
    CASH_ON_DELIVERY: 'cash',
    CARD: 'card',
    BANK_TRANSFER: 'cash',
  };
  return map[method] || 'cash';
}

/**
 * Converts a frontend display payment method to database payment method
 */
export function fromDisplayPaymentMethod(display: PaymentMethodDisplay): string {
  const map: Record<PaymentMethodDisplay, string> = {
    cash: 'CASH_ON_DELIVERY',
    card: 'CARD',
    mixed: 'CASH_ON_DELIVERY',
  };
  return map[display] || 'CASH_ON_DELIVERY';
}

// ════════════════════════════════════════════════════════════════════════════
// STATUS TRANSITIONS (Order)
// ════════════════════════════════════════════════════════════════════════════

/**
 * Checks if a status transition is allowed
 */
export function isStatusTransitionAllowed(
  currentStatus: OrderStatusDisplay,
  newStatus: OrderStatusDisplay
): boolean {
  const transitions: Record<OrderStatusDisplay, OrderStatusDisplay[]> = {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['preparing', 'cancelled'],
    preparing: ['ready_for_delivery', 'cancelled'],
    ready_for_delivery: ['out_for_delivery', 'cancelled'],
    out_for_delivery: ['delivered', 'cancelled'],
    delivering: ['delivered', 'cancelled'],
    delivered: ['refunded'],
    cancelled: [],
    refunded: [],
  };

  const allowed = transitions[currentStatus] || [];
  return allowed.includes(newStatus);
}

/**
 * Returns the timestamp field name for a given status
 */
export function getStatusTimestampField(status: OrderStatusDisplay): string {
  const map: Record<OrderStatusDisplay, string> = {
    pending: 'createdAt',
    confirmed: 'confirmedAt',
    preparing: 'preparingAt',
    ready_for_delivery: 'readyAt',
    out_for_delivery: 'outForDeliveryAt',
    delivering: 'outForDeliveryAt',
    delivered: 'deliveredAt',
    cancelled: 'cancelledAt',
    refunded: 'cancelledAt',
  };
  return map[status] || 'updatedAt';
}

/**
 * Returns human-readable label for a status
 */
export function getStatusLabel(status: OrderStatusDisplay): string {
  const labels: Record<OrderStatusDisplay, string> = {
    pending: 'Gözləyir',
    confirmed: 'Təsdiqləndi',
    preparing: 'Hazırlanır',
    ready_for_delivery: 'Çatdırılmağa hazır',
    out_for_delivery: 'Çatdırılır',
    delivering: 'Çatdırılır',
    delivered: 'Çatdırıldı',
    cancelled: 'Ləğv edildi',
    refunded: 'Geri qaytarıldı',
  };
  return labels[status] || status;
}

/**
 * Returns color classes for a status badge
 */
export function getStatusColor(status: OrderStatusDisplay): {
  bg: string;
  text: string;
  border: string;
} {
  const colors: Record<OrderStatusDisplay, { bg: string; text: string; border: string }> = {
    pending: { bg: '#fef3c7', text: '#d97706', border: '#f59e0b' },
    confirmed: { bg: '#dbeafe', text: '#2563eb', border: '#3b82f6' },
    preparing: { bg: '#ede9fe', text: '#7c3aed', border: '#8b5cf6' },
    ready_for_delivery: { bg: '#e0e7ff', text: '#4338ca', border: '#6366f1' },
    out_for_delivery: { bg: '#ffedd5', text: '#ea580c', border: '#f97316' },
    delivering: { bg: '#ffedd5', text: '#ea580c', border: '#f97316' },
    delivered: { bg: '#d1fae5', text: '#059669', border: '#10b981' },
    cancelled: { bg: '#fee2e2', text: '#dc2626', border: '#ef4444' },
    refunded: { bg: '#f1f5f9', text: '#64748b', border: '#94a3b8' },
  };
  return colors[status] || colors['pending'];
}

// ════════════════════════════════════════════════════════════════════════════
// PICKUP STATUS HELPERS
// ════════════════════════════════════════════════════════════════════════════

/**
 * Returns human-readable label for a pickup status
 */
export function getPickupStatusLabel(status: PickupStatus | null | undefined): string {
  if (!status) return '—';
  const map: Record<PickupStatus, string> = {
    PENDING: 'Gözləyir',
    PREPARING: 'Hazırlanır',
    READY: 'Hazırdır',
    COLLECTED: 'Götürüldü',
    EXPIRED: 'Vaxtı keçdi',
    CANCELLED: 'Ləğv edildi',
  };
  return map[status] || status;
}

/**
 * Returns color classes for a pickup status badge
 */
export function getPickupStatusColor(status: PickupStatus | null | undefined): string {
  if (!status) return 'bg-slate-100 text-slate-400';
  const map: Record<PickupStatus, string> = {
    PENDING: 'bg-slate-100 text-slate-700',
    PREPARING: 'bg-amber-100 text-amber-700',
    READY: 'bg-emerald-100 text-emerald-700',
    COLLECTED: 'bg-blue-100 text-blue-700',
    EXPIRED: 'bg-red-100 text-red-700',
    CANCELLED: 'bg-red-100 text-red-700',
  };
  return map[status] || 'bg-slate-100 text-slate-700';
}

/**
 * Checks if an order is a pickup order
 */
export function isPickupOrder(order: Partial<Pick<OrderFull, 'pickupDate' | 'pickupSlotId' | 'pickupTime' | 'pickupTimeSlot'>>): boolean {
  return !!(order.pickupDate || order.pickupSlotId);
}

/**
 * Formats pickup date and time for display
 */
export function formatPickupInfo(order: Partial<Pick<OrderFull, 'pickupDate' | 'pickupSlotId' | 'pickupTime' | 'pickupTimeSlot'>>): string {
  if (!order.pickupDate) return '—';
  const date = new Date(order.pickupDate);
  const dateStr = date.toLocaleDateString('az-AZ', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  let timeStr = '';
  if (order.pickupTime) {
    timeStr = order.pickupTime.slice(0, 5);
  } else if (order.pickupTimeSlot) {
    timeStr = order.pickupTimeSlot;
  }
  return timeStr ? `${dateStr}, ${timeStr}` : dateStr;
}

/**
 * Returns the estimated ready time formatted for display
 */
export function formatEstimatedReady(order: Partial<OrderFull>): string {
  if (!order.estimatedReadyAt) return '—';
  const date = new Date(order.estimatedReadyAt);
  return date.toLocaleTimeString('az-AZ', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ════════════════════════════════════════════════════════════════════════════
// ORDER TRANSFORMER (with proper number conversions and pickup fields)
// ════════════════════════════════════════════════════════════════════════════

function parseNumeric(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return parseFloat(value) || 0;
  return 0;
}

type OrderMoneyField = 'subtotal' | 'discountAmount' | 'deliveryFee' | 'total' | 'couponDiscount';
type ItemMoneyField = 'priceAtOrder' | 'costAtOrder' | 'subtotal';

type RawOrderItem = Omit<Partial<OrderItem>, 'id' | 'productId' | 'variantId' | ItemMoneyField>
  & Pick<OrderItem, 'id' | 'productId' | 'variantId'>
  & Partial<Record<ItemMoneyField, string | number | null>>
  & { product?: { name?: string } | null; variant?: { name?: string } | null };

type RawOrder = Omit<Partial<OrderFull>, 'id' | 'status' | 'paymentMethod' | 'items' | OrderMoneyField>
  & Pick<OrderFull, 'id'>
  & Partial<Record<OrderMoneyField, string | number | null>>
  & { status?: string; paymentMethod?: string | null; items?: RawOrderItem[] | null };

/**
 * Transforms a raw order object from the database into a frontend-ready OrderFull object
 * with all computed fields, safe number conversions, and pickup data.
 */
export function transformOrderForFrontend(order: RawOrder | null | undefined): OrderFull {
  if (!order) {
    return createEmptyOrder();
  }

  // ─── Items ────────────────────────────────────────────────────────
  const rawItems = order.items || [];
  const items: OrderItem[] = rawItems.map(item => ({
    id: item.id,
    productId: item.productId,
    variantId: item.variantId,
    productName: item.productName || item.product?.name || 'Məhsul',
    variantName: item.variantName || item.variant?.name || null,
    qty: item.qty || 1,
    unit: item.unit || null,
    priceAtOrder: parseNumeric(item.priceAtOrder).toFixed(2),
    costAtOrder: item.costAtOrder != null ? parseNumeric(item.costAtOrder).toFixed(2) : null,
    subtotal: parseNumeric(item.subtotal).toFixed(2),
    createdAt: item.createdAt || new Date().toISOString(),
  }));

  const itemCount = items.length;

  // ─── Payment breakdown ─────────────────────────────────────────
  // cashAmount/cardAmount are POS split buckets. BANK_TRANSFER and any
  // unknown method have no cash/card attribution — report 0/0 rather than
  // fabricating a 50/50 split that would corrupt finance reports.
  let cashAmount = 0;
  let cardAmount = 0;
  const total = parseNumeric(order.total || '0');

  const paymentMethod = order.paymentMethod;
  if (paymentMethod === 'CASH_ON_DELIVERY') {
    cashAmount = total;
  } else if (paymentMethod === 'CARD') {
    cardAmount = total;
  }

  // ─── Status ─────────────────────────────────────────────────────
  const displayStatus = toDisplayStatus(order.status || 'PENDING');

  // ─── Pickup fields ─────────────────────────────────────────────
  const pickupStatus = order.pickupStatus || null;
  const pickupDate = order.pickupDate || null;
  const pickupTime = order.pickupTime || null;
  const pickupTimeSlot = order.pickupTimeSlot || null;
  const pickupSlotId = order.pickupSlotId || null;
  const estimatedReadyAt = order.estimatedReadyAt || null;
  const pickupSlot = order.pickupSlot || null;

  // ─── Assemble result ──────────────────────────────────────────
  return {
    id: order.id,
    orderNumber: order.orderNumber || `ORD-${order.id?.slice(0, 8)}`,
    userId: order.userId || null,
    customerName: order.customerName || 'Qonaq İstifadəçi',
    customerEmail: order.customerEmail || null,
    customerPhone: order.customerPhone || '',
    deliveryAddressId: order.deliveryAddressId || null,
    deliveryAddressText: order.deliveryAddressText || order.address || '',
    subtotal: parseNumeric(order.subtotal || '0').toFixed(2),
    discountAmount: parseNumeric(order.discountAmount || '0').toFixed(2),
    deliveryFee: parseNumeric(order.deliveryFee || '0').toFixed(2),
    total: total.toFixed(2),
    couponCode: order.couponCode || null,
    couponDiscount: parseNumeric(order.couponDiscount || '0').toFixed(2),
    status: displayStatus,
    paymentStatus: order.paymentStatus || 'UNPAID',
    paymentMethod: toDisplayPaymentMethod(order.paymentMethod ?? null),
    deliveryDate: order.deliveryDate || null,
    deliveryTimeSlot: order.deliveryTimeSlot || null,
    courierId: order.courierId || null,
    trackingNumber: order.trackingNumber || null,
    estimatedDelivery: order.estimatedDelivery || null,
    actualDelivery: order.actualDelivery || null,
    customerNotes: order.customerNotes || null,
    adminNotes: order.adminNotes || null,
    cancellationReason: order.cancellationReason || null,
    rating: order.rating || null,
    confirmedAt: order.confirmedAt || null,
    preparingAt: order.preparingAt || null,
    readyAt: order.readyAt || null,
    outForDeliveryAt: order.outForDeliveryAt || null,
    deliveredAt: order.deliveredAt || null,
    cancelledAt: order.cancelledAt || null,
    createdAt: order.createdAt || new Date().toISOString(),
    updatedAt: order.updatedAt || new Date().toISOString(),

    // ─── Pickup fields ──────────────────────────────────────────
    pickupDate,
    pickupTime,
    pickupTimeSlot,
    pickupSlotId,
    estimatedReadyAt,
    pickupStatus,
    pickupSlot,

    // ─── Relations ──────────────────────────────────────────────
    items,
    user: order.user
      ? {
          id: order.user.id,
          firstName: order.user.firstName || '',
          lastName: order.user.lastName || '',
          email: order.user.email || '',
          phone: order.user.phone || null,
        }
      : null,
    delivery: order.delivery || null,

    // ─── Computed ──────────────────────────────────────────────
    itemCount,
    cashAmount,
    cardAmount,
    note: order.customerNotes || null,
    address: order.address || order.deliveryAddressText || '',
  };
}

/**
 * Creates an empty OrderFull object for fallback
 */
function createEmptyOrder(): OrderFull {
  return {
    id: '',
    orderNumber: '',
    userId: null,
    customerName: '',
    customerEmail: null,
    customerPhone: '',
    deliveryAddressId: null,
    deliveryAddressText: '',
    subtotal: '0.00',
    discountAmount: '0.00',
    deliveryFee: '0.00',
    total: '0.00',
    couponCode: null,
    couponDiscount: '0.00',
    status: 'pending',
    paymentStatus: 'UNPAID',
    paymentMethod: 'cash',
    deliveryDate: null,
    deliveryTimeSlot: null,
    courierId: null,
    trackingNumber: null,
    estimatedDelivery: null,
    actualDelivery: null,
    customerNotes: null,
    adminNotes: null,
    cancellationReason: null,
    rating: null,
    confirmedAt: null,
    preparingAt: null,
    readyAt: null,
    outForDeliveryAt: null,
    deliveredAt: null,
    cancelledAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    // ─── Pickup ───
    pickupDate: null,
    pickupTime: null,
    pickupTimeSlot: null,
    pickupSlotId: null,
    estimatedReadyAt: null,
    pickupStatus: null,
    pickupSlot: null,
    // ─── Relations ───
    items: [],
    user: null,
    delivery: null,
    // ─── Computed ───
    itemCount: 0,
    cashAmount: 0,
    cardAmount: 0,
    address: '',
    note: '',
  };
}

/**
 * Transforms an array of raw orders into frontend-ready OrderFull objects
 */
export function transformOrdersForFrontend(orders: readonly RawOrder[] | null | undefined): OrderFull[] {
  if (!orders || !Array.isArray(orders)) return [];
  return orders.map((order) => transformOrderForFrontend(order));
}

// ════════════════════════════════════════════════════════════════════════════
// ADDITIONAL HELPER (optional)
// ════════════════════════════════════════════════════════════════════════════

/**
 * Returns the display label for delivery method
 */
export function getDeliveryMethodLabel(order: Partial<Pick<OrderFull, 'pickupDate' | 'pickupSlotId' | 'pickupTime' | 'pickupTimeSlot'>>): string {
  if (isPickupOrder(order)) {
    return 'Mağazadan götürmə';
  }
  return 'Çatdırılma';
}

/**
 * Returns an icon name for delivery method (for use with Lucide icons)
 */
export function getDeliveryMethodIcon(order: Partial<Pick<OrderFull, 'pickupDate' | 'pickupSlotId' | 'pickupTime' | 'pickupTimeSlot'>>): 'Store' | 'Truck' {
  return isPickupOrder(order) ? 'Store' : 'Truck';
}