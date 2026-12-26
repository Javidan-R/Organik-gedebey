import type { StorefrontConfig } from '@/lib/types';

export const defaultStorefrontPalette = { primaryColor: '#284a37', secondaryColor: '#697e62', accentColor: '#f4d595' } as const;
export const storefrontPaletteKeys = ['primaryColor', 'secondaryColor', 'accentColor'] as const;
export const storefrontSettingsChangedKey = 'yaylaq:storefront-settings-changed';
export type StorefrontPalette = Partial<Pick<StorefrontConfig, typeof storefrontPaletteKeys[number]>>;

/** İstənilən HEX variantını standart #rrggbb-ə normallaşdırır; etibarsızda fallback qaytarır */
export function normalizeStorefrontHex(input: unknown, fallback: string): string {
  return opaqueHex(input, fallback);
}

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

/* ── Rəngriyazi köməkçilər: ətraflı redaktor üçün ─────────────────── */

export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#([a-f\d]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** sRGB liner olmasaq da vizual önizləmə üçün kifayət edən HEX qarışımı */
export function mixHex(a: string, b: string, t: number): string {
  const pa = hexToRgb(normalizeStorefrontHex(a, '#000000'));
  const pb = hexToRgb(normalizeStorefrontHex(b, '#000000'));
  if (!pa || !pb) return normalizeStorefrontHex(a, '#000000');
  return rgbToHex(
    pa[0] + (pb[0] - pa[0]) * t,
    pa[1] + (pb[1] - pa[1]) * t,
    pa[2] + (pb[2] - pa[2]) * t,
  );
}

export function rgbToHsl(hex: string): { h: number; s: number; l: number } | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: Math.round(l * 100) };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslToHex(h: number, s: number, l: number): string {
  const sn = Math.min(100, Math.max(0, s)) / 100;
  const ln = Math.min(100, Math.max(0, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r, g, b] =
    hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x]
    : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
  const m = ln - c / 2;
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function channelLuminance(v: number) {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex) ?? [0, 0, 0];
  return 0.2126 * channelLuminance(rgb[0]) + 0.7152 * channelLuminance(rgb[1]) + 0.0722 * channelLuminance(rgb[2]);
}

/** WCAG kontrast nisbəti (1–21) */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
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
