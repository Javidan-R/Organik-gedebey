import { selectFreshArrivals } from '@/lib/commerce/fresh-arrivals';

test('shows actual recent arrivals and admin-marked products in latest-arrival order', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  const products = [
    { id: 'old', createdAt: '2026-12-13T12:00:00Z' },
    { id: 'new', arrivedAt: '2026-12-19T10:00:00Z', createdAt: '2026-12-01T10:00:00Z' },
    { id: 'marked', isNewArrival: true, createdAt: '2026-12-14T10:00:00Z' },
    { id: 'future', isNewArrival: true, arrivedAt: '2026-12-20T10:00:00Z' },
    { id: 'upcoming', isNewArrival: true, statusTags: ['upcoming'] },
    { id: 'archived', archived: true, isNewArrival: true },
  ];
  expect(selectFreshArrivals(products, now).map(product => product.id)).toEqual(['new', 'marked']);
});
