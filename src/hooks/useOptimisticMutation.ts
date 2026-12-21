import { useMutation, useQueryClient, type MutationFunction, type UseMutationOptions } from '@tanstack/react-query';

type RollbackContext<T> = { previousData: T | undefined };
type Callbacks<TData, TError, TVariables, TPrevious> = {
  onSuccess?: (data: TData, variables: TVariables, context: RollbackContext<TPrevious> | undefined) => void;
  onError?: (error: TError, variables: TVariables, context: RollbackContext<TPrevious> | undefined) => void;
};
type MutationOptions<TData, TError, TVariables, TPrevious> = Omit<
  UseMutationOptions<TData, TError, TVariables, RollbackContext<TPrevious>>,
  'mutationFn' | 'onMutate' | 'onError' | 'onSuccess' | 'onSettled'
> & Callbacks<TData, TError, TVariables, TPrevious>;

/** Apply a temporary cache update and restore the prior snapshot on failure. */
export function useOptimisticMutation<TData, TError, TVariables>(
  mutationFn: MutationFunction<TData, TVariables>,
  options: MutationOptions<TData, TError, TVariables, unknown> & {
    queryKey: unknown[];
    optimisticUpdate: (oldData: unknown, variables: TVariables) => unknown;
  },
) {
  const queryClient = useQueryClient();
  const { queryKey, optimisticUpdate, onSuccess, onError, ...mutationOptions } = options;
  return useMutation<TData, TError, TVariables, RollbackContext<unknown>>({
    ...mutationOptions,
    mutationFn,
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey });
      const previousData = queryClient.getQueryData(queryKey);
      queryClient.setQueryData(queryKey, (old: unknown) => optimisticUpdate(old, variables));
      return { previousData };
    },
    onError: (error, variables, context) => {
      if (context) {
        if (context.previousData !== undefined) queryClient.setQueryData(queryKey, context.previousData);
        else queryClient.removeQueries({ queryKey, exact: true });
      }
      onError?.(error, variables, context);
    },
    onSuccess: (data, variables, context) => onSuccess?.(data, variables, context),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}

/** Array updates require an explicit item identity for update and delete. */
export function useArrayOptimisticMutation<TItem, TError, TVariables>(
  mutationFn: MutationFunction<TItem, TVariables>,
  options: MutationOptions<TItem, TError, TVariables, TItem[]> & {
    queryKey: unknown[];
    operation: 'add' | 'update' | 'delete';
    getItemId: (item: TItem) => string;
    getOptimisticItem: (variables: TVariables) => TItem;
  },
) {
  const { operation, getItemId, getOptimisticItem, ...rest } = options;
  return useOptimisticMutation<TItem, TError, TVariables>(mutationFn, {
    ...rest,
    onSuccess: (data, variables, context) => options.onSuccess?.(data, variables, context as RollbackContext<TItem[]> | undefined),
    onError: (error, variables, context) => options.onError?.(error, variables, context as RollbackContext<TItem[]> | undefined),
    optimisticUpdate: (oldData, variables) => {
      const old = Array.isArray(oldData) ? oldData as TItem[] : [];
      const item = getOptimisticItem(variables);
      if (operation === 'add') return [...old, item];
      const id = getItemId(item);
      return operation === 'update' ? old.map(existing => getItemId(existing) === id ? item : existing)
        : old.filter(existing => getItemId(existing) !== id);
    },
  });
}
