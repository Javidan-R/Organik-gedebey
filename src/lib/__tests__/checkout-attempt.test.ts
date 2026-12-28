/** @jest-environment jsdom */
import { webcrypto } from 'node:crypto';
import { TextEncoder } from 'node:util';
import { checkoutCartIdentity, clearCheckoutAttempt, markCheckoutSubmitted, readPendingCheckout, resolveCheckoutAttempt } from '@/lib/commerce/checkout-attempt';

test('same checkout survives reload without storing customer details or crossing accounts', async () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  const oldEncoder = Object.getOwnPropertyDescriptor(globalThis, 'TextEncoder');
  Object.defineProperty(globalThis, 'TextEncoder', { configurable: true, value: TextEncoder });
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto });
  sessionStorage.clear();
  try {
    const fingerprint = JSON.stringify({ name: 'Sample Customer', phone: '123456789', address: 'Private address' });
    const cart = checkoutCartIdentity([{ productId: 'p1', variantId: 'v1', qty: 1 }], []);
    const first = await resolveCheckoutAttempt('owner', fingerprint, null);
    await markCheckoutSubmitted('owner', first, cart);
    const retry = await resolveCheckoutAttempt('owner', fingerprint, null);
    expect(retry.id).toBe(first.id);
    expect((await resolveCheckoutAttempt('other', fingerprint, first)).id).not.toBe(first.id);
    expect((await resolveCheckoutAttempt('owner', fingerprint + 'changed', first)).id).not.toBe(first.id);
    const stored = JSON.stringify(Object.values(sessionStorage));
    expect(stored).not.toContain('Private address');
    expect(stored).not.toContain('123456789');
    expect(readPendingCheckout('owner')?.id).toBe(first.id);
    clearCheckoutAttempt('owner', first.id);
    expect(readPendingCheckout('owner')).toBeNull();
  } finally {
    sessionStorage.clear();
    if (old) Object.defineProperty(globalThis, 'crypto', old);
    if (oldEncoder) Object.defineProperty(globalThis, 'TextEncoder', oldEncoder); else Reflect.deleteProperty(globalThis, 'TextEncoder');
  }
});
