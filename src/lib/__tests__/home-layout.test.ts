import { homeSectionIds, resolveHomeSections } from '@/lib/storefront/home-layout';
import { settingsPatchSchema } from '@/lib/settings/contracts';

test('preserves saved section order and hidden state while appending new sections', () => {
  const layout = resolveHomeSections([
    { id: 'deals', visible: true },
    { id: 'catalog', visible: false },
  ]);
  expect(layout.slice(0, 2)).toEqual([
    { id: 'deals', visible: true },
    { id: 'catalog', visible: false },
  ]);
  expect(layout.map(row => row.id)).toHaveLength(homeSectionIds.length);
  expect(layout.find(row => row.id === 'regions')?.visible).toBe(true);
});

test('settings reject duplicated or unknown home sections', () => {
  const row = { id: 'categories', visible: true };
  expect(settingsPatchSchema.safeParse({ homeSectionLayout: [row] }).success).toBe(true);
  expect(settingsPatchSchema.safeParse({ homeSectionLayout: [row, row] }).success).toBe(false);
  expect(settingsPatchSchema.safeParse({ homeSectionLayout: [{ ...row, id: 'unknown' }] }).success).toBe(false);
});

test('preserves section display settings and rejects invalid choices', () => {
  const row = { id: 'regions', visible: true, width: 'wide', spacing: 'roomy', device: 'mobile' } as const;
  expect(resolveHomeSections([row])[0]).toEqual(row);
  expect(settingsPatchSchema.safeParse({ homeSectionLayout: [row] }).success).toBe(true);
  expect(settingsPatchSchema.safeParse({ homeSectionLayout: [{ ...row, width: 'invalid' }] }).success).toBe(false);
});
