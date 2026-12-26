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

  test('extended design tokens resolve and validate', () => {
    const theme = resolveStorefrontAppearance({
      canvasColor: '#f7f3e8',
      surfaceColor: '#fffdf8',
      inkColor: '#1c241d',
      mutedColor: '#4a554d',
      lineColor: '#d8d2c4',
      fontSizeScale: 1.1,
      radiusSize: 'large',
      shadowStyle: 'dramatic',
      animationEasing: 'snappy',
    });
    expect(theme.variables).toMatchObject({
      '--sf-canvas': '#f7f3e8',
      '--sf-surface': '#fffdf8',
      '--sf-ink': '#1c241d',
      '--sf-muted': '#4a554d',
      '--sf-line': '#d8d2c4',
      '--color-yaylaq-linen': '#f7f3e8',
      '--sf-font-scale': '1.1',
      '--sf-radius': '1.25rem',
      '--sf-easing': 'cubic-bezier(.34,1.4,.5,1)',
    });
    expect(theme.variables['--sf-card-shadow']).toContain('34px');
    expect(theme.rootFontSizePx).toBeCloseTo(17.6);

    // Keçmiş:null/boş dəyərlər avtomatik rejimə düşür
    const auto = resolveStorefrontAppearance({
      canvasColor: null as never,
      fontSizeScale: null as never,
      radiusSize: null as never,
    });
    expect(auto.variables['--sf-canvas']).toBeUndefined();
    expect(auto.variables['--sf-font-scale']).toBeUndefined();
    expect(auto.variables['--sf-radius']).toBe('.85rem');
    expect(auto.rootFontSizePx).toBeUndefined();

    // Sərhəd qoruması: fontSizeScale 0.8–1.25 aralığına sıxılır
    expect(resolveStorefrontAppearance({ fontSizeScale: 3 }).variables['--sf-font-scale']).toBe('1.25');
    expect(resolveStorefrontAppearance({ fontSizeScale: 0.1 }).variables['--sf-font-scale']).toBe('0.8');
  });

  test('extended tokens pass the public settings contract', () => {
    expect(settingsPatchSchema.safeParse({
      canvasColor: '#aabbcc',
      fontSizeScale: 1.15,
      radiusSize: 'small',
      shadowStyle: 'dramatic',
      animationEasing: 'snappy',
    }).success).toBe(true);
    // Təmizləmə null ilə gedir
    expect(settingsPatchSchema.safeParse({ canvasColor: null, fontSizeScale: null }).success).toBe(true);
    expect(settingsPatchSchema.safeParse({ canvasColor: 'qırmızı' }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ fontSizeScale: 2 }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ radiusSize: 'huge' }).success).toBe(false);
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
