import { resolveStorefrontAppearance, storefrontAppearanceKeys } from '@/lib/storefront/appearance';
import { homeSettingKeys, publicSettingKeys } from '@/lib/public-settings';
import { settingsPatchSchema } from '@/lib/settings/contracts';

describe('storefront appearance settings', () => {
  test('admin style options resolve to the storefront tokens and attributes', () => {
    const theme = resolveStorefrontAppearance({
      primaryColor: '#395c42',
      secondaryColor: '#6c815d',
      accentColor: '#f2d291',
      fontFamily: 'humanist',
      headingFont: 'serif',
      containerWidth: 'wide',
      spacingSize: 'compact',
      animationSpeed: 'instant',
      enablePageTransitions: false,
      enableHoverEffects: false,
      enableShadows: false,
      enableRoundedCorners: false,
      enableGradients: false,
    });
    expect(theme.variables).toMatchObject({
      '--sf-primary': '#395c42',
      '--sf-secondary': '#6c815d',
      '--sf-accent': '#f2d291',
      '--sf-body': 'Verdana, Geneva, sans-serif',
      '--sf-display': 'Georgia, serif',
      '--sf-content-width': '90rem',
      '--sf-space': '.65rem',
      '--sf-duration': '0ms',
      '--sf-transition-duration': '0ms',
      '--sf-radius': '0rem',
      '--sf-card-shadow': 'none',
    });
    expect(Object.values(theme.attributes)).toEqual([false, false, false, false, false]);
  });

  test('turning off page transitions preserves the configured control speed', () => {
    const { variables } = resolveStorefrontAppearance({ animationSpeed: 'slow', enablePageTransitions: false });
    expect(variables['--sf-duration']).toBe('650ms');
    expect(variables['--sf-transition-duration']).toBe('0ms');
  });

  test('existing font values and fallback for invalid names remain deterministic', () => {
    expect(resolveStorefrontAppearance({ fontFamily: 'open-sans' }).variables['--sf-body']).toContain('Verdana');
    expect(resolveStorefrontAppearance({ headingFont: 'constructor' }).variables['--sf-display'])
      .toBe(resolveStorefrontAppearance().variables['--sf-display']);
  });

  test('admin values use the public contract and validate before persistence', () => {
    expect(publicSettingKeys).toEqual(expect.arrayContaining([...storefrontAppearanceKeys]));
    expect(homeSettingKeys).toEqual(expect.arrayContaining(['heroMarketTitle', 'heroMarketDescription', 'heroMarketProductIds']));
    expect(settingsPatchSchema.safeParse({
      heroMarketTitle: 'Yaylaq bazarı',
      heroMarketProductIds: ['2dd4504e-67b9-43e9-8a36-b164756977d9'],
      heroSliderProductCount: 20,
      animationSpeed: 'instant',
    }).success).toBe(true);
    expect(settingsPatchSchema.safeParse({ heroSliderProductCount: 21 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ heroMarketProductIds: ['invalid'] }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ heroMarketDescription: 'a'.repeat(201) }).success).toBe(false);
  });
});
