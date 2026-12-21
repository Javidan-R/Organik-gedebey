import type { StorefrontConfig } from '@/lib/types';

export const defaultStorefrontPalette = { primaryColor: '#284a37', secondaryColor: '#697e62', accentColor: '#f4d595' } as const;
export const storefrontPaletteKeys = ['primaryColor', 'secondaryColor', 'accentColor'] as const;
export const storefrontSettingsChangedKey = 'yaylaq:storefront-settings-changed';
export type StorefrontPalette = Partial<Pick<StorefrontConfig, typeof storefrontPaletteKeys[number]>>;

function opaqueHex(input: unknown, fallback: string): string {
  if (typeof input !== 'string' || !/^#(?:[a-f\d]{3}|[a-f\d]{6}|[a-f\d]{8})$/i.test(input)) return fallback;
  return input.length === 4 ? '#' + [...input.slice(1)].map(channel => channel.repeat(2)).join('') : input.slice(0, 7);
}

function textOn(hex: string) {
  const rgb = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
  const luminance = .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
  return luminance > .179 ? '#000000' : '#ffffff';
}

export function storefrontPaletteVariables(settings: StorefrontPalette = {}) {
  const primary = opaqueHex(settings.primaryColor, defaultStorefrontPalette.primaryColor);
  const secondary = opaqueHex(settings.secondaryColor, defaultStorefrontPalette.secondaryColor);
  const accent = opaqueHex(settings.accentColor, defaultStorefrontPalette.accentColor);
  return {
    '--sf-primary': primary,
    '--sf-on-primary': textOn(primary),
    '--sf-secondary': secondary,
    '--sf-accent': accent,
    '--sf-on-accent': textOn(accent),
  };
}
