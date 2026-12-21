import { useArrayOptimisticMutation, useOptimisticMutation } from '../useOptimisticMutation';
import { useMutation, useQueryClient } from '@tanstack/react-query';

jest.mock('@tanstack/react-query', () => ({ useMutation: jest.fn(), useQueryClient: jest.fn() }));

type Options = { onMutate: (value: unknown) => Promise<unknown>; onError: (error: Error, value: unknown, context: unknown) => void; optimisticUpdate?: unknown };
const mockedMutation = jest.mocked(useMutation);
const mockedQueryClient = jest.mocked(useQueryClient);

describe('optimistic mutations', () => {
  const queryKey = ['products'];
  let data: unknown;
  const client = {
    cancelQueries: jest.fn(async () => {}),
    getQueryData: jest.fn(() => data),
    setQueryData: jest.fn((_key, update) => { data = typeof update === 'function' ? update(data) : update; }),
    removeQueries: jest.fn(),
    invalidateQueries: jest.fn(async () => {}),
  };
  beforeEach(() => { jest.clearAllMocks(); data = [{ id: '1' }, { id: '2' }]; mockedQueryClient.mockReturnValue(client as never); });
  it('restores the snapshot before invoking the error callback', async () => {
    const onError = jest.fn();
    useOptimisticMutation(async () => true, { queryKey, optimisticUpdate: () => [], onError });
    const options = mockedMutation.mock.calls[0][0] as unknown as Options;
    const previous = data;
    const context = await options.onMutate({});
    expect(data).toEqual([]);
    options.onError(new Error('failed'), {}, context);
    expect(data).toBe(previous);
    expect(onError).toHaveBeenCalledTimes(1);
  });
  it('removes only the requested item from an optimistic delete', async () => {
    useArrayOptimisticMutation(async (item: { id: string }) => item, {
      queryKey, operation: 'delete', getItemId: item => item.id, getOptimisticItem: item => item,
    });
    const options = mockedMutation.mock.calls[0][0] as unknown as Options;
    await options.onMutate({ id: '1' });
    expect(data).toEqual([{ id: '2' }]);
  });
});
