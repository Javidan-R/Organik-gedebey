'use client'
import { logger } from '@/lib/logger'
import { adminRequest } from '@/lib/fetch-admin';
import { financeCollection, financeEntity, supplierContract, accountContract, expenseContract, purchaseContract, paymentContract } from '@/lib/commerce/finance-contracts';
import { create } from 'zustand'
import { nanoid } from 'nanoid'
import { addDays, parseISO, differenceInDays } from 'date-fns'
import type {
  Supplier, Account, Expense, Purchase, Payment, ARPayment, LedgerEntry, AP, AR, Money,
  Batch,
  ValuationMode
} from '@/types/finance'
import { useApp } from '@/lib/store' // sifarişlər və məhsullar üçün
 
type FinanceState = {
  suppliers: Supplier[]
  accounts: Account[]
  expenses: Expense[]
  purchases: Purchase[]
  payments: Payment[]      // supplier-ə ödənişlər (AP↓)
  arPayments: ARPayment[]  // müştəridən daxil olan (AR↓)
  ledger: LedgerEntry[]    // hesablara daxıl/çıxışların jurnalı
  batches: Batch[];
  valuation: ValuationMode;
  isLoading: boolean;
  error: string | null;

  // Fetch data from API
  fetchSuppliers: () => Promise<void>;
  fetchAccounts: () => Promise<void>;
  fetchExpenses: () => Promise<void>;
  fetchPurchases: () => Promise<void>;
  fetchPayments: () => Promise<void>;
  fetchOverview: () => Promise<void>;
  
  // CRUD - Suppliers
  addSupplier: (s: Omit<Supplier,'id'>) => Promise<Supplier>
  updateSupplier: (s: Supplier) => Promise<void>
  removeSupplier: (id: string) => Promise<void>

  // CRUD - Accounts
  addAccount: (a: Omit<Account,'id'|'balance'>) => Promise<Account>
  updateAccount: (a: Account) => Promise<void>
  removeAccount: (id: string) => Promise<void>

  // Ops
  addExpense: (e: Omit<Expense,'id'>) => Promise<Expense>
  setValuation: (m: ValuationMode) => void;
  addPurchase: (p: Omit<Purchase,'id'>) => Promise<Purchase>;
  // Bu funksiya sifariş zamanı çağırılmalı, COGS hesablanmalı və inventar partiyalarını azaltmalıdır.
  consumeForSale: (items: { productId: string; variantId: string; qty: number }[]) => { totalCost: number; perItemCost: number[] };
  addPayment: (p: Omit<Payment,'id'>) => Promise<Payment>
  addARPayment: (p: Omit<ARPayment,'id'>) => ARPayment

  removeExpense: (id: string) => Promise<void>
  removePurchase: (id: string) => Promise<void>
  removePayment: (id: string) => Promise<void>
  removeARPayment: (id: string) => void

  // Derived
  totalExpenses: () => Money
  totalCOGS: () => Money // İndi satılmış malların mayasını hesablayacaq
  apSnapshot: () => AP[]           // borclar (supplier-lər üzrə)
  apAging: (todayISO?: string) => { current: AP[]; overdue: AP[]; agingBuckets: { '0-7': Money; '8-30': Money; '31-60': Money; '60+': Money } }
  arSnapshot: () => AR[]           // müştəri borcları (əgər order-lərdə "system" kanalında post-paid varsa)
  cashBalances: () => Account[]    // cari balanslar
  profitQuick: () => { revenue: Money; cogs: Money; expense: Money; profit: Money; marginPct: number }
}

const seedAccounts: Account[] = [
  { id: 'acc-cash',  name: 'Kassa', type: 'cash',  currency: 'AZN', balance: 0 },
  { id: 'acc-bank1', name: 'Bank - Kapital', type: 'bank', currency: 'AZN', balance: 0 },
  { id: 'acc-pos1',  name: 'POS - ABB', type: 'pos', currency: 'AZN', balance: 0 },
]

let overviewRequest: Promise<void> | undefined;

export const useFinance = create<FinanceState>()((set, get) => ({
  suppliers: [],
  accounts: [],
  expenses: [],
  purchases: [],
  payments: [],
  arPayments: [],
  ledger: [],
  batches: [],
  valuation: 'fifo' as ValuationMode,
  isLoading: false,
  error: null,

  // Fetch data from API
  fetchSuppliers: async () => {
    try {
      set({ isLoading: true, error: null });
      const res = await adminRequest('/api/admin/finance/suppliers', { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error('Failed to fetch suppliers');
      const data = await res.json();
      set({ suppliers: financeCollection(data, 'suppliers', supplierContract), isLoading: false });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to fetch suppliers', isLoading: false });
    }
  },

  fetchAccounts: async () => {
    try {
      set({ isLoading: true, error: null });
      const res = await adminRequest('/api/admin/finance/accounts', { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error('Failed to fetch accounts');
      const data = await res.json();
      set({ accounts: financeCollection(data, 'accounts', accountContract), isLoading: false });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to fetch accounts', isLoading: false });
    }
  },

  fetchExpenses: async () => {
    try {
      set({ isLoading: true, error: null });
      const res = await adminRequest('/api/admin/finance/expenses?limit=100&includeTotals=false');
      if (!res.ok) throw new Error('Xərclər yüklənmədi.');
      const data = await res.json();
      set({ expenses: financeCollection(data, 'expenses', expenseContract), isLoading: false });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to fetch expenses', isLoading: false });
    }
  },

  fetchPurchases: async () => {
    try {
      set({ isLoading: true, error: null });
      const res = await adminRequest('/api/admin/finance/purchases', { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error('Failed to fetch purchases');
      const data = await res.json();
      set({ purchases: financeCollection(data, 'purchases', purchaseContract), isLoading: false });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to fetch purchases', isLoading: false });
    }
  },

  fetchPayments: async () => {
    try {
      set({ isLoading: true, error: null });
      const res = await adminRequest('/api/admin/finance/payments', { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error('Failed to fetch payments');
      const data = await res.json();
      set({ payments: financeCollection(data, 'payments', paymentContract), isLoading: false });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to fetch payments', isLoading: false });
    }
  },

  fetchOverview: () => {
    if (overviewRequest) return overviewRequest;
    const { fetchSuppliers, fetchAccounts, fetchPurchases, fetchPayments } = get();
    overviewRequest = Promise.all([fetchSuppliers(), fetchAccounts(), fetchPurchases(), fetchPayments()])
      .then(() => undefined)
      .finally(() => { overviewRequest = undefined; });
    return overviewRequest;
  },

  // SUPPLIERS
  addSupplier: async (s) => {
    try {
      const res = await adminRequest('/api/admin/finance/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(s),
      });
      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        throw new Error(problem?.error || 'Maliyyə əməliyyatı saxlanmadı.');
      }
      const supplier = financeEntity(await res.json(), 'supplier', supplierContract);
      set(st => ({ suppliers: [supplier, ...st.suppliers] }));
      return supplier;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to add supplier' });
      throw error;
    }
  },
  updateSupplier: async (s) => {
    try {
      const res = await adminRequest(`/api/admin/finance/suppliers/${s.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(s),
      });
      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        throw new Error(problem?.error || 'Tədarükçü yenilənmədi.');
      }
      const supplier = financeEntity(await res.json(), 'supplier', supplierContract);
      set(st => ({ suppliers: st.suppliers.map(x => x.id === s.id ? supplier : x) }));
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to update supplier' });
      throw error;
    }
  },
  removeSupplier: async (id) => {
    try {
      const res = await adminRequest(`/api/admin/finance/suppliers/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to remove supplier');
      set(st => ({ suppliers: st.suppliers.map(x => x.id === id ? { ...x, isActive: false } : x) }));
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to remove supplier' });
      throw error;
    }
  },

  // ACCOUNTS
  addAccount: async (a) => {
    try {
      const res = await adminRequest('/api/admin/finance/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(a),
      });
      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        throw new Error(problem?.error || 'Maliyyə əməliyyatı saxlanmadı.');
      }
      const account = financeEntity(await res.json(), 'account', accountContract);
      set(st => ({ accounts: [account, ...st.accounts] }));
      return account;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to add account' });
      throw error;
    }
  },
  updateAccount: async (a) => {
    try {
      const res = await adminRequest(`/api/admin/finance/accounts/${a.id}`, {
        method: 'PATCH',
        body: { name: a.name, type: a.type, currency: a.currency },
      });
      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        throw new Error(problem?.error || 'Hesab yenilənmədi');
      }
      const saved = financeEntity(await res.json(), 'account', accountContract);
      set(st => ({ accounts: st.accounts.map(account => account.id === saved.id ? saved : account) }));
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to update account' });
      throw error;
    }
  },
  removeAccount: async (id) => {
    try {
      const res = await adminRequest(`/api/admin/finance/accounts/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to remove account');
      set(st => ({ accounts: st.accounts.filter(a => a.id !== id) }));
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to remove account' });
      throw error;
    }
  },

  // EXPENSE
  addExpense: async (e) => {
    try {
      const res = await adminRequest('/api/admin/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...e, amount: e.amount.toFixed(2) }),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => null);
        throw new Error(error?.details?.[0]?.message || error?.error || 'Xərc saxlanmadı.');
      }
      const expense = financeEntity(await res.json(), 'expense', expenseContract);
      set(st => ({ expenses: [expense, ...st.expenses] }));
      return expense;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to add expense' });
      throw error;
    }
  },

  setValuation: (m) => set({ valuation: m }),

  // PURCHASE (COGS + optional immediate payment)
  addPurchase: async (p) => {
    try {
      const res = await adminRequest('/api/admin/finance/purchases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        throw new Error(problem?.error || 'Maliyyə əməliyyatı saxlanmadı.');
      }
      const purchase = financeEntity(await res.json(), 'purchase', purchaseContract);
      
      const newBatch: Batch = {
        id: purchase.id,
        productId: p.productId,
        variantId: p.variantId || '',
        date: p.date,
        qty: p.qty,
        unitCost: p.unitCost,
      }

      set(st => ({
        purchases: [purchase, ...st.purchases],
        batches: [...st.batches, newBatch],
      }));
      await get().fetchAccounts();
      return purchase;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to add purchase' });
      throw error;
    }
  },

  // FIFO COGS HESABLAMA VƏ İNVENTAR İSTEHLAKI
  consumeForSale: (items) => {
    const state = get()
    // Partiyaların kopyasını götürürük, çünki onları dəyişdirəcəyik
    const currentBatches = state.batches.map(batch => ({ ...batch }))
    // Pul üçün sent əsaslı yığım — float drift-in qarşısı
    let totalCostCents = 0
    const perItemCost: number[] = []

    // FIFO: Ən köhnə partiyalar ilk gedir
    currentBatches.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

    const consumptionRequests = items.map(item => ({ ...item, remainingQty: item.qty }))

    for (const req of consumptionRequests) {
      let costForThisItemCents = 0
      let consumedQty = 0
      let remainingToConsume = req.qty

      // Ən köhnə partiyalardan istehlak edirik
      for (let i = 0; i < currentBatches.length && remainingToConsume > 0; i++) {
        const batch = currentBatches[i]

        // Yalnız uyğun məhsul/variant partiyalarından
        if (batch.productId === req.productId && (req.variantId ? batch.variantId === req.variantId : true)) {
          const qtyToTake = Math.min(remainingToConsume, batch.qty)

          if (qtyToTake > 0) {
            // Maya dəyərini hesablayırıq (sent əsaslı)
            costForThisItemCents += Math.round(qtyToTake * batch.unitCost * 100)
            consumedQty += qtyToTake
            remainingToConsume -= qtyToTake

            // Partiya miqdarını azaldırıq (lokal kopyada)
            batch.qty -= qtyToTake
          }
        }
      }

      if (remainingToConsume > 0) {
        // Stok çatışmazlığı xəbərdarlığı
        logger.warn(`COGS Warning: Insufficient batch stock for ${req.productId}/${req.variantId}. Required: ${req.qty}, Consumed: ${consumedQty}`)
        // Çatışmayan hissə üçün ən yaxşı təxmin (orta maya) istifadə edirik
        if (consumedQty > 0) {
            const avgCostCents = costForThisItemCents / consumedQty;
            costForThisItemCents += Math.round(remainingToConsume * avgCostCents);
        }
      }

      totalCostCents += costForThisItemCents
      // Vahid maya dəyərini (OrderItem-ə yazılacaq) hesablayırıf
      perItemCost.push(+((costForThisItemCents / 100) / (req.qty || 1)).toFixed(4))
    }

    // Yalnız qalığı olan partiyaları saxlayaq
    const updatedBatches = currentBatches.filter(b => b.qty > 0)
    set({ batches: updatedBatches })

    return { totalCost: +(totalCostCents / 100).toFixed(2), perItemCost }
  },

  // SUPPLIER PAYMENT (AP ↓)
  addPayment: async (p) => {
    try {
      const res = await adminRequest('/api/admin/finance/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        throw new Error(problem?.error || 'Maliyyə əməliyyatı saxlanmadı.');
      }
      const payment = financeEntity(await res.json(), 'payment', paymentContract);
      set(st => ({ payments: [payment, ...st.payments] }));
      await get().fetchAccounts();
      return payment;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to add payment' });
      throw error;
    }
  },

  // CUSTOMER IN PAYMENT (AR ↓)
  addARPayment: (p) => {
    const rec: ARPayment = { id: nanoid(), ...p }
    set(st => ({
      arPayments: [rec, ...st.arPayments],
      ledger: [
        { id: nanoid(), date: p.date, accountId: p.accountId, type:'in', amount: p.amount, ref:{kind:'arpayment', id: rec.id}, memo:`Customer in` },
        ...st.ledger
      ]
    }))
    return rec
  },

  // REMOVES (simple)
  removeExpense: async (id) => {
    try {
      const res = await adminRequest(`/api/admin/finance/expenses/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to remove expense');
      set(st => ({ expenses: st.expenses.filter(x => x.id !== id) }));
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to remove expense' });
      throw error;
    }
  },
  removePurchase: async (id) => {
    try {
      const res = await adminRequest(`/api/admin/finance/purchases/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to remove purchase');
      set(st => ({
        purchases: st.purchases.filter(x => x.id !== id),
        batches: st.batches.filter(b => b.id !== id),
      }));
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to remove purchase' });
      throw error;
    }
  },
  removePayment: async (id) => {
    try {
      const res = await adminRequest(`/api/admin/finance/payments/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to remove payment');
      set(st => ({ payments: st.payments.filter(x => x.id !== id) }));
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to remove payment' });
      throw error;
    }
  },
  removeARPayment:(id) => set(st => ({ arPayments: st.arPayments.filter(x => x.id !== id), ledger: st.ledger.filter(l => l.ref?.id !== id)})),

  // DERIVED
  totalExpenses: () => get().expenses.reduce((s, e) => s + e.amount, 0),

  // totalCOGS – Satılmış malların maya dəyəri (Orders-dən)
  totalCOGS: () => {
    const { orders } = useApp.getState()
    const cogsCents = orders.reduce((s, o) =>
        s + o.items.reduce((x, it) => x + Math.round((Number(it.costAtOrder) || 0) * 100) * it.qty, 0),
        0
    )
    return +(cogsCents / 100).toFixed(2)
  },

  // Cash Balances – Balansları API-dən gələn account-lardan hesabla
  cashBalances: () => {
    return get().accounts
  },

  // AP – borclar: alışların (COGS) ödənməmiş qalığı
  apSnapshot: () => {
    const { purchases, payments } = get()
    const bySup = new Map<string, number>()
    // accrual – total purchases
    for (const p of purchases) {
      const total = p.qty * p.unitCost
      const upfront = p.paid || 0
      const due = Math.max(0, total - upfront)
      bySup.set(p.supplierId, (bySup.get(p.supplierId)||0) + due)
    }
    // direct payments lower AP
    for (const pay of payments) {
      bySup.set(pay.supplierId, (bySup.get(pay.supplierId)||0) - pay.amount)
    }
    return Array.from(bySup.entries())
      .map(([supplierId, amount]) => ({ supplierId, amount: +amount.toFixed(2) }))
      .filter(x => Math.abs(x.amount) > 0.001)
  },

  // AP aging: supplier term-lərinə görə gecikmə
  apAging: (todayISO) => {
    const today = todayISO ? parseISO(todayISO) : new Date()
    const snap = get().apSnapshot()
    const buckets = { '0-7':0, '8-30':0, '31-60':0, '60+':0 } as { [k:string]: Money }
    const { purchases, suppliers } = get()

    const current: AP[] = []
    const overdue: AP[] = []

    for (const row of snap) {
      const sup = suppliers.find(s => s.id === row.supplierId)
      const term = sup?.paymentTermDays ?? 7
      // ən son alış tarixi (sadə yanaşma)
      const lastPurchase = purchases.filter(p => p.supplierId === row.supplierId).sort((a,b)=>a.date.localeCompare(b.date)).at(-1)
      if (!lastPurchase) continue
      const dueDate = addDays(parseISO(lastPurchase.date), term)
      const days = differenceInDays(today, dueDate)
      if (days <= 0) {
        current.push(row)
      } else {
        overdue.push(row)
        if (days <= 7) buckets['0-7'] += row.amount
        else if (days <= 30) buckets['8-30'] += row.amount
        else if (days <= 60) buckets['31-60'] += row.amount
        else buckets['60+'] += row.amount
      }
    }
    return { current, overdue, agingBuckets: {
      '0-7': +buckets['0-7'].toFixed(2),
      '8-30': +buckets['8-30'].toFixed(2),
      '31-60': +buckets['31-60'].toFixed(2),
      '60+': +buckets['60+'].toFixed(2),
    }}
  },

  // AR snapshot – əgər order-lərdə post-paid istifadə edirsənsə (opsional)
  arSnapshot: () => {
    // demo: sistem sifarişləri hamısı pre-paid sayılsın (0)
    // istəsən order modelinə "paidAt" və "paidAmount" əlavə edib, buradan AR hesablayarsan.
    return []
  },

  profitQuick: () => {
    // revenue – sifarişlərdən (sent əsaslı)
    const { orders } = useApp.getState()
    const revenueCents = orders.reduce((s,o)=> s + o.items.reduce((x,it)=> x + Math.round(Number(it.priceAtOrder)*100)*it.qty, 0), 0)
    const revenue = revenueCents / 100

    // YENİLƏNDİ: totalCOGS-dən istifadə edilir
    const cogs = get().totalCOGS()

    const expense = get().totalExpenses()
    const profitCents = Math.round(revenueCents - Math.round(cogs*100) - Math.round(expense*100))
    const profit = +(profitCents / 100).toFixed(2)
    const marginPct = revenue > 0 ? +( (profit / revenue) * 100 ).toFixed(2) : 0
    return { revenue:+revenue.toFixed(2), cogs:+cogs.toFixed(2), expense:+expense.toFixed(2), profit, marginPct }
  },
}))
