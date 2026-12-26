import type { StorefrontConfig } from '@/lib/types';
import { normalizeStorefrontHex, storefrontPaletteKeys, storefrontPaletteVariables } from './palette';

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

/* ── Genişləndirilmiş token xəritələri ─────────────────────────────── */

const radiusSizes = { small: '.55rem', medium: '.85rem', large: '1.25rem' } as const;
const shadowStyles = {
  none: 'none',
  soft: '0 2px 8px #1b26100d',
  medium: '0 7px 20px #1b26110a',
  dramatic: '0 14px 34px #1b261026, 0 4px 10px #1b261014',
} as const;
const easings = {
  ease: 'ease',
  'ease-out': 'ease-out',
  'ease-in-out': 'ease-in-out',
  snappy: 'cubic-bezier(.34,1.4,.5,1)',
} as const;

/* Səth/mətn override-ları: ayar yoxdursa CSS-in öz törəməsi işləyir,
   ona görə yalnız set olunanda dəyişən emit edilir. */
export const surfaceColorKeys = {
  canvasColor: '--sf-canvas',
  surfaceColor: '--sf-surface',
  inkColor: '--sf-ink',
  mutedColor: '--sf-muted',
  lineColor: '--sf-line',
} as const;

export function storefrontMotionDuration(speed: StorefrontConfig['animationSpeed']): number {
  return durations[speed ?? 'normal'] ?? durations.normal;
}

export const storefrontAppearanceKeys = [
  ...storefrontPaletteKeys,
  ...(Object.keys(surfaceColorKeys) as (keyof typeof surfaceColorKeys)[]),
  'fontFamily', 'headingFont', 'fontSizeScale', 'containerWidth', 'spacingSize', 'animationSpeed', 'animationEasing',
  'radiusSize', 'shadowStyle',
  'enablePageTransitions', 'enableHoverEffects', 'enableShadows', 'enableRoundedCorners', 'enableGradients',
] as const satisfies readonly (keyof StorefrontConfig)[];

export type StorefrontAppearance = Partial<Pick<StorefrontConfig, typeof storefrontAppearanceKeys[number]>>;

function font(value: string | undefined, fallback: string) {
  return value && Object.hasOwn(fonts, value) ? fonts[value] : fonts[fallback];
}

function clampFontScale(value: number | undefined): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.min(1.25, Math.max(0.8, value));
}

export function resolveStorefrontAppearance(settings: StorefrontAppearance = {}): {
  variables: Record<string, string>;
  attributes: Record<string, boolean>;
  rootFontSizePx?: number;
} {
  const duration = `${storefrontMotionDuration(settings.animationSpeed)}ms`;
  const radius =
    settings.enableRoundedCorners === false
      ? '0rem'
      : radiusSizes[settings.radiusSize ?? 'medium'] ?? radiusSizes.medium;
  const shadow =
    settings.enableShadows === false
      ? 'none'
      : shadowStyles[settings.shadowStyle ?? 'medium'] ?? shadowStyles.medium;
  const fontScale = clampFontScale(settings.fontSizeScale);
  const surfaceOverrides = Object.fromEntries(
    Object.entries(surfaceColorKeys)
      .filter(([key]) => {
        const raw = settings[key as keyof typeof surfaceColorKeys];
        return typeof raw === 'string' && /^#(?:[a-f\d]{3}|[a-f\d]{6}|[a-f\d]{8})$/i.test(raw);
      })
      .flatMap(([key, cssVar]) => {
        const hex = normalizeStorefrontHex(settings[key as keyof typeof surfaceColorKeys], '#000000');
        /* canvas səhifə background-u kimi --color-yaylaq-linen-i də yeniləyir */
        return key === 'canvasColor'
          ? [[cssVar, hex], ['--color-yaylaq-linen', hex]]
          : [[cssVar, hex]];
      }),
  );
  return {
    variables: {
      ...storefrontPaletteVariables(settings),
      ...surfaceOverrides,
      ...(fontScale !== undefined ? { '--sf-font-scale': String(fontScale) } : {}),
      '--sf-body': font(settings.fontFamily, 'system'),
      '--sf-display': font(settings.headingFont, 'editorial'),
      '--sf-content-width': widths[settings.containerWidth ?? 'default'] ?? widths.default,
      '--sf-space': spacing[settings.spacingSize ?? 'medium'] ?? spacing.medium,
      '--sf-duration': duration,
      '--animation-duration': duration,
      '--sf-transition-duration': settings.enablePageTransitions === false ? '0ms' : duration,
      '--sf-easing': easings[settings.animationEasing ?? 'ease-out'] ?? easings['ease-out'],
      '--sf-radius': radius,
      '--sf-card-shadow': shadow,
    },
    attributes: {
      'data-hover-effects': settings.enableHoverEffects !== false,
      'data-shadows': settings.enableShadows !== false,
      'data-rounded-corners': settings.enableRoundedCorners !== false,
      'data-gradients': settings.enableGradients !== false,
      'data-page-transitions': settings.enablePageTransitions !== false,
    },
    /* html font-size üzərindən real rem scaling (yalnız set olunanda) */
    rootFontSizePx: fontScale !== undefined ? 16 * fontScale : undefined,
  };
}
