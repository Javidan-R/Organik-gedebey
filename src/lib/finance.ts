'use client'
import { logger } from '@/lib/logger'
import { adminRequest } from '@/lib/fetch-admin';
import { financeCollection, financeEntity, supplierContract, accountContract, expenseContract, purchaseContract, paymentContract } from '@/lib/commerce/finance-contracts';
import { create } from 'zustand'
import type {
  Supplier, Account, Expense, Purchase, Payment, AP,
} from '@/types/finance'

type FinanceState = {
  suppliers: Supplier[]
  accounts: Account[]
  expenses: Expense[]
  purchases: Purchase[]
  payments: Payment[]      // supplier-ə ödənişlər (AP↓)
  isLoading: boolean;
  error: string | null;

  // Fetch data from API
  fetchSuppliers: () => Promise<void>;
  fetchAccounts: () => Promise<void>;
  fetchPurchases: () => Promise<void>;
  fetchPayments: () => Promise<void>;
  fetchOverview: () => Promise<void>;

  // CRUD - Suppliers
  addSupplier: (s: Omit<Supplier,'id'>) => Promise<Supplier>
  updateSupplier: (s: Supplier) => Promise<void>

  // CRUD - Accounts
  addAccount: (a: Omit<Account,'id'|'balance'>) => Promise<Account>
  updateAccount: (a: Account) => Promise<void>

  // Ops
  addExpense: (e: Omit<Expense,'id'>) => Promise<Expense>
  addPurchase: (p: Omit<Purchase,'id'>) => Promise<Purchase>;
  addPayment: (p: Omit<Payment,'id'>) => Promise<Payment>

  // Derived
  apSnapshot: () => AP[]           // borclar (supplier-lər üzrə)
  cashBalances: () => Account[]    // cari balanslar
}

let overviewRequest: Promise<void> | undefined;

export const useFinance = create<FinanceState>()((set, get) => ({
  suppliers: [],
  accounts: [],
  expenses: [],
  purchases: [],
  payments: [],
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
      set(st => ({ purchases: [purchase, ...st.purchases] }));
      await get().fetchAccounts();
      return purchase;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to add purchase' });
      throw error;
    }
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

  // DERIVED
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
}))
