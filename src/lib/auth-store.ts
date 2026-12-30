// src/lib/auth-store.ts
// Müştəri tərəfi auth store.
// Şifrə heç vaxt client-da saxlanılmır.
// Bütün əməliyyatlar API route-ları vasitəsilə aparılır.
// Sessiya serverdən yoxlanılır və burada yalnız yaddaşda saxlanılır.

'use client'
 
import { requestJson, RequestError } from '@/lib/api/client'
import { create } from 'zustand'

// ─── Types ───────────────────────────────────────────────────────────────────

export type UserRole = 'CUSTOMER' | 'COURIER' | 'ADMIN' | 'SUPERADMIN' | 'MANAGER'

export type CustomerPreferences = {
  favoriteFruits?: string[]
  favoriteVegetables?: string[]
  dietaryRestrictions?: string[]
  allergies?: string[]
  preferredCategories?: string[]
  shoppingFrequency?: 'daily' | 'weekly' | 'monthly'
  notifications?: {
    orderUpdates: boolean
    promotions: boolean
    newProducts: boolean
    newsletter: boolean
  }
}

export type Address = {
  id: string
  type: 'HOME' | 'WORK' | 'OTHER'
  label: string
  fullAddress?: string
  notes?: string | null
  fullName?: string
  street?: string
  building?: string
  apartment?: string
  city: string
  district?: string
  phone: string
  isDefault: boolean
}

export type AuthUser = {
  firstName: string
  lastName: string
  id: string
  email: string
  name: string
  phone?: string | null
  role: UserRole
  type: 'customer' | 'admin'
  avatarUrl?: string | null
  isEmailVerified?: boolean
  loyaltyPoints?: number
  totalOrders?: number
  totalSpent?: string
  preferences?: CustomerPreferences
  addresses?: Address[]
}

export type SignupData = {
  email: string
  password: string
  firstName: string
  lastName: string
  phone?: string
}

type AuthState = {
  user: AuthUser | null
  loading: boolean
  _hasHydrated: boolean
  _sessionChecked: boolean
  _sessionError: string | null

  // Hydration
  setHasHydrated: (v: boolean) => void

  // Actions
  fetchMe: () => Promise<void>
  login: (email: string, password: string) => Promise<AuthUser>
  signup: (data: SignupData) => Promise<AuthUser>
  logout: () => Promise<void>
  updateProfile: (data: Partial<Pick<AuthUser, 'name' | 'phone' | 'avatarUrl'>>) => void
  updatePreferences: (prefs: Partial<CustomerPreferences>) => void
  addAddress: (address: Omit<Address, 'id'>) => void
  updateAddress: (id: string, address: Partial<Address>) => void
  deleteAddress: (id: string) => void
  forgotPassword: (email: string) => Promise<void>
  resetPassword: (token: string, password: string) => Promise<void>
}

// ─── Store ───────────────────────────────────────────────────────────────────

let sessionRevision = 0
let pendingMe: Promise<void> | undefined
let pendingMeRevision = -1

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  loading: false,
  _hasHydrated: false,
  _sessionChecked: false,
  _sessionError: null,

  setHasHydrated: (v) => set({ _hasHydrated: v }),

  // ── Cari istifadəçini API-dən yüklə ────────────────────────────────────
  fetchMe: () => {
    if (!useAuthStore.getState()._hasHydrated) {
      try { globalThis.localStorage?.removeItem('og-auth') } catch { /* Storage is optional. */ }
    }
    if (pendingMe && pendingMeRevision === sessionRevision) return pendingMe
    const revision = sessionRevision
    pendingMeRevision = revision
    set({ loading: true, _sessionError: null })
    pendingMe = (async () => {
      try {
        const data = await requestJson<{ user: AuthUser | null }>('/api/auth/me/customer?optional=1', { cache: 'no-store' })
        if (revision === sessionRevision) set({ user: data.user ?? null, _sessionError: null })
      } catch (error) {
        if (revision === sessionRevision) {
          if (error instanceof RequestError && [401, 403, 404].includes(error.status)) set({ user: null, _sessionError: null })
          else set({ _sessionError: 'Hesab bağlantısı yoxlanmadı. Yenidən cəhd edin.' })
        }
      } finally {
        if (revision === sessionRevision) set({ loading: false, _hasHydrated: true, _sessionChecked: true })
        if (pendingMeRevision === revision) pendingMe = undefined
      }
    })()
    return pendingMe
  },

  login: async (email, password) => {
    const revision = ++sessionRevision
    set({ loading: true, _sessionError: null })
    try {
      const data = await requestJson<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST', body: { email: email.trim().toLowerCase(), password },
      })
      if (revision === sessionRevision) set({ user: data.user, _hasHydrated: true, _sessionChecked: true })
      return data.user
    } finally {
      if (revision === sessionRevision) set({ loading: false })
    }
  },

  signup: async (signupData) => {
    const revision = ++sessionRevision
    set({ loading: true, _sessionError: null })
    try {
      const data = await requestJson<{ user: AuthUser }>('/api/auth/signup', { method: 'POST', body: signupData })
      if (revision === sessionRevision) set({ user: data.user, _hasHydrated: true, _sessionChecked: true })
      return data.user
    } finally {
      if (revision === sessionRevision) set({ loading: false })
    }
  },

  logout: async () => {
    const revision = ++sessionRevision
    set({ loading: true, _sessionError: null })
    try {
      await requestJson('/api/auth/logout', { method: 'POST' })
      if (revision === sessionRevision) set({ user: null, _hasHydrated: true, _sessionChecked: true })
    } finally {
      if (revision === sessionRevision) set({ loading: false })
    }
  },

  // ── Profil yenilə ──────────────────────────────────────────────────────
  updateProfile: (data) => {
    set((s) => ({ user: s.user ? { ...s.user, ...data } : null }))
  },

  // ── Üstünlüklər ────────────────────────────────────────────────────────
  updatePreferences: (prefs) => {
    set((s) => {
      if (!s.user) return {}
      return {
        user: {
          ...s.user,
          preferences: { ...s.user.preferences, ...prefs },
        },
      }
    })
  },

  // ── Ünvanlar ───────────────────────────────────────────────────────────
  addAddress: (address) => {
    const id = crypto.randomUUID()
    set((s) => {
      if (!s.user) return {}
      const addresses = s.user.addresses ?? []
      const newAddr: Address = { ...address, id }
      return {
        user: {
          ...s.user,
          addresses: address.isDefault
            ? [...addresses.map((a) => ({ ...a, isDefault: false })), newAddr]
            : [...addresses, newAddr],
        },
      }
    })
  },

  updateAddress: (id, address) => {
    set((s) => {
      if (!s.user) return {}
      return {
        user: {
          ...s.user,
          addresses: (s.user.addresses ?? []).map((a) =>
            a.id === id ? { ...a, ...address } : a
          ),
        },
      }
    })
  },

  deleteAddress: (id) => {
    set((s) => {
      if (!s.user) return {}
      return {
        user: {
          ...s.user,
          addresses: (s.user.addresses ?? []).filter((a) => a.id !== id),
        },
      }
    })
  },

  // ── Şifrə bərpası ──────────────────────────────────────────────────────
  forgotPassword: async (email) => {
    await requestJson('/api/auth/forgot-password', { method: 'POST', body: { email } })
  },
  resetPassword: async (token, password) => {
    await requestJson('/api/auth/reset-password', { method: 'POST', body: { token, password } })
  },
}))

// ─── Hooks ───────────────────────────────────────────────────────────────────

export function useAuth() {
  const store = useAuthStore()

  return {
    user: store.user,
    loading: store.loading,
    sessionError: store._sessionError,
    hasHydrated: store._hasHydrated && store._sessionChecked,
    isAuthenticated: !!store.user,
    isAdmin: ['ADMIN', 'SUPERADMIN', 'MANAGER'].includes(store.user?.role ?? ''),
    isCustomer: store.user?.role === 'CUSTOMER',
    isCourier: store.user?.role === 'COURIER',

    fetchMe: store.fetchMe,
    login: store.login,
    signup: store.signup,
    logout: store.logout,
    updateProfile: store.updateProfile,
    updatePreferences: store.updatePreferences,
    addAddress: store.addAddress,
    updateAddress: store.updateAddress,
    deleteAddress: store.deleteAddress,
    forgotPassword: store.forgotPassword,
    resetPassword: store.resetPassword,
  }
}
