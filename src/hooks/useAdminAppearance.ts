'use client';

import { useLocalStorage } from '@/hooks/useLocalStorage';

export function useAdminAppearance() {
  const [storedCollapsed, setCollapsed] = useLocalStorage('admin_sidebar_collapsed', false);
  const [storedTheme, setTheme] = useLocalStorage<'light' | 'dark'>('admin_theme', 'light');
  return {
    collapsed: storedCollapsed === true,
    setCollapsed,
    theme: storedTheme === 'dark' ? 'dark' as const : 'light' as const,
    setTheme,
  };
}
