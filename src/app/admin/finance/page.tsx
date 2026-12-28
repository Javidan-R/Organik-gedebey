'use client';
 
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { calendarDay } from '@/lib/commerce/pickup';
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { nanoid } from 'nanoid';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  TrendingUp,
  Wallet,
  ShoppingBag,
  Coins,
  CalendarDays,
  CalendarClock,
  CalendarRange,
  NotebookPen,
  Banknote,
  CreditCard,
  HandCoins,
  PackageSearch,
  Percent,
  LineChart as LineChartIcon,
  AlertCircle,
  Target,
  Gauge,
  BarChart3,
  DollarSign,
} from 'lucide-react';
import { useFinance } from '@/lib/finance';
import { useFinanceExpenseSummary, type ExpenseSummaryRow } from '@/hooks/useFinanceExpenses';
import { ExpenseWorkspace } from '@/components/admin/finance/ExpenseWorkspace';
import type { Product } from '@/types/products';
import { useProducts } from '@/hooks/useProducts';
import { useAdminCategories } from '@/hooks/useCategories';
import { useAllOrders } from '@/hooks/useAllOrders';
import ScenarioSimulator from '@/components/admin/finance/ScenarioSimulator';
import FinanceSelect from '@/components/atoms/finance/FinanceSelect';
import { FinanceChannelCard } from '@/components/atoms/finance/FinanceChannelCard';
import { KpiCard } from '@/components/admin/finance/atoms/KpiCard';
import { FinanceRangeCard } from '@/components/atoms/finance/FinanceRangeCard';
import { Input } from '@/components/atoms/input';
import AiInsightPanel from '@/components/admin/molecules/AiInsightPanel';
import InventorySummary from '@/components/admin/molecules/InventorySummary';
import { currency as formatCurrency } from '@/utils/formatting';

// ============================================================
// YARDIMÇI TARİX FUNKSİYALARI (təhlükəsiz)
// ============================================================
const toDateKey = (date: string | Date): string => {
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  const value = new Date(date);
  return Number.isFinite(value.getTime()) ? calendarDay(value) : '';
};
const toMonthKey = (date: string | Date) => toDateKey(date).slice(0, 7);
const DAY_MS = 24 * 60 * 60 * 1000;
const inLastDays = (iso: string, days: number) => {
  const today = toDateKey(new Date());
  const date = toDateKey(iso);
  const start = new Date(Date.parse(today) - (days - 1) * DAY_MS).toISOString().slice(0, 10);
  return Boolean(date && date >= start && date <= today);
};

// ============================================================
// TİPLƏR
// ============================================================
type DailyLog = {
  id: string;
  date: string;
  cashIn: number;
  cardIn: number;
  bankIn: number;
  debtGiven: number;
  debtCollected: number;
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  note?: string;
};

export type RangeStats = {
  income: number;
  exp: number;
  profit: number;
  margin: number;
};

export type ChannelTotals = {
  cash: number;
  card: number;
  bank: number;
};

export type TopProductRow = {
  productId: string;
  name: string;
  categoryName: string;
  soldQty: number;
  revenue: number;
  grossProfit: number;
  grossMargin: number;
};

export type Budget = {
  month: string;
  incomeTarget: number;
  expenseTarget: number;
  profitTarget: number;
};

export type CashFlowProjection = {
  date: string;
  projectedIncome: number;
  projectedExpenses: number;
  netCashFlow: number;
  cumulativeCash: number;
};

export type CampaignROI = {
  discountPercent: number;
  expectedSalesIncreasePercent: number;
  projectedRevenue: number;
  projectedProfit: number;
  roi: number;
};

export type InventoryStats = {
  totalUnits: number;
  totalCost: number;
  potentialRevenue: number;
  potentialProfit: number;
  avgMargin: number;
};

export type AiInsight = {
  title: string;
  summary: string;
  risks: string[];
  suggestions: string[];
};

export type AccountType = 'cash' | 'bank' | 'pos' | 'wallet';

type BudgetVsActualProps = {
  budgetData?: {
    incomeDiff: number;
    incomePct: number;
    expenseDiff: number;
    expensePct: number;
    profitDiff: number;
    profitPct: number;
  };
  onEditBudget: () => void;
};

type CashFlowForecastProps = {
  data: CashFlowProjection[];
  formatCurrency: (value: number) => string;
};

type FinancialHealthScoreProps = {
  score: number;
  metrics: {
    netMargin: number;
    inventoryTurnover: number;
    liquidity: number;
  };
};

type ROISimulatorProps = {
  discount: number;
  setDiscount: (value: number) => void;
  salesIncrease: number;
  setSalesIncrease: (value: number) => void;
  result: CampaignROI;
  formatCurrency: (value: number) => string;
};

type InventoryFinancialImpactProps = {
  totalCost: number;
  potentialRevenue: number;
  avgMargin: number;
  formatCurrency: (value: number) => string;
};

type WarningPanelProps = {
  warnings: string[];
};

const EMPTY_PRODUCTS: Product[] = [];
const EMPTY_EXPENSE_SUMMARY: ExpenseSummaryRow[] = [];

// Gündəlik mühasibat qeydləri və büdcə brauzerdə saxlanılır —
// səhifə yenilənəndə itmir.
const DAILY_LOGS_KEY = 'yaylaq.finance.dailyLogs.v1';
const BUDGET_KEY = 'yaylaq.finance.budget.v1';

function loadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function persistJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Anbara yazıla bilmirsə (kvota/private mode) sessiya daxili state kifayətdir.
  }
}

// formatCurrency — '@/utils/formatting'::currency (yuxarıda import)

// ============================================================
// AI GENERATOR
// ============================================================
function generateAiInsight(opts: {
  monthLabel: string;
  monthlyStats: { income: number; exp: number; profit: number; margin: number };
  expensePie: { name: string; value: number }[];
  channelTotals: ChannelTotals;
  logs: DailyLog[];
}): AiInsight {
  const { monthLabel, monthlyStats, expensePie, channelTotals, logs } = opts;
  const { income, exp, profit, margin } = monthlyStats;
  const topCats = [...expensePie].sort((a, b) => b.value - a.value).slice(0, 3);
  const totalChannel = channelTotals.cash + channelTotals.card + channelTotals.bank || 1;
  const cardShare = (channelTotals.card / totalChannel) * 100;
  const avgDailyProfit = logs.length > 0 ? logs.reduce((s, l) => s + l.netProfit, 0) / logs.length : 0;

  const mainSummary = `Bu ay (${monthLabel}) qeydə alınan ümumi satış gəliri təxminən ${formatCurrency(income)}, xərclər isə ${formatCurrency(exp)} təşkil edir. Təxmini xalis mənfəət ${formatCurrency(profit)}, marja isə ${margin.toFixed(1)}% civarındadır. ${logs.length ? `Gündəlik orta mənfəət təxminən ${formatCurrency(avgDailyProfit)} səviyyəsindədir.` : 'Hələ günlük mühasibat qeydləri azdır.'}`;

  const risks: string[] = [];
  if (margin < 15) risks.push('Mənfəət marjası 15%-dən aşağıdır. Xərclərin strukturunu yenidən gözdən keçirmək lazımdır.');
  else if (margin < 25) risks.push('Mənfəət marjası orta səviyyədədir. Kiçik optimizasiya ilə daha sağlam səviyyəyə yüksəlmək mümkündür.');
  if (topCats.length) risks.push(`Ən böyük xərc kateqoriyaları: ${topCats.map(c => `${c.name} (${formatCurrency(c.value)})`).join(', ')}. Xərclərin əsas yükü bu sahələrdə cəmlənir.`);
  if (cardShare > 40) risks.push('Kart və POS ödənişlərinin payı yüksəkdir. Bank komissiyalarının mənfəətə təsirini izləyin.');

  const suggestions: string[] = [];
  if (topCats.some(c => c.name === 'nəqliyyat' || c.name === 'yanacaq')) suggestions.push('Nəqliyyat xərclərini azaltmaq üçün marşrut planlaması və toplu alış modellərini nəzərdən keçirin.');
  if (topCats.some(c => c.name === 'zay məhsul')) suggestions.push('Zay məhsul nisbəti artıbsa, stok dövriyyəsini sürətləndirmək üçün endirim kampaniyaları tətbiq edin.');
  if (cardShare > 30) suggestions.push('Kart ödənişləri üçün POS komissiya dərəcələrini banklarla yenidən müzakirə edin.');
  if (!suggestions.length) suggestions.push('Cari struktur ümumilikdə balanslı görünür. Xərcləri izləməyə davam edin.');

  return { title: 'AI Maliyyə Analitikası · Orqanik Baxış', summary: mainSummary, risks, suggestions };
}

// ============================================================
// KÖMƏKÇİ KOMPONENTLƏR (minimal işlək)
// ============================================================
const BudgetVsActual = ({ budgetData, onEditBudget }: BudgetVsActualProps) => {
  if (!budgetData) return <div className="p-5 rounded-ui bg-ui-surface shadow-ui border border-ui-line text-center text-slate-500">Bu ay üçün büdcə təyin edilməyib.</div>;
  return (
    <div className="p-5 rounded-ui bg-ui-surface shadow-ui border border-ui-line">
      <div className="flex justify-between items-center mb-3"><h3 className="text-md font-bold text-slate-800 flex items-center gap-2"><Target className="w-4 h-4 text-emerald-600"/> Bütçe vs Gerçək (cari ay)</h3><button onClick={onEditBudget} className="text-xs font-semibold text-emerald-600">Redaktə et</button></div>
      <div className="space-y-2 text-sm">
        <div className="flex justify-between"><span>Gəlir</span><span className={budgetData.incomeDiff >=0 ? 'text-emerald-600' : 'text-rose-600'}>{formatCurrency(budgetData.incomeDiff)} ({budgetData.incomePct>0?`+${budgetData.incomePct.toFixed(1)}%`: `${budgetData.incomePct.toFixed(1)}%`})</span></div>
        <div className="flex justify-between"><span>Xərc</span><span className={budgetData.expenseDiff <=0 ? 'text-emerald-600' : 'text-rose-600'}>{formatCurrency(budgetData.expenseDiff)} ({budgetData.expensePct.toFixed(1)}%)</span></div>
        <div className="flex justify-between font-bold"><span>Mənfəət</span><span className={budgetData.profitDiff>=0?'text-emerald-600':'text-rose-600'}>{formatCurrency(budgetData.profitDiff)} ({budgetData.profitPct.toFixed(1)}%)</span></div>
      </div>
    </div>
  );
};

const FinanceTrendChart = dynamic(
  () => import('@/components/admin/finance/FinanceTrendChart').then(module => module.FinanceTrendChart),
  { ssr: false, loading: () => <p role="status" className="text-sm text-ui-muted">Qrafik yüklənir…</p> },
);

const CashFlowForecast = ({ data }: CashFlowForecastProps) => (
  <div className="p-5 rounded-ui bg-ui-surface shadow-ui border border-ui-line">
    <h3 className="text-md font-bold text-slate-800 mb-3 flex items-center gap-2"><DollarSign className="w-4 h-4 text-emerald-600"/> Pul axını proqnozu (30 gün)</h3>
    <div className="h-48 min-w-0"><FinanceTrendChart data={data} mode="cashflow" /></div>
  </div>
);

const FinancialHealthScore = ({ score, metrics }: FinancialHealthScoreProps) => (
  <div className="p-5 rounded-ui bg-ui-surface shadow-ui border border-ui-line">
    <h3 className="text-md font-bold text-slate-800 mb-2 flex items-center gap-2"><Gauge className="w-4 h-4 text-emerald-600"/> Maliyyə Sağlamlıq İndeksi</h3>
    <div className="flex items-center gap-4"><div className="text-4xl font-black text-emerald-700">{score}</div><div className="h-2 flex-1 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-emerald-500 rounded-full" style={{ width: `${score}%` }} /></div></div>
    <div className="grid grid-cols-3 gap-2 mt-3 text-xs text-center"><div>Marja: {metrics.netMargin.toFixed(1)}%</div><div>Stok döv: {metrics.inventoryTurnover.toFixed(1)}x</div><div>Likvidlik: {(metrics.liquidity*100).toFixed(0)}%</div></div>
  </div>
);

const ROISimulator = ({ discount, setDiscount, salesIncrease, setSalesIncrease, result, formatCurrency }: ROISimulatorProps) => (
  <div className="p-5 border border-purple-200 rounded-ui bg-ui-surface shadow-ui">
    <h3 className="text-md font-bold text-slate-800 flex items-center gap-2"><BarChart3 className="w-4 h-4 text-purple-600"/> Kampaniya ROI Simulyatoru</h3>
    <div className="grid grid-cols-2 gap-3 mt-3">
      <div><label className="text-xs">Endirim %</label><input type="number" value={discount} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDiscount(Number(e.target.value))} className="w-full border rounded-lg p-1 text-sm" /></div>
      <div><label className="text-xs">Satış artımı %</label><input type="number" value={salesIncrease} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSalesIncrease(Number(e.target.value))} className="w-full border rounded-lg p-1 text-sm" /></div>
    </div>
    <div className="mt-2 text-xs">Proqnoz gəlir: {formatCurrency(result.projectedRevenue)} | Mənfəət: {formatCurrency(result.projectedProfit)} | ROI: {result.roi.toFixed(1)}%</div>
  </div>
);

const InventoryFinancialImpact = ({ totalCost, potentialRevenue, avgMargin, formatCurrency }: InventoryFinancialImpactProps) => (
  <div className="p-5 rounded-ui bg-ui-surface shadow-ui border border-ui-line">
    <h3 className="text-md font-bold text-slate-800 flex items-center gap-2"><PackageSearch className="w-4 h-4 text-emerald-600"/> Stokun maliyyə təsiri</h3>
    <div className="space-y-1 text-sm"><div>Stok dəyəri: {formatCurrency(totalCost)}</div><div>Potensial gəlir: {formatCurrency(potentialRevenue)}</div><div>Gözlənilən mənfəət: {formatCurrency(potentialRevenue - totalCost)}</div><div>Ort. marja: {avgMargin.toFixed(1)}%</div></div>
  </div>
);

const WarningPanel = ({ warnings }: WarningPanelProps) => (
  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm flex gap-2 items-start"><AlertCircle className="w-5 h-5 shrink-0 mt-0.5" /><div><strong>Xəbərdarlıqlar:</strong><ul className="list-disc list-inside text-xs mt-1">{warnings.map((w: string, i: number) => <li key={i}>{w}</li>)}</ul></div></div>
);

// ============================================================
// MAIN COMPONENT
// ============================================================
export default function FinancePage() {
  const productsQuery = useProducts();
  const categoriesQuery = useAdminCategories();
  const ordersQuery = useAllOrders();
  const finance = useFinance();
  const expenseQuery = useFinanceExpenseSummary();
  const expenseSummary = expenseQuery.data ?? EMPTY_EXPENSE_SUMMARY;
  const { user } = useAdminAuth();
  const canManageFinance = user?.role === "ADMIN" || user?.role === "SUPERADMIN";
  const safeProducts = productsQuery.data ?? EMPTY_PRODUCTS;
  const safeCategories = categoriesQuery.data;
  // Ləğv və geri qaytarılmış sifarişlər gəlirə daxil edilmir.
  // Qismən geri qaytarılmış sifarişlər isə əksər hissəsi ödənildiyi üçün gəlirə sayılır.
  const orders = useMemo(
    () => (ordersQuery.data ?? []).filter(o =>
      (o.paymentStatus === 'PAID' || o.paymentStatus === 'PARTIALLY_REFUNDED') &&
      o.status !== 'CANCELLED' && o.status !== 'REFUNDED'),
    [ordersQuery.data],
  );

  const fetchFinance = useFinance(state => state.fetchOverview);
  useEffect(() => {
    void fetchFinance();
  }, [fetchFinance]);

  // State — localStorage-dan bərpa olunur
  const [logs, setLogs] = useState<DailyLog[]>(() => loadJson<DailyLog[]>(DAILY_LOGS_KEY, []));
  useEffect(() => { persistJson(DAILY_LOGS_KEY, logs); }, [logs]);
  const [dailyForm, setDailyForm] = useState({
    date: toDateKey(new Date()),
    cashIn: 0,
    cardIn: 0,
    bankIn: 0,
    debtGiven: 0,
    debtCollected: 0,
    note: '',
  });
  const [budget, setBudget] = useState<Budget[]>(() => {
    const saved = loadJson<Budget[]>(BUDGET_KEY, []);
    const current = saved.find(b => b.month === toMonthKey(new Date()));
    return current ? saved : [{ month: toMonthKey(new Date()), incomeTarget: 15000, expenseTarget: 8000, profitTarget: 7000 }, ...saved];
  });
  useEffect(() => { persistJson(BUDGET_KEY, budget); }, [budget]);
  const [budgetEditor, setBudgetEditor] = useState<{ incomeTarget: string; expenseTarget: string; profitTarget: string } | null>(null);
  const [roiDiscount, setRoiDiscount] = useState(10);
  const [roiSalesIncrease, setRoiSalesIncrease] = useState(20);
  const [initialTimestamp] = useState(() => Date.now());

  // Supplier form state
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    note: '',
    paymentTermDays: 7,
  });
  const [editingSupplier, setEditingSupplier] = useState<string>();
  const [showSupplierModal, setShowSupplierModal] = useState(false);

  // Account form state
  const [accountForm, setAccountForm] = useState({
    name: '',
    type: 'cash' as 'cash' | 'bank' | 'pos' | 'wallet',
    currency: 'AZN' as const,
  });
  const [showAccountModal, setShowAccountModal] = useState(false);

  // Purchase form state
  const [purchaseForm, setPurchaseForm] = useState({
    date: toDateKey(new Date()),
    supplierId: '',
    productId: '',
    variantId: '',
    qty: 0,
    unitCost: 0,
    accountId: '',
    paid: 0,
    note: '',
  });
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);

  // Payment form state
  const [paymentForm, setPaymentForm] = useState({
    date: toDateKey(new Date()),
    supplierId: '',
    accountId: '',
    amount: 0,
    note: '',
  });
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  // ========== ƏSAS HESABLAMALAR ==========
  const revenue = useMemo(() => orders.reduce((sum, o) => sum + Number(o.total || 0), 0), [orders]);
  const totalExpenses = useMemo(() => expenseSummary.reduce((sum, row) => sum + row.amount, 0), [expenseSummary]);
  const totalCogs = useMemo(() => orders.reduce((sum, order) => sum + order.items.reduce((cost, item) => cost + Number(item.costAtOrder || 0) * item.qty, 0), 0), [orders]);
  const grossProfit = revenue - totalCogs;
  const netProfit = grossProfit - totalExpenses;
  const netMargin = revenue > 0 ? (netProfit / revenue) * 100 : 0;
  const lowStock = safeProducts.filter(p => (p.variants || []).some(v => (v.stock ?? 0) <= (p.minStock ?? 5))).length;
  const totalOrders = orders.length;
  const avgOrderValue = totalOrders > 0 ? revenue / totalOrders : 0;

  // Range stats
  const computeRange = useCallback((days: number): RangeStats => {
    const rOrders = orders.filter(o => inLastDays(o.createdAt, days));
    const income = rOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const exp = expenseSummary.filter(e => inLastDays(e.date, days)).reduce((s, e) => s + e.amount, 0);
    const profit = income - exp;
    const margin = income > 0 ? (profit / income) * 100 : 0;
    return { income, exp, profit, margin };
  }, [orders, expenseSummary]);
  const todayStats = useMemo(() => computeRange(1), [computeRange]);
  const weekStats = useMemo(() => computeRange(7), [computeRange]);
  const monthStats = useMemo(() => computeRange(30), [computeRange]);

  // Cari ay
  const now = new Date();
  const monthKey = toMonthKey(now);
  const currentMonthLabel = now.toLocaleDateString('az-AZ', { month: 'long', year: 'numeric' });

  const monthOrders = useMemo(() => orders.filter(o => toMonthKey(o.createdAt) === monthKey), [orders, monthKey]);
  const monthExpenses = useMemo(() => expenseSummary.filter(e => toMonthKey(e.date) === monthKey), [expenseSummary, monthKey]);
  const monthlyStats: RangeStats = useMemo(() => {
    const income = monthOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const exp = monthExpenses.reduce((s, e) => s + e.amount, 0);
    const profit = income - exp;
    const margin = income > 0 ? (profit / income) * 100 : 0;
    return { income, exp, profit, margin };
  }, [monthOrders, monthExpenses]);
  const monthLogs = useMemo(() => logs.filter(l => l.date.startsWith(monthKey)), [logs, monthKey]);
  const channelTotals: ChannelTotals = useMemo(() => monthLogs.reduce((acc, l) => ({ cash: acc.cash + l.cashIn, card: acc.card + l.cardIn, bank: acc.bank + l.bankIn }), { cash: 0, card: 0, bank: 0 }), [monthLogs]);

  // Inventory stats
  const inventoryStats: InventoryStats = useMemo(() => {
    let totalUnits = 0, totalCost = 0, potentialRevenue = 0;
    for (const p of safeProducts) {
      for (const v of p.variants || []) {
        const qty = v.stock ?? 0;
        totalUnits += qty;
        totalCost += qty * (v.costPrice ?? p.costPrice ?? 0);
        potentialRevenue += qty * (v.price ?? p.price ?? 0);
      }
    }
    const potentialProfit = potentialRevenue - totalCost;
    const avgMargin = potentialRevenue > 0 ? (potentialProfit / potentialRevenue) * 100 : 0;
    return { totalUnits, totalCost, potentialRevenue, potentialProfit, avgMargin };
  }, [safeProducts]);

  // AP snapshot-i sətir-sətir yox, bir dəfə hesablayıb xəritəyə çeviririk.
  const apBySupplier = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of finance.apSnapshot()) map.set(row.supplierId, row.amount);
    return map;
  }, [finance.suppliers, finance.purchases, finance.payments]); // eslint-disable-line react-hooks/exhaustive-deps

  // Budget vs actual
  const budgetVsActual = useMemo(() => {
    const currentBudget = budget.find(b => b.month === monthKey);
    if (!currentBudget) return null;
    return {
      incomeDiff: monthlyStats.income - currentBudget.incomeTarget,
      incomePct: currentBudget.incomeTarget ? (monthlyStats.income / currentBudget.incomeTarget - 1) * 100 : 0,
      expenseDiff: monthlyStats.exp - currentBudget.expenseTarget,
      expensePct: currentBudget.expenseTarget ? (monthlyStats.exp / currentBudget.expenseTarget - 1) * 100 : 0,
      profitDiff: monthlyStats.profit - currentBudget.profitTarget,
      profitPct: currentBudget.profitTarget ? (monthlyStats.profit / currentBudget.profitTarget - 1) * 100 : 0,
    };
  }, [budget, monthKey, monthlyStats]);

  // Cash flow forecast
  const cashFlowProjection: CashFlowProjection[] = useMemo(() => {
    const dailySales = new Map<string, number>();
    for (const o of orders) {
      const date = toDateKey(o.createdAt);
      const amount = o.items.reduce((s, it) => s + Number(it.priceAtOrder ?? 0) * (it.qty || 0), 0);
      dailySales.set(date, (dailySales.get(date) || 0) + amount);
    }
    const last30Sales = Array.from(dailySales.values()).slice(-30);
    const avgIncome = last30Sales.length ? last30Sales.reduce((a, b) => a + b, 0) / last30Sales.length : 0;
    const avgExpense = totalExpenses / 30;
    const projection: CashFlowProjection[] = [];
    let cumulative = inventoryStats.totalCost;
    for (let i = 1; i <= 30; i++) {
      const date = new Date(initialTimestamp + i * DAY_MS).toISOString().slice(0, 10);
      const projIncome = avgIncome * (1 + (i / 30) * 0.05);
      const projExpense = avgExpense * (1 + (i / 30) * 0.02);
      const net = projIncome - projExpense;
      cumulative += net;
      projection.push({ date, projectedIncome: projIncome, projectedExpenses: projExpense, netCashFlow: net, cumulativeCash: cumulative });
    }
    return projection;
  }, [orders, totalExpenses, inventoryStats.totalCost, initialTimestamp]);

  // Health score
  const healthScore = useMemo(() => {
    let score = 0;
    if (netMargin > 20) score += 30;
    else if (netMargin > 10) score += 20;
    else if (netMargin > 5) score += 10;
    const turnover = inventoryStats.potentialRevenue / (inventoryStats.totalCost || 1);
    if (turnover > 3) score += 20;
    else if (turnover > 1.5) score += 10;
    if (revenue > 10000) score += 20;
    else if (revenue > 5000) score += 10;
    if (totalExpenses / revenue < 0.3) score += 20;
    else if (totalExpenses / revenue < 0.5) score += 10;
    if (lowStock === 0) score += 10;
    else if (lowStock < 5) score += 5;
    return Math.min(100, score);
  }, [netMargin, inventoryStats, revenue, totalExpenses, lowStock]);

  // ROI
  const roiResult: CampaignROI = useMemo(() => {
    const baseRevenue = monthlyStats.income;
    const projectedRevenue = baseRevenue * (1 + roiSalesIncrease / 100);
    const projectedProfit = projectedRevenue * (netMargin / 100);
    const roi = ((projectedProfit - monthlyStats.profit) / (baseRevenue * (roiDiscount / 100))) * 100;
    return { discountPercent: roiDiscount, expectedSalesIncreasePercent: roiSalesIncrease, projectedRevenue, projectedProfit, roi: isFinite(roi) ? roi : 0 };
  }, [monthlyStats, netMargin, roiDiscount, roiSalesIncrease]);

  // Top products
  const topProducts: TopProductRow[] = useMemo(() => {
    const map = new Map<string, { soldQty: number; revenue: number; grossProfit: number }>();
    for (const o of orders) {
      for (const it of o.items) {
        const price = Number(it.priceAtOrder ?? 0);
        const cost = Number(it.costAtOrder ?? 0);
        const qty = it.qty ?? 0;
        const existing = map.get(it.productId);
        if (!existing) map.set(it.productId, { soldQty: qty, revenue: price * qty, grossProfit: (price - cost) * qty });
        else { existing.soldQty += qty; existing.revenue += price * qty; existing.grossProfit += (price - cost) * qty; }
      }
    }
    const result: TopProductRow[] = [];
    for (const [pid, data] of map.entries()) {
      const p = safeProducts.find(x => x.id === pid);
      const catName = safeCategories?.find(c => c.id === p?.categoryId)?.name || 'Naməlum';
      result.push({
        productId: pid,
        name: p?.name || 'Silinmiş məhsul',
        categoryName: catName,
        soldQty: data.soldQty,
        revenue: data.revenue,
        grossProfit: data.grossProfit,
        grossMargin: data.revenue ? (data.grossProfit / data.revenue) * 100 : 0,
      });
    }
    return result.sort((a, b) => b.grossProfit - a.grossProfit).slice(0, 8);
  }, [orders, safeProducts, safeCategories]);

  // Chart data
  const chartData = useMemo(() => {
    const map = new Map<string, { date: string; sales: number; expenses: number; profit: number }>();
    for (const o of orders) {
      const key = toDateKey(o.createdAt);
      const sales = Number(o.total || 0);
      const existing = map.get(key);
      if (existing) existing.sales += sales;
      else map.set(key, { date: key, sales, expenses: 0, profit: 0 });
    }
    for (const e of expenseSummary) {
      const key = toDateKey(e.date);
      const existing = map.get(key);
      if (existing) existing.expenses += e.amount;
      else map.set(key, { date: key, sales: 0, expenses: e.amount, profit: 0 });
    }
    for (const row of map.values()) row.profit = row.sales - row.expenses;
    return Array.from(map.values()).filter(row => inLastDays(row.date, 90)).sort((a, b) => a.date.localeCompare(b.date));
  }, [orders, expenseSummary]);

  const expensePie = useMemo(() => {
    const catMap = new Map<string, number>();
    for (const e of expenseSummary) catMap.set(e.category, (catMap.get(e.category) || 0) + e.amount);
    return Array.from(catMap.entries()).map(([name, value]) => ({ name, value }));
  }, [expenseSummary]);

  const aiInsight = useMemo(() => generateAiInsight({ monthLabel: currentMonthLabel, monthlyStats, expensePie, channelTotals, logs: monthLogs }), [currentMonthLabel, monthlyStats, expensePie, channelTotals, monthLogs]);

  // Actions
  const [financeAction, setFinanceAction] = useState('');
  const [financeActionError, setFinanceActionError] = useState('');

  async function saveFinance(action: string, run: () => Promise<void>) {
    if (financeAction) return;
    setFinanceAction(action);
    setFinanceActionError('');
    try {
      await run();
    } catch (error) {
      setFinanceActionError(error instanceof Error ? error.message : 'Əməliyyat tamamlanmadı.');
    } finally {
      setFinanceAction('');
    }
  }

  const addSupplier = async () => {
    if (!supplierForm.name) return;
    await saveFinance('Supplier', async () => {
      if (editingSupplier) await finance.updateSupplier({ ...supplierForm, id: editingSupplier });
      else await finance.addSupplier(supplierForm);
      setSupplierForm({
        name: '',
        phone: '',
        email: '',
        address: '',
        note: '',
        paymentTermDays: 7,
      });
      setShowSupplierModal(false);
    });
  };

  const addAccount = async () => {
    if (!accountForm.name) return;
    await saveFinance('Account', async () => {
      await finance.addAccount(accountForm);
      setAccountForm({
        name: '',
        type: 'cash',
        currency: 'AZN' as const,
      });
      setShowAccountModal(false);
    });
  };

  const addPurchase = async () => {
    if (!purchaseForm.supplierId || !purchaseForm.productId || !purchaseForm.variantId || purchaseForm.qty <= 0) {
      setFinanceActionError('Tədarükçü, məhsul, variant və miqdarı seçin.');
      return;
    }
    await saveFinance('Purchase', async () => {
      await finance.addPurchase({
        date: purchaseForm.date,
        supplierId: purchaseForm.supplierId,
        productId: purchaseForm.productId,
        variantId: purchaseForm.variantId,
        qty: purchaseForm.qty,
        unitCost: purchaseForm.unitCost,
        accountId: purchaseForm.accountId,
        paid: purchaseForm.paid,
        note: purchaseForm.note,
      });
      setPurchaseForm({
        date: toDateKey(new Date()),
        supplierId: '',
        productId: '',
        variantId: '',
        qty: 0,
        unitCost: 0,
        accountId: '',
        paid: 0,
        note: '',
      });
      setShowPurchaseModal(false);
    });
  };

  const addPayment = async () => {
    if (!paymentForm.supplierId || !paymentForm.accountId || paymentForm.amount <= 0) return;
    await saveFinance('Payment', async () => {
      await finance.addPayment({
        date: paymentForm.date,
        supplierId: paymentForm.supplierId,
        accountId: paymentForm.accountId,
        amount: paymentForm.amount,
        note: paymentForm.note,
      });
      setPaymentForm({
        date: toDateKey(new Date()),
        supplierId: '',
        accountId: '',
        amount: 0,
        note: '',
      });
      setShowPaymentModal(false);
    });
  };

  const saveBudget = () => {
    if (!budgetEditor) return;
    const incomeTarget = Number(budgetEditor.incomeTarget);
    const expenseTarget = Number(budgetEditor.expenseTarget);
    const profitTarget = Number(budgetEditor.profitTarget);
    if (![incomeTarget, expenseTarget, profitTarget].every(v => Number.isFinite(v) && v >= 0)) {
      setFinanceActionError('Büdcə rəqəmləri düzgün deyil.');
      return;
    }
    setBudget(prev => {
      const rest = prev.filter(b => b.month !== monthKey);
      return [...rest, { month: monthKey, incomeTarget, expenseTarget, profitTarget }];
    });
    setBudgetEditor(null);
    setFinanceActionError('');
  };

  const addDailyLog = () => {
    const totalIncome = dailyForm.cashIn + dailyForm.cardIn + dailyForm.bankIn + dailyForm.debtCollected;
    const totalExpensesForDay = expenseSummary.filter(e => toDateKey(e.date) === dailyForm.date).reduce((s, e) => s + e.amount, 0);
    const netProfit = totalIncome - totalExpensesForDay;
    setLogs(prev => [{ id: nanoid(), ...dailyForm, totalIncome, totalExpenses: totalExpensesForDay, netProfit }, ...prev]);
    setDailyForm({
      date: toDateKey(new Date()),
      cashIn: 0,
      cardIn: 0,
      bankIn: 0,
      debtGiven: 0,
      debtCollected: 0,
      note: '',
    });
  };
  const handleExportMonthlyPdf = async () => {
    const { default: jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    let y = 15;
    doc.setFontSize(16);
    doc.text('Yaylaq · Aylıq Maliyyə Hesabatı', 10, y);
    y += 8;
    doc.setFontSize(11);
    doc.text(`Ay: ${currentMonthLabel}`, 10, y);
    y += 7;
    doc.text(`Ümumi gəlir: ${formatCurrency(monthlyStats.income)}`, 10, y);
    y += 7;
    doc.text(`Ümumi xərclər: ${formatCurrency(monthlyStats.exp)}`, 10, y);
    y += 7;
    doc.text(`Xalis mənfəət: ${formatCurrency(monthlyStats.profit)}`, 10, y);
    y += 7;
    doc.text(`Mənfəət marjası: ${monthlyStats.margin.toFixed(1)}%`, 10, y);
    y += 10;
    doc.setFontSize(12);
    doc.text('Xərc Kateqoriyaları', 10, y);
    y += 6;
    doc.setFontSize(10);
    const topExp = [...expensePie].sort((a, b) => b.value - a.value).slice(0, 10);
    if (topExp.length) {
      topExp.forEach(cat => {
        if (y > 270) { doc.addPage(); y = 15; }
        doc.text(`- ${cat.name}: ${formatCurrency(cat.value)}`, 12, y);
        y += 5;
      });
    } else {
      doc.text('- Xərc məlumatı yoxdur.', 12, y);
      y += 6;
    }
    y += 6;
    doc.setFontSize(12);
    if (y > 270) { doc.addPage(); y = 15; }
    doc.text('AI Maliyyə Qısa Yekun', 10, y);
    y += 6;
    doc.setFontSize(9);
    const summaryLines = doc.splitTextToSize(aiInsight.summary, 180);
    summaryLines.forEach((line: string) => {
      if (y > 270) { doc.addPage(); y = 15; }
      doc.text(line, 12, y);
      y += 4;
    });
    y += 4;
    doc.text('Risklər:', 12, y);
    y += 5;
    if (aiInsight.risks.length) {
      aiInsight.risks.forEach(r => {
        const lines = doc.splitTextToSize(`- ${r}`, 180);
        lines.forEach((line: string) => {
          if (y > 270) { doc.addPage(); y = 15; }
          doc.text(line, 15, y);
          y += 4;
        });
      });
    } else {
      doc.text('- Əhəmiyyətli risk yoxdur.', 15, y);
      y += 5;
    }
    y += 4;
    doc.text('Tövsiyələr:', 12, y);
    y += 5;
    if (aiInsight.suggestions.length) {
      aiInsight.suggestions.forEach(s => {
        const lines = doc.splitTextToSize(`- ${s}`, 180);
        lines.forEach((line: string) => {
          if (y > 270) { doc.addPage(); y = 15; }
          doc.text(line, 15, y);
          y += 4;
        });
      });
    } else {
      doc.text('- Hazırda xüsusi tövsiyə yoxdur.', 15, y);
    }
    doc.save(`maliyye-${monthKey}.pdf`);
  };

  const warnings: string[] = [];
  if (netMargin < 15) warnings.push(`Mənfəət marjası çox aşağı (${netMargin.toFixed(1)}%). Xərclərinizi azaldın.`);
  if (inventoryStats.potentialRevenue / (inventoryStats.totalCost || 1) < 1.5) warnings.push('Stok dövriyyəniz aşağıdır – stokda dondurulmuş kapitalı azaldın.');
  if (lowStock > 5) warnings.push(`${lowStock} məhsulda stok tükənmə riski var.`);

  // ========== RENDER ==========
  return (
    <main className="mx-auto min-w-0 max-w-screen-2xl space-y-7 bg-slate-50 p-4 md:p-8">
      {(finance.error || ordersQuery.isError || productsQuery.isError || expenseQuery.isError) && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">Maliyyə məlumatının bir hissəsi yüklənmədi. <button type="button" className="underline" onClick={() => { void fetchFinance(); void expenseQuery.refetch(); void ordersQuery.refetch(); void productsQuery.refetch(); }}>Yenidən yoxla</button></div>}
      {/* HEADER */}
      <header className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-3xl md:text-4xl font-extrabold text-emerald-900">
            Maliyyə
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Gəlir, xərclər, stok dəyəri və hesablaşmalar
          </p>
        </div>
        <div className="flex flex-col gap-2 items-stretch md:items-end">
          <div className="inline-flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-100 bg-white/80 px-3 py-2 text-xs shadow-sm">
            <span className="rounded-full bg-emerald-50 px-2 py-1 font-semibold text-emerald-700">Gəlir: {formatCurrency(revenue)}</span>
            <span className="rounded-full bg-sky-50 px-2 py-1 font-semibold text-sky-700">COGS: {formatCurrency(totalCogs)}</span>
            <span className="rounded-full bg-amber-50 px-2 py-1 font-semibold text-amber-700">Xərclər: {formatCurrency(totalExpenses)}</span>
            <span className={`rounded-full px-2 py-1 font-semibold bg-white ${netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
              Mənfəət: {formatCurrency(netProfit)} ({netMargin.toFixed(1)}%)
            </span>
          </div>
          <button onClick={handleExportMonthlyPdf} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-emerald-700">
            📄 Aylıq PDF Maliyyə Hesabatı
          </button>
        </div>
      </header>

      <nav aria-label="Maliyyə bölmələri" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[['overview', 'Ümumi baxış'], ['expenses', 'Xərclər'], ['trends', 'Satış dinamikası'], ['settlements', 'Hesablaşmalar']].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-emerald-100 focus-visible:outline-emerald-700">{label}</a>
        ))}
      </nav>
      <section id="overview" className="grid scroll-mt-24 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={<TrendingUp className="w-5 h-5" />} label="Ümumi gəlir" value={formatCurrency(revenue)} description="Sifarişlərdən yığılan ümumi dövriyyə." color="from-emerald-100 via-emerald-50 to-white" />
        <KpiCard icon={<ShoppingBag className="w-5 h-5" />} label="COGS" value={formatCurrency(totalCogs)} description="Satılmış malların maya dəyəri." color="from-sky-100 via-sky-50 to-white" />
        <KpiCard icon={<Wallet className="w-5 h-5" />} label="Xalis mənfəət" value={formatCurrency(netProfit)} valueClassName={netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'} description={`Marja: ${netMargin.toFixed(1)}%`} color="from-amber-100 via-amber-50 to-white" />
        <KpiCard icon={<Coins className="w-5 h-5" />} label="Sifariş & stok" value={`${totalOrders} sifariş`} description={`Orta sifariş: ${formatCurrency(avgOrderValue)} · Aşağı stoklu: ${lowStock}`} color="from-rose-100 via-rose-50 to-white" />
      </section>

      <ExpenseWorkspace canWrite={canManageFinance || user?.role === 'MANAGER'} summary={expenseSummary} />

      {/* BUDGET & HEALTH & WARNINGS */}
      <section className="grid lg:grid-cols-2 gap-6">
        <BudgetVsActual budgetData={budgetVsActual ?? undefined} onEditBudget={() => {
          const current = budget.find(b => b.month === monthKey);
          setBudgetEditor({
            incomeTarget: String(current?.incomeTarget ?? ''),
            expenseTarget: String(current?.expenseTarget ?? ''),
            profitTarget: String(current?.profitTarget ?? ''),
          });
        }} />
        <FinancialHealthScore score={healthScore} metrics={{ netMargin, inventoryTurnover: inventoryStats.potentialRevenue / (inventoryStats.totalCost || 1), liquidity: (revenue - totalExpenses) / (totalExpenses || 1) }} />
      </section>
      {warnings.length > 0 && <WarningPanel warnings={warnings} />}

      {/* CASH FLOW & INVENTORY IMPACT */}
      <section className="grid lg:grid-cols-2 gap-6">
        <CashFlowForecast data={cashFlowProjection} formatCurrency={formatCurrency} />
        <InventoryFinancialImpact totalCost={inventoryStats.totalCost} potentialRevenue={inventoryStats.potentialRevenue} avgMargin={inventoryStats.avgMargin} formatCurrency={formatCurrency} />
      </section>

      {/* INVENTORY SUMMARY & SCENARIO SIMULATOR */}
      <section className="grid lg:grid-cols-[1.4fr_1.3fr] gap-6">
        <InventorySummary stats={inventoryStats} />
        <ScenarioSimulator formatCurrency={formatCurrency} />
      </section>

      {/* RANGE CARDS */}
      <section className="grid md:grid-cols-3 gap-4">
        <FinanceRangeCard title="Bu gün" icon={<CalendarDays className="w-4 h-4" />} stats={todayStats} accent="emerald" />
        <FinanceRangeCard title="Son 7 gün" icon={<CalendarRange className="w-4 h-4" />} stats={weekStats} accent="sky" />
        <FinanceRangeCard title="Son 30 gün" icon={<CalendarClock className="w-4 h-4" />} stats={monthStats} accent="amber" />
      </section>

      {/* DAILY LOG & CHANNEL & ROI */}
      <section className="grid lg:grid-cols-[2fr_1.4fr] gap-6">
        {/* Daily Log Form */}
        <div className="p-5 border border-emerald-100 rounded-ui bg-ui-surface shadow-ui space-y-4">
          <h2 className="font-semibold text-xl text-emerald-900 flex items-center gap-2"><NotebookPen className="w-5 h-5 text-emerald-600" />Gündəlik Mühasibat Qeydləri</h2>
          <div className="grid md:grid-cols-3 gap-4">
            <Input label="Tarix" type="date" value={dailyForm.date} onChange={(val: string) => setDailyForm({ ...dailyForm, date: val })} />
            <Input label="Nağd gəlir" type="number" value={dailyForm.cashIn} onChange={(val: string) => setDailyForm({ ...dailyForm, cashIn: Number(val) || 0 })} icon={<Banknote className="w-3 h-3 text-emerald-600" />} />
            <Input label="Kartdan gələn" type="number" value={dailyForm.cardIn} onChange={(val: string) => setDailyForm({ ...dailyForm, cardIn: Number(val) || 0 })} icon={<CreditCard className="w-3 h-3 text-sky-600" />} />
            <Input label="Bank hesabına" type="number" value={dailyForm.bankIn} onChange={(val: string) => setDailyForm({ ...dailyForm, bankIn: Number(val) || 0 })} icon={<HandCoins className="w-3 h-3 text-amber-600" />} />
            <Input label="Borc verilib" type="number" value={dailyForm.debtGiven} onChange={(val: string) => setDailyForm({ ...dailyForm, debtGiven: Number(val) || 0 })} />
            <Input label="Borc ödənilib" type="number" value={dailyForm.debtCollected} onChange={(val: string) => setDailyForm({ ...dailyForm, debtCollected: Number(val) || 0 })} />
          </div>
          <Input label="Qeyd" value={dailyForm.note || ''} onChange={(val: string) => setDailyForm({ ...dailyForm, note: val })} placeholder="Məs: POS problemləri, tədarükçü ödənişi" />
          <button onClick={addDailyLog} className="w-full h-11 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 shadow">Gündəlik Qeydi Saxla</button>
          <div className="border rounded-xl overflow-auto max-h-[260px]">
            <table className="w-full text-xs md:text-sm">
              <thead className="bg-emerald-50 text-emerald-800 font-semibold">
                <tr><th className="p-2">Tarix</th><th>Gəlir</th><th>Xərc</th><th>Mənfəət</th><th>Qeyd</th></tr>
              </thead>
              <tbody>
                {logs.map(l => (
                  <tr key={l.id} className="border-b hover:bg-emerald-50/40">
                    <td className="p-2">{l.date}</td>
                    <td className="px-2 text-emerald-700 font-semibold">{formatCurrency(l.totalIncome)}</td>
                    <td className="px-2 text-amber-700 font-semibold">{formatCurrency(l.totalExpenses)}</td>
                    <td className={`px-2 font-bold ${l.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{formatCurrency(l.netProfit)}</td>
                    <td className="px-2 text-slate-600">{l.note || '—'}</td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr><td colSpan={5} className="px-3 py-4 text-center text-xs text-slate-500">Hələ günlük qeyd əlavə edilməyib.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Channel & ROI */}
        <div className="space-y-4">
          <div className="p-5 border border-ui-line rounded-ui bg-ui-surface shadow-ui">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">Ödəniş Kanalları (Cari Ay)</h3>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <FinanceChannelCard label="Nağd" value={channelTotals.cash} icon={<Banknote className="w-3.5 h-3.5" />} bg="bg-emerald-50" />
              <FinanceChannelCard label="Kart / POS" value={channelTotals.card} icon={<CreditCard className="w-3.5 h-3.5" />} bg="bg-sky-50" />
              <FinanceChannelCard label="Bank hesabı" value={channelTotals.bank} icon={<HandCoins className="w-3.5 h-3.5" />} bg="bg-amber-50" />
            </div>
          </div>
          <ROISimulator discount={roiDiscount} setDiscount={setRoiDiscount} salesIncrease={roiSalesIncrease} setSalesIncrease={setRoiSalesIncrease} result={roiResult} formatCurrency={formatCurrency} />
        </div>
      </section>

      <section id="trends" aria-labelledby="trends-heading" className="min-w-0 scroll-mt-24 rounded-ui border border-ui-line bg-ui-surface p-5">
        <h2 id="trends-heading" className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
          <LineChartIcon className="size-5 text-emerald-700" /> Son 90 gün · Satış, xərc və mənfəət
        </h2>
        {chartData.length ? (
          <div className="h-64 min-w-0">
            <FinanceTrendChart data={chartData} mode="performance" />
          </div>
        ) : <p className="text-sm text-slate-600">Qrafik üçün satış və xərc məlumatı yoxdur.</p>}
      </section>

      {/* TOP PRODUCTS & AI INSIGHT */}
      <section className="grid lg:grid-cols-[1.4fr_1.2fr] gap-6">
        <div className="p-5 bg-ui-surface border border-ui-line rounded-ui shadow-ui">
          <div className="flex justify-between items-center mb-3"><h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-emerald-700" />Ən çox qazanc gətirən məhsullar</h2><span className="text-[11px] text-slate-500">İlk 8 · real satış və maya dəyəri əsasında</span></div>
          <div className="max-h-[320px] overflow-auto border border-ui-line rounded-xl">
            <table className="w-full text-xs md:text-sm">
              <thead className="bg-slate-50"><tr><th className="p-2">Məhsul</th><th>Kateqoriya</th><th>Satılan</th><th>Gəlir</th><th>Mənfəət</th><th>Marja</th></tr></thead>
              <tbody>
                {topProducts.map(row => (
                  <tr key={row.productId} className="border-b hover:bg-emerald-50/50">
                    <td className="p-2 font-semibold"><Link href={`/admin/products/${row.productId}`} className="text-emerald-800 hover:underline">{row.name}</Link></td>
                    <td className="p-2">{row.categoryName}</td>
                    <td className="p-2">{row.soldQty}</td>
                    <td className="p-2 text-emerald-700">{formatCurrency(row.revenue)}</td>
                    <td className="p-2 text-emerald-700">{formatCurrency(row.grossProfit)}</td>
                    <td className="p-2"><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${row.grossMargin >= 30 ? 'bg-emerald-50 text-emerald-700' : row.grossMargin >= 15 ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'}`}><Percent className="w-3 h-3" />{row.grossMargin.toFixed(1)}%</span></td>
                  </tr>
                ))}
                {topProducts.length === 0 && <tr><td colSpan={6} className="px-3 py-4 text-center text-xs text-slate-500">Hələ kifayət qədər satış məlumatı yoxdur.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <AiInsightPanel aiInsight={aiInsight} />
      </section>

      {/* SUPPLIERS & ACCOUNTS */}
      <section id="settlements" className="scroll-mt-24 grid lg:grid-cols-2 gap-6">
        <div className="p-5 border border-ui-line rounded-ui bg-ui-surface shadow-ui">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><PackageSearch className="w-5 h-5 text-emerald-600" />Tədarükçülər</h2>
            <button disabled={!canManageFinance} onClick={() => { setEditingSupplier(undefined); setSupplierForm({ name: "", phone: "", email: "", address: "", note: "", paymentTermDays: 7 }); setFinanceActionError(""); setShowSupplierModal(true); }} className="text-xs bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg hover:bg-emerald-100 font-semibold">+ Yeni tədarükçi</button>
          </div>
          <div className="max-h-[300px] overflow-auto border border-ui-line rounded-xl">
            <table className="w-full text-xs md:text-sm">
              <thead className="bg-slate-50 sticky top-0"><tr><th className="p-2">Ad</th><th>Telefon</th><th>Ödəniş müddəti</th><th>Borc</th>{canManageFinance && <th>İdarəetmə</th>}</tr></thead>
              <tbody>
                {finance.suppliers.map(s => {
                  const apAmount = apBySupplier.get(s.id) ?? 0;
                  return (
                    <tr key={s.id} className="border-b hover:bg-emerald-50/40">
                      <td className="p-2 font-semibold">{s.name}{s.isActive === false && <span className="ml-2 text-xs text-slate-500">Arxivdə</span>}</td>
                      <td className="p-2">{s.phone || '—'}</td>
                      <td className="p-2">{s.paymentTermDays ?? 7} gün</td>
                      <td className={`p-2 font-semibold ${apAmount ? 'text-rose-600' : 'text-emerald-600'}`}>{formatCurrency(apAmount)}</td>
                      {canManageFinance && <td className="p-2"><div className="flex flex-wrap gap-2">
                        <button type="button" className="underline" disabled={Boolean(financeAction)} onClick={() => {
                          setEditingSupplier(s.id);
                          setSupplierForm({ name: s.name, phone: s.phone ?? '', email: s.email ?? '', address: s.address ?? '', note: s.note ?? '', paymentTermDays: s.paymentTermDays ?? 7 });
                          setFinanceActionError('');
                          setShowSupplierModal(true);
                        }}>Redaktə</button>
                        <button type="button" className="underline" disabled={Boolean(financeAction)} onClick={() => void saveFinance('Supplier status', () => finance.updateSupplier({ ...s, isActive: s.isActive === false }))}>
                          {s.isActive === false ? 'Aktivləşdir' : 'Arxivlə'}
                        </button>
                      </div></td>}
                    </tr>
                  );
                })}
                {finance.suppliers.length === 0 && <tr><td colSpan={4} className="px-3 py-4 text-center text-xs text-slate-500">Hələ tədarükçi əlavə edilməyib.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="p-5 border border-ui-line rounded-ui bg-ui-surface shadow-ui">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><Wallet className="w-5 h-5 text-emerald-600" />Hesablar</h2>
            <button disabled={!canManageFinance} onClick={() => setShowAccountModal(true)} className="text-xs bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg hover:bg-emerald-100 font-semibold">+ Yeni hesab</button>
          </div>
          <div className="max-h-[300px] overflow-auto border border-ui-line rounded-xl">
            <table className="w-full text-xs md:text-sm">
              <thead className="bg-slate-50 sticky top-0"><tr><th className="p-2">Ad</th><th>Növ</th><th>Balans</th></tr></thead>
              <tbody>
                {finance.cashBalances().map(a => (
                  <tr key={a.id} className="border-b hover:bg-emerald-50/40">
                    <td className="p-2 font-semibold">{a.name}</td>
                    <td className="p-2 capitalize">{a.type}</td>
                    <td className={`p-2 font-semibold ${a.balance >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{a.currency && a.currency !== 'AZN' ? `${a.balance.toFixed(2)} ${a.currency}` : formatCurrency(a.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* PURCHASES & PAYMENTS */}
      <section className="grid lg:grid-cols-2 gap-6">
        <div className="p-5 border border-ui-line rounded-ui bg-ui-surface shadow-ui">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><ShoppingBag className="w-5 h-5 text-emerald-600" />Alışlar</h2>
            <button onClick={() => setShowPurchaseModal(true)} className="text-xs bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg hover:bg-emerald-100 font-semibold">+ Yeni alış</button>
          </div>
          <div className="max-h-[300px] overflow-auto border border-ui-line rounded-xl">
            <table className="w-full text-xs md:text-sm">
              <thead className="bg-slate-50 sticky top-0"><tr><th className="p-2">Tarix</th><th>Məhsul</th><th>Miqdar</th><th>Maya</th><th>Cəmi</th></tr></thead>
              <tbody>
                {finance.purchases.map(p => {
                  const product = safeProducts.find(x => x.id === p.productId);
                  return (
                    <tr key={p.id} className="border-b hover:bg-emerald-50/40">
                      <td className="p-2">{new Date(p.date).toLocaleDateString('az-AZ')}</td>
                      <td className="p-2">{product?.name || 'Naməlum'}</td>
                      <td className="p-2">{p.qty}</td>
                      <td className="p-2">{formatCurrency(p.unitCost)}</td>
                      <td className="p-2 text-emerald-700 font-semibold">{formatCurrency(p.qty * p.unitCost)}</td>
                    </tr>
                  );
                })}
                {finance.purchases.length === 0 && <tr><td colSpan={5} className="px-3 py-4 text-center text-xs text-slate-500">Hələ alış əlavə edilməyib.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="p-5 border border-ui-line rounded-ui bg-ui-surface shadow-ui">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2"><CreditCard className="w-5 h-5 text-emerald-600" />Ödənişlər</h2>
            <button onClick={() => setShowPaymentModal(true)} className="text-xs bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg hover:bg-emerald-100 font-semibold">+ Yeni ödəniş</button>
          </div>
          <div className="max-h-[300px] overflow-auto border border-ui-line rounded-xl">
            <table className="w-full text-xs md:text-sm">
              <thead className="bg-slate-50 sticky top-0"><tr><th className="p-2">Tarix</th><th>Tədarükçi</th><th>Hesab</th><th>Məbləğ</th></tr></thead>
              <tbody>
                {finance.payments.map(p => {
                  const supplier = finance.suppliers.find(s => s.id === p.supplierId);
                  const account = finance.accounts.find(a => a.id === p.accountId);
                  return (
                    <tr key={p.id} className="border-b hover:bg-emerald-50/40">
                      <td className="p-2">{new Date(p.date).toLocaleDateString('az-AZ')}</td>
                      <td className="p-2">{supplier?.name || 'Naməlum'}</td>
                      <td className="p-2">{account?.name || 'Naməlum'}</td>
                      <td className="p-2 text-emerald-700 font-semibold">{formatCurrency(p.amount)}</td>
                    </tr>
                  );
                })}
                {finance.payments.length === 0 && <tr><td colSpan={4} className="px-3 py-4 text-center text-xs text-slate-500">Hələ ödəniş əlavə edilməyib.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {!showSupplierModal && !showAccountModal && !showPurchaseModal && !showPaymentModal && financeActionError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-900">{financeActionError}</p>}
      {/* BUDGET EDITOR MODAL */}
      {budgetEditor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-ui border border-ui-line bg-ui-surface p-6 shadow-2xl m-4">
            <h2 className="text-xl font-bold text-slate-900 mb-1">Aylıq büdcə</h2>
            <p className="text-xs text-slate-500 mb-4">{currentMonthLabel} · hədəf dəyərlər ₼ ilə</p>
            <div className="space-y-3">
              <Input label="Gəlir hədəfi (₼)" type="number" value={budgetEditor.incomeTarget} onChange={(val: string) => setBudgetEditor({ ...budgetEditor, incomeTarget: val })} />
              <Input label="Xərc hədəfi (₼)" type="number" value={budgetEditor.expenseTarget} onChange={(val: string) => setBudgetEditor({ ...budgetEditor, expenseTarget: val })} />
              <Input label="Mənfəət hədəfi (₼)" type="number" value={budgetEditor.profitTarget} onChange={(val: string) => setBudgetEditor({ ...budgetEditor, profitTarget: val })} />
            </div>
            <div className="flex justify-end gap-3 mt-4">
              {financeActionError && <p role="alert" className="text-sm text-rose-700">{financeActionError}</p>}
              <button type="button" onClick={() => { setBudgetEditor(null); setFinanceActionError(''); }} className="px-4 py-2 rounded-xl border border-ui-line text-slate-700 hover:bg-slate-50">Ləğv et</button>
              <button type="button" onClick={saveBudget} className="px-4 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">Yadda saxla</button>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      {showSupplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-ui border border-ui-line bg-ui-surface p-6 shadow-2xl m-4">
            <h2 className="text-xl font-bold text-slate-900 mb-4">{editingSupplier ? "Tədarükçünü redaktə et" : "Yeni tədarükçü"}</h2>
            <div className="space-y-3">
              <Input label="Ad" value={supplierForm.name} onChange={(val: string) => setSupplierForm({ ...supplierForm, name: val })} />
              <Input label="Telefon" value={supplierForm.phone} onChange={(val: string) => setSupplierForm({ ...supplierForm, phone: val })} />
              <Input label="Email" value={supplierForm.email} onChange={(val: string) => setSupplierForm({ ...supplierForm, email: val })} />
              <Input label="Ünvan" value={supplierForm.address} onChange={(val: string) => setSupplierForm({ ...supplierForm, address: val })} />
              <Input label="Ödəniş müddəti (gün)" type="number" value={supplierForm.paymentTermDays} onChange={(val: string) => setSupplierForm({ ...supplierForm, paymentTermDays: Number(val) })} />
              <Input label="Qeyd" value={supplierForm.note} onChange={(val: string) => setSupplierForm({ ...supplierForm, note: val })} />
            </div>
            <div className="flex justify-end gap-3 mt-4">
              {financeActionError && <p role="alert" className="text-sm text-rose-700">{financeActionError}</p>}
              <button disabled={Boolean(financeAction)} onClick={() => { setFinanceActionError(""); setShowSupplierModal(false); }} className="px-4 py-2 rounded-xl border border-ui-line text-slate-700 hover:bg-slate-50">Ləğv et</button>
              <button disabled={Boolean(financeAction)} onClick={() => void addSupplier()} className="px-4 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">Yarat</button>
            </div>
          </div>
        </div>
      )}

      {showAccountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-ui border border-ui-line bg-ui-surface p-6 shadow-2xl m-4">
            <h2 className="text-xl font-bold text-slate-900 mb-4">Yeni Hesab</h2>
            <div className="space-y-3">
              <Input label="Ad" value={accountForm.name} onChange={(val: string) => setAccountForm({ ...accountForm, name: val })} />
              <FinanceSelect label="Növ" value={accountForm.type} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setAccountForm({ ...accountForm, type: e.target.value as AccountType })}>
                <option value="cash">Nağd</option>
                <option value="bank">Bank</option>
                <option value="pos">POS</option>
                <option value="wallet">Cüzdan</option>
              </FinanceSelect>
            </div>
            <div className="flex justify-end gap-3 mt-4">
              {financeActionError && <p role="alert" className="text-sm text-rose-700">{financeActionError}</p>}
              <button disabled={Boolean(financeAction)} onClick={() => { setFinanceActionError(""); setShowAccountModal(false); }} className="px-4 py-2 rounded-xl border border-ui-line text-slate-700 hover:bg-slate-50">Ləğv et</button>
              <button disabled={Boolean(financeAction)} onClick={() => void addAccount()} className="px-4 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">Yarat</button>
            </div>
          </div>
        </div>
      )}

      {showPurchaseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-ui border border-ui-line bg-ui-surface p-6 shadow-2xl m-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold text-slate-900 mb-4">Yeni Alış</h2>
            <div className="space-y-3">
              <Input label="Tarix" type="date" value={purchaseForm.date} onChange={(val: string) => setPurchaseForm({ ...purchaseForm, date: val })} />
              <FinanceSelect label="Tədarükçi" value={purchaseForm.supplierId} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setPurchaseForm({ ...purchaseForm, supplierId: e.target.value })}>
                <option value="">Seçin</option>
                {finance.suppliers.filter(s => s.isActive !== false).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </FinanceSelect>
              <FinanceSelect label="Məhsul" value={purchaseForm.productId} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setPurchaseForm({ ...purchaseForm, productId: e.target.value, variantId: "" })}>
                <option value="">Seçin</option>
                {safeProducts.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </FinanceSelect>
              <FinanceSelect label="Variant" value={purchaseForm.variantId} onChange={e => setPurchaseForm({ ...purchaseForm, variantId: e.target.value })}>
                <option value="">Seçin</option>
                {safeProducts.find(product => product.id === purchaseForm.productId)?.variants?.map(variant => <option key={variant.id} value={variant.id}>{variant.name} · {variant.stock ?? 0} stok · {variant.sku || variant.unit}</option>)}
              </FinanceSelect>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Miqdar" type="number" value={purchaseForm.qty} onChange={(val: string) => setPurchaseForm({ ...purchaseForm, qty: Number(val) || 0 })} />
                <Input label="Maya (₼)" type="number" value={purchaseForm.unitCost} onChange={(val: string) => setPurchaseForm({ ...purchaseForm, unitCost: Number(val) || 0 })} />
              </div>
              <FinanceSelect label="Hesab" value={purchaseForm.accountId} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setPurchaseForm({ ...purchaseForm, accountId: e.target.value })}>
                <option value="">Seçin</option>
                {finance.accounts.filter(account => account.currency === 'AZN').map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </FinanceSelect>
              <Input label="Dərhal ödənilən (₼)" type="number" value={purchaseForm.paid} onChange={(val: string) => setPurchaseForm({ ...purchaseForm, paid: Number(val) || 0 })} />
              <Input label="Qeyd" value={purchaseForm.note} onChange={(val: string) => setPurchaseForm({ ...purchaseForm, note: val })} />
            </div>
            <div className="flex justify-end gap-3 mt-4">
              {financeActionError && <p role="alert" className="text-sm text-rose-700">{financeActionError}</p>}
              <button disabled={Boolean(financeAction)} onClick={() => { setFinanceActionError(""); setShowPurchaseModal(false); }} className="px-4 py-2 rounded-xl border border-ui-line text-slate-700 hover:bg-slate-50">Ləğv et</button>
              <button disabled={Boolean(financeAction)} onClick={() => void addPurchase()} className="px-4 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">Yarat</button>
            </div>
          </div>
        </div>
      )}

      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-ui border border-ui-line bg-ui-surface p-6 shadow-2xl m-4">
            <h2 className="text-xl font-bold text-slate-900 mb-4">Yeni Ödəniş</h2>
            <div className="space-y-3">
              <Input label="Tarix" type="date" value={paymentForm.date} onChange={(val: string) => setPaymentForm({ ...paymentForm, date: val })} />
              <FinanceSelect label="Tədarükçi" value={paymentForm.supplierId} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setPaymentForm({ ...paymentForm, supplierId: e.target.value })}>
                <option value="">Seçin</option>
                {finance.suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </FinanceSelect>
              <FinanceSelect label="Hesab" value={paymentForm.accountId} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setPaymentForm({ ...paymentForm, accountId: e.target.value })}>
                <option value="">Seçin</option>
                {finance.accounts.filter(account => account.currency === 'AZN').map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </FinanceSelect>
              <Input label="Məbləğ (₼)" type="number" value={paymentForm.amount} onChange={(val: string) => setPaymentForm({ ...paymentForm, amount: Number(val) || 0 })} />
              <Input label="Qeyd" value={paymentForm.note} onChange={(val: string) => setPaymentForm({ ...paymentForm, note: val })} />
            </div>
            <div className="flex justify-end gap-3 mt-4">
              {financeActionError && <p role="alert" className="text-sm text-rose-700">{financeActionError}</p>}
              <button disabled={Boolean(financeAction)} onClick={() => { setFinanceActionError(""); setShowPaymentModal(false); }} className="px-4 py-2 rounded-xl border border-ui-line text-slate-700 hover:bg-slate-50">Ləğv et</button>
              <button disabled={Boolean(financeAction)} onClick={() => void addPayment()} className="px-4 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">Yarat</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}