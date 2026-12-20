import type { summarize } from '@/lib/retail/accounting';
import type { Kind } from '@/lib/retail/contracts';

export interface Entry {
  id: string;
  day: string;
  kind: Kind;
  product_id: string | null;
  product_name: string | null;
  product_category: string | null;
  unit: string | null;
  quantity: string;
  price: string;
  amount: string;
  cost: string;
  discount: string;
  category: string;
  supplier: string;
  note: string;
  version: number;
  has_photo: boolean;
}

export interface Stock {
  id: string;
  name: string;
  category: string;
  unit: string;
  minimum_quantity: string;
  quantity: string;
  value: string;
  unit_cost: string | null;
  updated_day: string | null;
  last_sale: string | null;
  first_receipt: string | null;
}

export interface Config {
  budget_percent: number;
  margin_target: number;
  idle_days: number;
}

export interface Breakdown {
  kind: Kind;
  category: string;
  product_id: string | null;
  name: string | null;
  unit: string | null;
  quantity: string;
  value: string;
}

export interface Ledger {
  daily: { day: string; revenue: number; expenses: number; margin: number | null }[];
  summary: ReturnType<typeof summarize> & { grossSales: number; discount: number; receipts: number; damageRatio: number | null };
  stock: Stock[];
  products: Stock[];
  breakdown: Breakdown[];
  monthlyNet: number;
  idleSince: string;
  entries: Entry[];
  hasMore: boolean;
  config: Config;
  lockedThrough: string | null;
  snapshot: { summary: Ledger['summary']; stock: Stock[]; config: Config } | null;
  today: string;
}

export const money = new Intl.NumberFormat('az-AZ', { style: 'currency', currency: 'AZN' });
export const formatMoney = (cents: number | string | bigint) => money.format(Number(cents) / 100);
export const formatQuantity = (quantity: number | string | bigint) => (Number(quantity) / 1000).toLocaleString('az-AZ', { maximumFractionDigits: 3 });
export const formatPercent = (percent: number | null) => percent === null ? '—' : `${percent.toLocaleString('az-AZ')}%`;
