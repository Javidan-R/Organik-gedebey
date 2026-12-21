import type { StorefrontConfig } from '@/lib/types';
import { storefrontPaletteKeys, storefrontPaletteVariables } from './palette';

export const storefrontFontOptions = [
  { value: 'system', label: 'Sistem şrifti' },
  { value: 'humanist', label: 'Yumşaq sans-serif' },
  { value: 'serif', label: 'Klassik serif' },
  { value: 'editorial', label: 'Yaylaq serif' },
] as const;

const fonts: Record<string, string> = {
  system: 'system-ui, sans-serif',
  humanist: 'Verdana, Geneva, sans-serif',
  serif: 'Georgia, serif',
  editorial: 'Palatino, "Book Antiqua", Georgia, serif',
  inter: 'Inter, system-ui, sans-serif',
  roboto: 'Roboto, Arial, sans-serif',
  'open-sans': '"Open Sans", Verdana, sans-serif',
  poppins: 'Poppins, "Trebuchet MS", sans-serif',
  montserrat: 'Montserrat, Arial, sans-serif',
};

const widths = { narrow: '64rem', default: '80rem', wide: '90rem', full: '100%' } as const;
const spacing = { compact: '.65rem', medium: '1rem', relaxed: '1.35rem', spacious: '1.65rem' } as const;
const durations = { slow: 650, normal: 400, fast: 220, instant: 0 } as const;

export function storefrontMotionDuration(speed: StorefrontConfig['animationSpeed']): number {
  return durations[speed ?? 'normal'] ?? durations.normal;
}

export const storefrontAppearanceKeys = [
  ...storefrontPaletteKeys,
  'fontFamily', 'headingFont', 'containerWidth', 'spacingSize', 'animationSpeed',
  'enablePageTransitions', 'enableHoverEffects', 'enableShadows', 'enableRoundedCorners', 'enableGradients',
] as const satisfies readonly (keyof StorefrontConfig)[];

export type StorefrontAppearance = Partial<Pick<StorefrontConfig, typeof storefrontAppearanceKeys[number]>>;

function font(value: string | undefined, fallback: string) {
  return value && Object.hasOwn(fonts, value) ? fonts[value] : fonts[fallback];
}

export function resolveStorefrontAppearance(settings: StorefrontAppearance = {}) {
  const duration = `${storefrontMotionDuration(settings.animationSpeed)}ms`;
  return {
    variables: {
      ...storefrontPaletteVariables(settings),
      '--sf-body': font(settings.fontFamily, 'system'),
      '--sf-display': font(settings.headingFont, 'editorial'),
      '--sf-content-width': widths[settings.containerWidth ?? 'default'] ?? widths.default,
      '--sf-space': spacing[settings.spacingSize ?? 'medium'] ?? spacing.medium,
      '--sf-duration': duration,
      '--animation-duration': duration,
      '--sf-transition-duration': settings.enablePageTransitions === false ? '0ms' : duration,
      '--sf-radius': settings.enableRoundedCorners === false ? '0rem' : '.85rem',
      '--sf-card-shadow': settings.enableShadows === false ? 'none' : '0 7px 20px #1b26110a',
    },
    attributes: {
      'data-hover-effects': settings.enableHoverEffects !== false,
      'data-shadows': settings.enableShadows !== false,
      'data-rounded-corners': settings.enableRoundedCorners !== false,
      'data-gradients': settings.enableGradients !== false,
      'data-page-transitions': settings.enablePageTransitions !== false,
    },
  };
}
