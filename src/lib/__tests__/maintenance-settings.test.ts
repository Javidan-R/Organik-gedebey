import { settingsPatchSchema } from '@/lib/settings/contracts';

test('storefront availability accepts only literal booleans', () => {
  for (const value of [true, false]) {
    expect(settingsPatchSchema.safeParse({ maintenanceMode: value }).success).toBe(true);
  }
  for (const value of ['true', 'false', 0, 1, null]) {
    expect(settingsPatchSchema.safeParse({ maintenanceMode: value }).success).toBe(false);
  }
});
