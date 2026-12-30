// src/lib/whatsapp-share.ts
// Admin → WhatsApp paylaşma mesajları.
// Hamısı client-safe: yalnız string formatter-lər, server asılılığı yoxdur.

import { whatsappLink, STORE_WHATSAPP_NUMBER } from '@/lib/whatsapp-link';

const az = (value: string | number) =>
  typeof value === 'number' ? value.toLocaleString('az-AZ') : value;

/** ₼ formatlı məbləğ (kəsr 2 rəqəm). */
export function azMoney(value: number | string): string {
  const n = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(n)) return '—';
  return `${n.toLocaleString('az-AZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₼`;
}

// ── Günlük hesabat paylaşımı ────────────────────────────────────────────────
export interface DailyShareInput {
  date: string;
  salesTotal: number;
  orderCount: number;
  grossProfit: number;
  systemProfit: number;
  cashFlow: number;
  netMargin: number | null;
  intakeCost: number;
  spoilageCost: number;
  expensesTotal: number;
  pending: number;
  open: number;
  delivered: number;
}

export function dailyReportWhatsappText(d: DailyShareInput): string {
  const margin = d.netMargin == null ? '—' : `%${d.netMargin.toFixed(1)}`;
  return [
    '📋 *Yaylaq — Günlük hesabat*',
    `📅 ${d.date}`,
    '',
    `💰 Dövriyyə: *${azMoney(d.salesTotal)}* (${az(d.orderCount)} sifariş)`,
    `📈 Xalis nəticə: *${azMoney(d.systemProfit)}*`,
    `💵 Pul axını: ${azMoney(d.cashFlow)}`,
    `📊 Xalis marja: ${margin}`,
    `🧺 Mal qəbulu: ${azMoney(d.intakeCost)}`,
    `🗑 Xarablaşma: ${azMoney(d.spoilageCost)}`,
    `🧾 Xərclər: ${azMoney(d.expensesTotal)}`,
    '',
    `⏳ Açıq iş: ${az(d.pending)} gözləyir · ${az(d.open)} davam · ${az(d.delivered)} təhvil`,
    '',
    '🌿 Organik Yaylaq',
  ].join('\n');
}

// ── Sifariş paylaşımı (müştəriyə / komandaya) ───────────────────────────────
export interface OrderShareInput {
  orderNumber: string;
  customerName: string;
  customerPhone?: string;
  statusLabel: string;
  paymentLabel: string;
  total: number | string;
  items: { productName: string; variantName?: string | null; qty: number; lineTotal?: number | string }[];
  deliveryAddress?: string;
  note?: string;
}

export function orderWhatsappText(o: OrderShareInput): string {
  const lines = o.items.slice(0, 10).map(i =>
    `• ${az(i.qty)} × ${i.productName}${i.variantName ? ` (${i.variantName})` : ''}` +
    (i.lineTotal != null ? ` — ${azMoney(i.lineTotal)}` : ''),
  );
  if (o.items.length > 10) lines.push(`… +${o.items.length - 10} məhsul`);
  return [
    '🧾 *Yaylaq sifarişi*',
    `🔢 ${o.orderNumber}`,
    `👤 ${o.customerName}${o.customerPhone ? ` · ${o.customerPhone}` : ''}`,
    `📦 Status: ${o.statusLabel} · 💳 ${o.paymentLabel}`,
    '',
    ...lines,
    '',
    `💰 *Cəmi: ${azMoney(o.total)}*`,
    ...(o.deliveryAddress ? [`📍 ${o.deliveryAddress}`] : []),
    ...(o.note ? [`📝 ${o.note}`] : []),
    '',
    '🌿 Organik Yaylaq · Gədəbəy yaylaqları',
  ].join('\n');
}

/** Sifarişi müştərinin öz nömrəsinə (və ya istənilən nömrəyə) paylaş. */
export function orderShareLink(o: OrderShareInput, phone?: string): string {
  const text = orderWhatsappText(o);
  return phone ? whatsappLink(phone, text) : whatsappLink(STORE_WHATSAPP_NUMBER, text);
}

// ── Mağaza uçotu xülasəsi ──────────────────────────────────────────────────
export interface RetailShareInput {
  from: string;
  to: string;
  revenue: number | string;
  net: number | string;
  margin: number | string | null;
  expenses: number | string;
  damage: number | string;
  entriesCount: number;
}

export function retailSummaryWhatsappText(r: RetailShareInput): string {
  return [
    '🏪 *Yaylaq — Mağaza uçotu xülasəsi*',
    `📅 ${r.from} → ${r.to}`,
    '',
    `💰 Satış: *${azMoney(r.revenue)}*`,
    `📈 Xalis mənfəət: *${azMoney(r.net)}*`,
    `📊 Marja: ${r.margin == null ? '—' : `%${Number(r.margin).toLocaleString('az-AZ', { maximumFractionDigits: 1 })}`}`,
    `🧾 Xərclər: ${azMoney(r.expenses)}`,
    `🗑 Xarablaşma: ${azMoney(r.damage)}`,
    `📝 Qeyd sayı: ${az(r.entriesCount)}`,
    '',
    '🌿 Organik Yaylaq',
  ].join('\n');
}

/** Xərclər xülasəsi paylaşımı. */
export interface ExpensesShareInput {
  total: number;
  byCategory: { label: string; amount: number }[];
}

export function expensesWhatsappText(e: ExpensesShareInput): string {
  const top = e.byCategory.slice(0, 8).map(c => `• ${c.label}: ${azMoney(c.amount)}`);
  return [
    '🧾 *Yaylaq — Xərclər xülasəsi*',
    '',
    `💸 Ümumi xərc: *${azMoney(e.total)}*`,
    '',
    ...top,
    '',
    '🌿 Organik Yaylaq',
  ].join('\n');
}

/** Dashboard / analitika dövr xülasəsi. */
export interface OperationsShareInput {
  from: string;
  to: string;
  revenue: number | string;
  orders: number;
  customers: number;
  profit: number | string;
  costOfGoods: number | string;
  expenses: number | string;
  avgTicket: number | string;
  completion: number | string;
}

export function operationsWhatsappText(o: OperationsShareInput): string {
  return [
    '📊 *Yaylaq — Dövr xülasəsi*',
    `📅 ${o.from} → ${o.to}`,
    '',
    `💰 Təhvil gəliri: *${azMoney(o.revenue)}*`,
    `🧾 Sifariş: ${az(o.orders)} · 👥 Müştəri: ${az(o.customers)}`,
    `📈 Əməliyyat mənfəəti: *${azMoney(o.profit)}*`,
    `🧺 Maya dəyəri: ${azMoney(o.costOfGoods)}`,
    `🧾 Xərclər: ${azMoney(o.expenses)}`,
    `🎫 Orta sifariş: ${azMoney(o.avgTicket)}`,
    `✅ Tamamlanma: %${o.completion}`,
    '',
    '🌿 Organik Yaylaq',
  ].join('\n');
}

// ── Stok hərəkəti (mal qəbulu / xarab olma) ────────────────────────────────
export interface StockShareInput {
  title: string;
  date: string;
  count: number;
  totalIn: number;
  totalOut: number;
  costSum: number | string;
  units?: { unit: string; incoming: number; outgoing: number }[];
}

export function stockMovementWhatsappText(s: StockShareInput): string {
  return [
    `📦 *Yaylaq — ${s.title}*`,
    `📅 ${s.date}`,
    '',
    `🔢 Əməliyyat: ${az(s.count)}`,
    `📥 Daxil olan: ${s.units?.filter(row => row.incoming > 0).map(row => `${az(row.incoming)} ${row.unit}`).join(" · ") || (s.units ? "0" : `${az(s.totalIn)} satış vahidi`)}`,
    `📤 Çıxan: ${s.units?.filter(row => row.outgoing > 0).map(row => `${az(row.outgoing)} ${row.unit}`).join(" · ") || (s.units ? "0" : `${az(s.totalOut)} satış vahidi`)}`,
    `💵 Qeyd edilən maya: ${azMoney(s.costSum)}`,
    '',
    '🌿 Organik Yaylaq',
  ].join('\n');
}

/** İxtiyari nömrəyə paylaşma linki (boşdursa mağaza nömrəsinə). */
export function shareToWhatsapp(text: string, phone?: string): string {
  return phone ? whatsappLink(phone, text) : whatsappLink(STORE_WHATSAPP_NUMBER, text);
}

/** Pul panelli format köməkçisi — kopyalama üçün xam mətn. */
export function moneyCentsLabel(cents: number): string {
  return azMoney(cents / 100);
}

// ── Sabahkı mağaza sifarişi (axşam menyusu) ────────────────────────────────
export interface StoreOrderShareItem {
  name: string;
  variantName?: string | null;
  quantity: number;
  unit?: string | null;
  unitCost?: string | number | null;
  note?: string | null;
}

export interface StoreOrderShareInput {
  /** Hədəf tarix — 'YYYY-MM-DD' və ya hazır formatlı mətn */
  date: string;
  items: StoreOrderShareItem[];
}

export function storeOrderWhatsappText(s: StoreOrderShareInput): string {
  const lines = s.items.map((i) => {
    const variant = i.variantName ? ` (${i.variantName})` : '';
    const unit = i.unit ? ` ${i.unit}` : '';
    const cost =
      i.unitCost != null && Number(i.unitCost) > 0
        ? ` — ${azMoney(i.unitCost)}/${unit.trim() || 'ədəd'}`
        : '';
    const note = i.note ? ` _${i.note}_` : '';
    return `• *${i.name}*${variant}: ${az(i.quantity)}${unit}${cost}${note}`;
  });
  const totalQty = s.items.reduce((sum, i) => sum + i.quantity, 0);
  const totalCost = s.items.reduce(
    (sum, i) => sum + (i.unitCost != null ? Number(i.unitCost) * i.quantity : 0),
    0,
  );
  return [
    `🛒 *Yaylaq — Sabahkı mağaza sifarişi*`,
    `📅 ${s.date}`,
    '',
    ...lines,
    '',
    `🔢 Cəmi: ${az(s.items.length)} məhsul · ${az(totalQty)} ədəd`,
    totalCost > 0 ? `💵 Təxmini maya: *${azMoney(totalCost)}*` : '',
    '',
    '🌿 Organik Yaylaq',
  ]
    .filter((l) => l !== '')
    .join('\n');
}
