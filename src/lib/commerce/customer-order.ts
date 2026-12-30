const privateFields = new Set(['costAtOrder', 'costPrice', 'arrivalCost', 'supplier', 'adminNotes', 'password', 'passwordHash', 'tokenVersion', 'blockedReason']);
/** Keep customer-facing snapshots while excluding accounting and authentication fields at every relation level. */
export function customerOrder<T>(order: T): T {
  function copy(value: unknown): unknown {
    if (!value || typeof value !== 'object' || value instanceof Date) return value;
    if (Array.isArray(value)) return value.map(copy);
    return Object.fromEntries(Object.entries(value).filter(([key]) => !privateFields.has(key)).map(([key, child]) => [key, copy(child)]));
  }
  return copy(order) as T;
}

/** Courier-facing orders exclude account identifiers, emails and unrelated account data. */
export function courierOrder<T>(order: T): T {
  const denied = new Set(['email', 'customerEmail', 'userId', 'loyaltyPoints', 'bonusBalance', 'totalSpent', 'totalOrders', 'customerStats']);
  function copy(value: unknown): unknown {
    if (!value || typeof value !== 'object' || value instanceof Date) return value;
    if (Array.isArray(value)) return value.map(copy);
    return Object.fromEntries(Object.entries(value).filter(([key]) => !denied.has(key)).map(([key, child]) => [key, copy(child)]));
  }
  return copy(customerOrder(order)) as T;
}
