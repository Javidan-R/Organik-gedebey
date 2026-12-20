import { defaultStorefrontPalette, storefrontPaletteVariables, type StorefrontPalette } from './palette';

export type PalettePreset = {
  id: string;
  name: string;
  description: string;
  colors: Required<StorefrontPalette>;
};

export const storefrontPalettePresets = [
  { id: 'yaylaq', name: 'Yaylaq', description: 'Meşə yaşılı və açıq bal', colors: defaultStorefrontPalette },
  { id: 'village', name: 'Kənd', description: 'Otlaq yaşılı və saman', colors: { primaryColor: '#32613b', secondaryColor: '#76834b', accentColor: '#efd795' } },
  { id: 'mountain', name: 'Dağ', description: 'Dağ kölgəsi və qızıl işıq', colors: { primaryColor: '#215e59', secondaryColor: '#87865c', accentColor: '#e9c783' } },
  { id: 'honey', name: 'Bal', description: 'Kəhrəba və isti torpaq', colors: { primaryColor: '#885113', secondaryColor: '#967348', accentColor: '#f7d287' } },
  { id: 'rose', name: 'Gül', description: 'Qızılgül və şaftalı', colors: { primaryColor: '#8e3b52', secondaryColor: '#9d6d72', accentColor: '#f4d6ae' } },
  { id: 'sea', name: 'Dəniz', description: 'Xəzər mavisi və qum', colors: { primaryColor: '#235f74', secondaryColor: '#5d8590', accentColor: '#e8cd8d' } },
  { id: 'violet', name: 'Bənövşəyi', description: 'Bənövşəyi və bal vurğusu', colors: { primaryColor: '#6d28d9', secondaryColor: '#a21caf', accentColor: '#f4d595' } },
] as const satisfies readonly PalettePreset[];

export function paletteSwatches(value: StorefrontPalette) {
  const tokens = storefrontPaletteVariables(value);
  return [
    { label: 'Əsas', color: tokens['--sf-primary'].toLowerCase() },
    { label: 'İkinci', color: tokens['--sf-secondary'].toLowerCase() },
    { label: 'Satış vurğusu', color: tokens['--sf-accent'].toLowerCase() },
  ];
}
