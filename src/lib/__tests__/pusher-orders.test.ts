import { NextRequest } from 'next/server';
import { POST } from '@/app/api/pusher/auth/route';
import { requireAuth, requireCustomerAuth } from '@/lib/auth';
import { getServerPusher } from '@/lib/pusher/server';
import { pusherErrorCode, pusherPublicConfig } from '@/lib/pusher/config';
import { expiredPickupAction, orderActionRequirements, bulkOrderEligible } from '@/lib/commerce/admin-order-action';

jest.mock('@/lib/auth', () => ({
  AuthError: class extends Error { status = 401; },
  requireAuth: jest.fn(),
  requireCustomerAuth: jest.fn(),
}));
jest.mock('@/lib/pusher/server', () => ({ getServerPusher: jest.fn() }));

test('Pusher public settings reject malformed keys and report nested protocol errors', () => {
  expect(pusherPublicConfig('---', 'eu')).toBeNull();
  expect(pusherPublicConfig('validKey123456', ' EU ')).toEqual({ key: 'validKey123456', cluster: 'eu' });
  expect(pusherErrorCode({ type: 'WebSocketError', error: { data: { code: 4005 } } })).toBe(4005);
});

test('a customer can authorize their own channel and cannot authorize another customer channel', async () => {
  const authorizeChannel = jest.fn(() => ({ auth: 'signed' }));
  jest.mocked(getServerPusher).mockReturnValue({ authorizeChannel } as unknown as ReturnType<typeof getServerPusher>);
  jest.mocked(requireCustomerAuth).mockResolvedValue({ user: { id: 'customer-1' } } as Awaited<ReturnType<typeof requireCustomerAuth>>);
  const request = (channel_name: string) => new NextRequest('https://yaylaq.az/api/pusher/auth', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ socket_id: '12.34', channel_name }),
  });
  expect((await POST(request('private-user-customer-1'))).status).toBe(200);
  expect((await POST(request('private-user-customer-2'))).status).toBe(403);
  expect(authorizeChannel).toHaveBeenCalledTimes(1);
  expect(requireAuth).not.toHaveBeenCalled();
});

test('expiring a paid pickup includes a valid cancellation reason and refund confirmation', () => {
  expect(expiredPickupAction({ paymentStatus: 'PAID' })).toMatchObject({
    status: 'CANCELLED', pickupStatus: 'EXPIRED', cancellationReason: expect.stringMatching(/təhvil/), refundCompleted: true,
  });
  expect(expiredPickupAction({ paymentStatus: 'UNPAID' }).refundCompleted).toBe(false);
});

test('staged actions require financial and stock confirmations independently', () => {
  const order = { status: 'OUT_FOR_DELIVERY', paymentStatus: 'PAID', total: '30.00' } as import('@/lib/commerce/order-view').OrderOverview;
  expect(orderActionRequirements([order], 'CANCELLED')).toEqual({ reason: true, paymentReceived: false, refundCompleted: true, stockReturned: true });
  expect(bulkOrderEligible(order, 'CANCELLED')).toBe(false);
  expect(orderActionRequirements([{ ...order, paymentStatus: 'UNPAID' }], 'DELIVERED').paymentReceived).toBe(true);
});
