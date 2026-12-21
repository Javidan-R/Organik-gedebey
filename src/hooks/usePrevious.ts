import { useState } from 'react';

/** Return the previous distinct value. */
export function usePrevious<T>(value: T): T | undefined {
  const [snapshot, setSnapshot] = useState<{ current: T; previous?: T }>(() => ({ current: value }));
  if (Object.is(snapshot.current, value)) return snapshot.previous;
  setSnapshot({ current: value, previous: snapshot.current });
  return snapshot.current;
}
