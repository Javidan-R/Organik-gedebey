import { useMemo } from 'react';
import { paginationWindow } from '@/lib/utils/pagination';

export function usePagination(totalItems: number, pageSize: number, page: number) {
  return useMemo(() => paginationWindow(totalItems, pageSize, page), [totalItems, pageSize, page]);
}
