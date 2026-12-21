import { storefrontPaletteVariables } from '@/lib/storefront/palette';

test('storefront palette handles saved hex variants and chooses contrasting CTA text', () => {
  expect(storefrontPaletteVariables({ primaryColor: '#fff', secondaryColor: '#678a54aa', accentColor: '#101610' })).toEqual({
    '--sf-primary': '#ffffff',
    '--sf-on-primary': '#000000',
    '--sf-secondary': '#678a54',
    '--sf-accent': '#101610',
    '--sf-on-accent': '#ffffff',
  });
});

test('invalid persisted palette values fall back to the storefront defaults', () => {
  expect(storefrontPaletteVariables({ primaryColor: 'var(--unexpected)' })).toEqual(storefrontPaletteVariables({}));
});
