import { browserUuid } from '@/lib/browser-uuid';

const storageKey = 'yaylaq-checkout-attempt';
const lifetime = 24 * 60 * 60 * 1000;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type CheckoutAttempt = { id: string; fingerprint: string; account: string };
type PendingAttempt = { id: string; account: string; digest: string; cartDigest: string; submittedAt: number };

export async function checkoutDigest(value: string) {
  if (!globalThis.crypto?.subtle) return null;
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}

export function readPendingCheckout(account: string, storage: Storage = sessionStorage, now = Date.now()): PendingAttempt | null {
  try {
    const record = JSON.parse(storage.getItem(storageKey) ?? 'null') as PendingAttempt | null;
    if (!record || record.account !== account || !uuid.test(record.id) || !/^[a-f0-9]{64}$/.test(record.digest)
      || !/^[a-f0-9]{64}$/.test(record.cartDigest) || !Number.isFinite(record.submittedAt) || now - record.submittedAt > lifetime) return null;
    return record;
  } catch { return null; }
}

export async function resolveCheckoutAttempt(account: string, fingerprint: string, previous: CheckoutAttempt | null): Promise<CheckoutAttempt> {
  if (previous?.fingerprint === fingerprint && previous.account === account) return previous;
  const digest = await checkoutDigest(fingerprint);
  let pending: PendingAttempt | null = null;
  try { pending = readPendingCheckout(account); } catch { /* Storage unavailable. */ }
  return { fingerprint, account, id: digest && pending?.digest === digest ? pending.id : browserUuid() };
}

export async function markCheckoutSubmitted(account: string, attempt: CheckoutAttempt, cartIdentity: string) {
  try {
    const [digest, cartDigest] = await Promise.all([checkoutDigest(attempt.fingerprint), checkoutDigest(cartIdentity)]);
    if (digest && cartDigest) {
      const record: PendingAttempt = { id: attempt.id, account, digest, cartDigest, submittedAt: Date.now() };
      sessionStorage.setItem(storageKey, JSON.stringify(record));
    }
  } catch { /* In-memory idempotency still works when storage is unavailable. */ }
}

export function clearCheckoutAttempt(account: string, id: string) {
  try {
    if (readPendingCheckout(account)?.id === id) sessionStorage.removeItem(storageKey);
  } catch { /* Optional storage. */ }
}

export function checkoutCartIdentity(cart: readonly { productId: string; variantId?: string | null; qty: number }[],
  baskets: readonly { basketId: string; variantId: string; quantity: number }[]) {
  return JSON.stringify([
    cart.map(item => [item.productId, item.variantId ?? null, item.qty]).sort(),
    baskets.map(item => [item.basketId, item.variantId, item.quantity]).sort(),
  ]);
}
