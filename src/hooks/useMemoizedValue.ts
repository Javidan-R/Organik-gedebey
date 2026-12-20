import { useState, type DependencyList } from 'react';

export function useMemoizedValue<T>(factory: () => T, deps: DependencyList): T {
  const [cached, setCached] = useState(() => ({ deps, value: factory() }));
  if (cached.deps.length === deps.length && deps.every((dep, index) => Object.is(dep, cached.deps[index]))) {
    return cached.value;
  }
  const value = factory();
  setCached({ deps, value });
  return value;
}

export function useShallowMemo<T>(value: T): T {
  return value;
}

export function useMemoizedCompare<T>(value: T, compare: (previous: T, next: T) => boolean): T {
  const [previous, setPrevious] = useState(() => value);
  if (Object.is(previous, value) || compare(previous, value)) return previous;
  setPrevious(() => value);
  return value;
}
