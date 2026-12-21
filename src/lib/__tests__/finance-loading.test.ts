import { adminRequest } from '@/lib/fetch-admin';
import { useFinance } from '@/lib/finance';

jest.mock('@/lib/fetch-admin', () => ({ adminRequest: jest.fn() }));
jest.mock('nanoid', () => ({ nanoid: () => 'finance-fixture' }));
jest.mock('@/lib/store', () => ({ useApp: { getState: jest.fn() } }));

test('concurrent overview mounts share four reads and leave expense paging to the expense query', async () => {
  const request = jest.mocked(adminRequest);
  request.mockImplementation(async url => {
    const collection = url.split('/').at(-1)!;
    return Response.json({ [collection]: [] });
  });

  const { fetchOverview } = useFinance.getState();
  const first = fetchOverview();
  const concurrent = fetchOverview();
  expect(concurrent).toBe(first);
  await first;

  expect(request.mock.calls.map(([url]) => url).sort()).toEqual([
    '/api/admin/finance/accounts',
    '/api/admin/finance/payments',
    '/api/admin/finance/purchases',
    '/api/admin/finance/suppliers',
  ]);

  await fetchOverview();
  expect(request).toHaveBeenCalledTimes(8);
});
