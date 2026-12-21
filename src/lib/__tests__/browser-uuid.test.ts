import { webcrypto } from 'node:crypto';
import { browserUuid } from '@/lib/browser-uuid';

test('uses secure random bytes when LAN HTTP has no randomUUID method', () => {
  const cryptoWithoutRandomUuid = { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) };
  const first = browserUuid(cryptoWithoutRandomUuid);
  expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(browserUuid(cryptoWithoutRandomUuid)).not.toBe(first);
});
