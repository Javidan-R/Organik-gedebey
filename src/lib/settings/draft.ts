import { pickupOpeningHours } from '@/lib/commerce/pickup';
import type { StorefrontConfig } from '@/lib/types';

type Settings = object;

const nullableResetKeys = new Set([
  'canvasColor', 'surfaceColor', 'inkColor', 'mutedColor', 'lineColor',
  'fontSizeScale', 'radiusSize', 'shadowStyle', 'animationEasing',
]);

function comparable(key: string, value: unknown) {
  return nullableResetKeys.has(key) && value === undefined ? null : value;
}

export function settingChanges(baseline: Settings, draft: Settings) {
  const before = baseline as Record<string, unknown>;
  const after = draft as Record<string, unknown>;
  // Missing fields in a partial draft never express intent to delete a server setting.
  return Object.keys(after)
    .filter(key => after[key] !== undefined || nullableResetKeys.has(key))
    .filter(key => JSON.stringify(comparable(key, before[key])) !== JSON.stringify(comparable(key, after[key])))
    .map(key => ({ key, before: before[key], after: after[key] }));
}

export function storefrontSettingChanges(baseline: Settings, draft: Settings) {
  return settingChanges(baseline, draft).filter(change => change.key !== 'maintenanceMode');
}

function cleanOptionalFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(cleanOptionalFields);
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)
      .map(([key, item]) => [key, cleanOptionalFields(item)]));
  }
  return value;
}

export function storefrontSettingsPatch(baseline: Settings, draft: Settings): Record<string, unknown> {
  return Object.fromEntries(storefrontSettingChanges(baseline, draft)
    .map(change => [change.key, cleanOptionalFields(comparable(change.key, change.after))]));
}

/** Record only edits made by this form so refreshed server values remain visible. */
export function updateStorefrontDraft<T extends Settings>(
  baseline: T, current: Partial<T> | undefined, next: T,
): Partial<T> {
  const effective = { ...baseline, ...current };
  const edited = Object.fromEntries(storefrontSettingChanges(effective, next)
    .map(change => [change.key, change.after]));
  const draft = { ...current, ...edited };
  return Object.fromEntries(storefrontSettingChanges(baseline, draft)
    .map(change => [change.key, change.after])) as Partial<T>;
}


/** Synchronize the two existing hours representations only when the user edits them. */
export function prepareStorefrontDraft<T extends Pick<StorefrontConfig, 'working_hours' | 'businessHours'>>(
  baseline: T, draft: T,
): T {
  const patch = storefrontSettingsPatch(baseline, draft);
  const structuredChanged = Object.hasOwn(patch, 'businessHours');
  const textChanged = Object.hasOwn(patch, 'working_hours');
  if (!structuredChanged && !textChanged) return draft;
  const hours = draft.businessHours;
  const openChanged = hours?.open !== baseline.businessHours?.open || hours?.close !== baseline.businessHours?.close;
  if (structuredChanged && openChanged) {
    const window = pickupOpeningHours(`${hours?.open ?? ''}-${hours?.close ?? ''}`);
    if (!window) return draft;
    return { ...draft, working_hours: `${window.startTime}-${window.endTime}` };
  }
  if (textChanged) {
    const window = pickupOpeningHours(draft.working_hours);
    if (window) return { ...draft, businessHours: { ...hours, open: window.startTime, close: window.endTime } };
  }
  return draft;
}
