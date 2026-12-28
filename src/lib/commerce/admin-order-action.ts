import { availableOrderActions, orderHasPayment, orderNeedsPayment, type OrderOverview } from './order-view';

export type OrderStatusRequest = {
  status: string;
  cancellationReason?: string;
  paymentReceived?: boolean;
  refundCompleted?: boolean;
  stockReturned?: boolean;
  pickupStatus?: 'EXPIRED';
};

export function confirmOrderAction(order: OrderOverview, status: string): OrderStatusRequest | null {
  const request: OrderStatusRequest = { status };
  if (status === 'CANCELLED' || status === 'REFUNDED') {
    const reason = window.prompt('Səbəbi daxil edin')?.trim();
    if (!reason) return null;
    request.cancellationReason = reason;
    if (status === 'CANCELLED' && order.status === 'OUT_FOR_DELIVERY') {
      if (!window.confirm('Kuryerdə olan məhsullar mağazaya qaytarılıb?')) return null;
      request.stockReturned = true;
    }
    if (status === 'REFUNDED' || orderHasPayment(order)) {
      if (!window.confirm('Məbləğ müştəriyə qaytarılıb? Təsdiqləsəniz, geri ödəniş uçota yazılacaq.')) return null;
      request.refundCompleted = true;
    }
  }
  if (status === 'DELIVERED') {
    const needsPayment = orderNeedsPayment(order);
    const confirmed = window.confirm(needsPayment
      ? `Sifariş təhvil verilib və ${Number(order.total).toFixed(2)} ₼ ödəniş alınıb?`
      : 'Sifarişin təhvil verildiyini təsdiqləyirsiniz?');
    if (!confirmed) return null;
    if (needsPayment) request.paymentReceived = true;
  }
  return request;
}


export function expiredPickupAction(order: Pick<OrderOverview, 'paymentStatus'>): OrderStatusRequest {
  return {
    status: 'CANCELLED',
    pickupStatus: 'EXPIRED',
    cancellationReason: 'Müştəri ayrılmış təhvil vaxtında sifarişi götürməyib.',
    refundCompleted: orderHasPayment(order),
  };
}

export function orderActionRequirements(orders: readonly OrderOverview[], status: string) {
  const cancelling = status === 'CANCELLED';
  const refunding = status === 'REFUNDED';
  return {
    reason: cancelling || refunding,
    paymentReceived: status === 'DELIVERED' && orders.some(orderNeedsPayment),
    refundCompleted: refunding || (cancelling && orders.some(orderHasPayment)),
    stockReturned: cancelling && orders.some(order => order.status === 'OUT_FOR_DELIVERY'),
  };
}

export function bulkOrderEligible(order: OrderOverview, status: string) {
  if (!availableOrderActions(order).includes(status)) return false;
  if (status === 'CANCELLED') return !orderHasPayment(order) && order.status !== 'OUT_FOR_DELIVERY';
  return ['CONFIRMED', 'PREPARING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY'].includes(status);
}
