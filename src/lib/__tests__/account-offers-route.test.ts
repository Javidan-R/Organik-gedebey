import { NextRequest } from 'next/server';
import { GET } from '@/app/api/account/offers/route';
import { AuthError, requireCustomerAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import { getPublicCatalog } from '@/lib/data/catalog';

jest.mock('@/lib/auth', () => ({
  AuthError: class AuthError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  },
  requireCustomerAuth: jest.fn(),
}));
jest.mock('@/lib/db', () => ({ db: { select: jest.fn() } }));
jest.mock('@/lib/data/catalog', () => ({ getPublicCatalog: jest.fn() }));

test('account offers reject a guest before querying products or customer records', async () => {
  jest.mocked(requireCustomerAuth).mockRejectedValueOnce(new AuthError('Giriş tələb olunur', 401));

  const response = await GET(new NextRequest('https://yaylaq.az/api/account/offers'));

  expect(response.status).toBe(401);
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  expect(db.select).not.toHaveBeenCalled();
  expect(getPublicCatalog).not.toHaveBeenCalled();
});
