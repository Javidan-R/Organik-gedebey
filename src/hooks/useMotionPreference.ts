'use client';

import { useSyncExternalStore } from 'react';

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

function subscribeToMotionPreference(onChange: () => void) {
  const preference = window.matchMedia(reducedMotionQuery);
  preference.addEventListener('change', onChange);
  return () => preference.removeEventListener('change', onChange);
}

const getMotionPreference = () => window.matchMedia(reducedMotionQuery).matches;
const getInitialMotionPreference = () => false;

export function useMotionPreference() {
  return useSyncExternalStore(subscribeToMotionPreference, getMotionPreference, getInitialMotionPreference);
}
