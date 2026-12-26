import { settingsPatchSchema } from '@/lib/settings/contracts';
import { settingChanges, storefrontSettingsPatch, updateStorefrontDraft, prepareStorefrontDraft } from '@/lib/settings/draft';

test('a draft preserves hero settings received after editing started', () => {
  const initial = { siteTitle: 'Yaylaq', primaryColor: '#336644' };
  const draft = updateStorefrontDraft(initial, undefined, { ...initial, primaryColor: '#446655' });
  const refreshed = {
    ...initial,
    heroTimelineSteps: [{ time: '09:00', label: 'Səhər' }],
    heroTrustBadges: [{ title: 'Keyfiyyət' }],
    heroTableProductIds: ['b0000000-0000-4000-8000-000000000001'],
    maintenanceMode: false,
    homeSectionLayout: [{ id: 'fresh', visible: true }],
  };
  const display = { ...refreshed, ...draft };
  expect(display.heroTimelineSteps).toEqual(refreshed.heroTimelineSteps);
  expect(display.homeSectionLayout).toEqual(refreshed.homeSectionLayout);
  const patch = storefrontSettingsPatch(refreshed, display);
  expect(patch).toEqual({ primaryColor: '#446655' });
  expect(settingsPatchSchema.safeParse(patch).success).toBe(true);
});

test('partial form data never serializes omitted server settings as null', () => {
  const baseline = {
    heroTimelineSteps: [],
    heroTrustBadges: [],
    heroTableProductIds: [],
    maintenanceMode: true,
    homeSectionLayout: [],
    siteTitle: 'Yaylaq',
  };
  const patch = storefrontSettingsPatch(baseline, { siteTitle: 'Yaylaq mağazası' });
  expect(patch).toEqual({ siteTitle: 'Yaylaq mağazası' });
  expect(settingsPatchSchema.safeParse(patch).success).toBe(true);
  expect(storefrontSettingsPatch(baseline, { maintenanceMode: false })).toEqual({});
});

test('explicit design reset retains nullable values and empty arrays remain intentional', () => {
  const baseline = { radiusSize: 'large', heroTrustBadges: [{ title: 'Keyfiyyət' }], fontSizeScale: 1.2 };
  const draft = { ...baseline, radiusSize: undefined, fontSizeScale: undefined, heroTrustBadges: [] };
  const patch = storefrontSettingsPatch(baseline, draft);
  expect(patch).toEqual({ radiusSize: null, fontSizeScale: null, heroTrustBadges: [] });
  expect(settingsPatchSchema.safeParse(patch).success).toBe(true);
  expect(settingChanges({ radiusSize: null }, { radiusSize: undefined })).toEqual([]);
});

test('subsequent edits rebase against fresh server data and undo individual fields', () => {
  const baseline = { siteTitle: 'Yaylaq', primaryColor: '#336644', contactPhone: 'old' };
  const draft = updateStorefrontDraft(baseline, undefined, { ...baseline, siteTitle: 'Yeni ad' });
  const refreshed = { ...baseline, contactPhone: 'new' };
  const next = updateStorefrontDraft(refreshed, draft, { ...refreshed, ...draft, primaryColor: '#556677' });
  expect(next).toEqual({ siteTitle: 'Yeni ad', primaryColor: '#556677' });
  const reverted = updateStorefrontDraft(refreshed, next, { ...refreshed, ...next, siteTitle: 'Yaylaq' });
  expect(reverted).toEqual({ primaryColor: '#556677' });
});

test('invalid explicit null is still rejected by server validation', () => {
  const patch = storefrontSettingsPatch({ heroTimelineSteps: [] }, { heroTimelineSteps: null });
  expect(settingsPatchSchema.safeParse(patch).success).toBe(false);
  expect(settingsPatchSchema.safeParse({ maintenanceMode: null }).success).toBe(false);
});

test('review and save derive identical business hours when either representation changes', () => {
  const baseline = { working_hours: '09:00-18:00', businessHours: { open: '09:00', close: '18:00' } };
  const changed = prepareStorefrontDraft(baseline, { ...baseline, businessHours: { open: '10:00', close: '19:00' } });
  expect(storefrontSettingsPatch(baseline, changed)).toEqual({ working_hours: '10:00-19:00', businessHours: { open: '10:00', close: '19:00' } });
  const text = prepareStorefrontDraft(baseline, { ...baseline, working_hours: '08:00-17:00' });
  expect(text.businessHours).toEqual({ open: '08:00', close: '17:00' });
  const invalid = prepareStorefrontDraft(baseline, { ...baseline, businessHours: { open: '20:00', close: '12:00' } });
  expect(settingsPatchSchema.safeParse(storefrontSettingsPatch(baseline, invalid)).success).toBe(false);
  expect(storefrontSettingsPatch(baseline, prepareStorefrontDraft(baseline, baseline))).toEqual({});
});

test('optional nested fields are omitted before validation and invalid array values remain invalid', () => {
  const patch = storefrontSettingsPatch({}, { businessHours: { open: '09:00', close: '18:00', label: undefined } });
  expect(patch).toEqual({ businessHours: { open: '09:00', close: '18:00' } });
  expect(settingsPatchSchema.safeParse(patch).success).toBe(true);
  expect(settingsPatchSchema.safeParse(storefrontSettingsPatch({}, { heroTimelineSteps: [undefined] })).success).toBe(false);
  expect(settingsPatchSchema.safeParse({ minimumOrderAmount: { amount: -5 } }).success).toBe(false);
  expect(settingsPatchSchema.safeParse({ enableWhatsappButton: 'true' }).success).toBe(false);
});
