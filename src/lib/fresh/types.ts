export type FreshCampaign = {
  id: string; productId: string; variantId: string; productName: string; variantName: string; unit: string | null;
  unitPrice: string; feePercent: string; capacity: number; available: number; maxPerCustomer: number;
  arrivalAt: string; cutoffAt: string; updatedAt: string; paymentInstructions: string; enabled: boolean;
};
export type FreshReservation = {
  id: string; campaignId: string; userId: string; quantity: number; unitPrice: string; feePercent: string; feeTotal: string;
  status: string; expiresAt: string; createdAt: string; paymentReference: string | null; orderId: string | null;
};
export type ReservationView = { reservation: FreshReservation; productName: string; variantName: string; arrivalAt?: string; paymentInstructions?: string;
  customerName?: string; customerEmail?: string; customerPhone?: string | null };
export type FreshMe = { wishes: Array<{ productId: string; name: string; slug: string; archived: boolean }>; reservations: ReservationView[]; requests: FreshRequestView[] };
export const freshDate = (value: string) => new Intl.DateTimeFormat('az-AZ', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Baku' }).format(new Date(value));

/** Pulsuz istək sifarişi — müştərinin gələcək məhsul üçün real sifariş niyyəti. */
export type FreshRequest = {
  id: string; productId: string; variantId: string | null; quantity: number;
  note: string | null; status: string; adminNote: string | null;
  createdAt: string; updatedAt: string;
};
export type FreshRequestView = {
  request: FreshRequest;
  productName: string; variantName: string | null; slug: string;
  customerName?: string; customerEmail?: string; customerPhone?: string | null;
};
export const FRESH_REQUEST_LABELS: Record<string, string> = {
  NEW: 'Yeni sorğu', IN_PROGRESS: 'İşlənilir', CONVERTED: 'Partiyaya çevrildi', DECLINED: 'Rədd edildi',
};
