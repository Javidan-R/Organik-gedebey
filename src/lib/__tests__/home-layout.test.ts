import { homeSectionIds, resolveHomeSections, moveHomeSection, usesLeadingHero, isHomeSectionVisible } from '@/lib/storefront/home-layout';
import { settingsPatchSchema } from '@/lib/settings/contracts';

test('preserves saved section order and hidden state while appending new sections', () => {
  const layout = resolveHomeSections([
    { id: 'deals', visible: true },
    { id: 'catalog', visible: false },
  ]);
  expect(layout.slice(0, 3)).toEqual([
    { id: 'hero', visible: true },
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
  expect(resolveHomeSections([row]).find(section => section.id === row.id)).toEqual(row);
  expect(settingsPatchSchema.safeParse({ homeSectionLayout: [row] }).success).toBe(true);
  expect(settingsPatchSchema.safeParse({ homeSectionLayout: [{ ...row, width: 'invalid' }] }).success).toBe(false);
});

test('move preserves all other placements and leading hero optimization follows the draft', () => {
  const rows = resolveHomeSections(undefined);
  expect(usesLeadingHero(rows)).toBe(true);
  const moved = moveHomeSection(rows, 'hero', 'table');
  expect(moved).toHaveLength(rows.length);
  expect(moved.findIndex(row => row.id === 'hero')).toBeGreaterThan(moved.findIndex(row => row.id === 'table'));
  expect(usesLeadingHero(moved)).toBe(false);
  expect(rows[0].id).toBe('hero');
  const custom = { id: 'catalog', visible: true, surface: 'tint', columns: '3', mobileColumns: '1', device: 'mobile' } as const;
  const normalized = resolveHomeSections([custom]).find(row => row.id === 'catalog');
  expect(normalized).toEqual(custom);
  expect(isHomeSectionVisible(normalized, true)).toBe(true);
  expect(isHomeSectionVisible(normalized, false)).toBe(false);
  expect(settingsPatchSchema.safeParse({ homeSectionLayout: [custom] }).success).toBe(true);
});
