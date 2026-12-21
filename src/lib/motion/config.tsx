// src/lib/motion/config.tsx
// MotionConfig — framer-motion ilə eyni API.

'use client';

import React, { ReactNode, useContext } from 'react';
import { MotionConfigContext, MotionConfig as MotionConfigValue } from './context';

export function MotionConfig({
  children,
  reducedMotion,
}: {
  children: ReactNode;
  reducedMotion?: 'user' | 'always' | 'never';
}) {
  const parent = useContext(MotionConfigContext);
  const value: MotionConfigValue = {
    reducedMotion: reducedMotion ?? parent?.reducedMotion,
  };
  return (
    <MotionConfigContext.Provider value={value}>
      {children}
    </MotionConfigContext.Provider>
  );
}
