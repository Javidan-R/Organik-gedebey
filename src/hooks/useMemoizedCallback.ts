import { useCallback, useRef, type DependencyList } from 'react';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

/** Keep event subscribers stable while using the latest committed callback. */
export function useMemoizedCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
  _deps: DependencyList,
) {
  void _deps;
  const current = useRef(callback);
  useIsomorphicLayoutEffect(() => { current.current = callback; }, [callback]);
  return useCallback((...args: Args) => current.current(...args), []);
}

export const useDeepMemoCallback = useMemoizedCallback;
