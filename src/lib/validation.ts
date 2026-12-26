// src/lib/validation.ts
// Utility functions for validating query parameters and request data

import { z } from 'zod';

/**
 * Parse and validate integer query parameter with bounds checking
 */
export function parseQueryParamInt(
  value: string | null | undefined,
  defaultValue: number,
  min?: number,
  max?: number
): number {
  if (!value) return defaultValue;
  
  const parsed = parseInt(value, 10);
  
  if (isNaN(parsed)) {
    return defaultValue;
  }
  
  if (min !== undefined && parsed < min) {
    return min;
  }
  
  if (max !== undefined && parsed > max) {
    return max;
  }
  
  return parsed;
}

/**
 * Parse and validate limit/offset for pagination
 */
export function parsePaginationParams(searchParams: URLSearchParams) {
  const limit = parseQueryParamInt(
    searchParams.get('limit'),
    50,
    1,
    100
  );
  
  const page = parseQueryParamInt(searchParams.get('page'), 1, 1, 1000);
  const offset = searchParams.has('offset')
    ? parseQueryParamInt(searchParams.get('offset'), 0, 0, 10000)
    : (page - 1) * limit;

  return { limit, offset, page };
}

/**
 * Validate UUID format
 */
export function isValidUUID(uuid: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
}

/**
 * Validate and throw error if UUID is invalid
 */
export function requireValidUUID(uuid: string, paramName: string = 'id'): void {
  if (!isValidUUID(uuid)) {
    throw new Error(`Invalid ${paramName}: must be a valid UUID`);
  }
}

/**
 * Common Zod schemas for query parameters
 */
export const paginationSchema = z.object({
  limit: z.coerce.number().min(1).max(100).default(50),
  offset: z.coerce.number().min(0).default(0),
  page: z.coerce.number().min(1).default(1),
});

export const dateRangeSchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const searchSchema = z.object({
  q: z.string().min(1).max(100).optional(),
  limit: z.coerce.number().min(1).max(100).default(50),
  offset: z.coerce.number().min(0).default(0),
});
