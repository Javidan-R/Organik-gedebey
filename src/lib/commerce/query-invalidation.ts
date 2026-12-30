import type { QueryClient } from '@tanstack/react-query';

/** Refresh every client view derived from a successful commerce write. */
export function invalidateCommerce(client: QueryClient) {
  const prefixes = [
    ['finance', 'all-orders'], ['admin', 'products'], ['admin', 'navigation-counts'],
    ...[
      'orders', 'whatsapp-orders', 'account-orders', 'account-analytics', 'basket-price', 'products', 'catalog', 'baskets', 'inventory', 'admin-inventory',
      'dashboard', 'dashboard-summary', 'dashboard-products', 'dashboard-breakdown',
      'stock-movements', 'sales-report', 'dashboard-inventory-alerts', 'dashboard-forecast', 'analytics-dashboard',
      'analytics', 'admin-operations', 'admin-analytics', 'daily-summary', 'daily-stats', 'navigation-counts',
    ].map(key => [key]),
  ];
  return Promise.all(prefixes.map(queryKey => client.invalidateQueries({ queryKey })));
}
