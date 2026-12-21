import { logAudit } from '../audit';
import { db } from '../db';

jest.mock('../db', () => ({ db: { insert: jest.fn() } }));
jest.mock('../db/schema/auditLogs', () => ({ auditLogs: {} }));
jest.mock('../logger', () => ({ logger: { error: jest.fn() } }));

test('anonymous security events write a null user id to the audit record', async () => {
  const values = jest.fn().mockResolvedValue(undefined);
  jest.mocked(db.insert).mockReturnValue({ values } as never);
  await logAudit({ user: { id: null, email: 'anonymous', role: 'ANONYMOUS' }, action: 'RATE_LIMIT_EXCEEDED', resource: 'SECURITY' });
  expect(values).toHaveBeenCalledWith(expect.objectContaining({ userId: null, action: 'RATE_LIMIT_EXCEEDED', resource: 'SECURITY' }));
});
