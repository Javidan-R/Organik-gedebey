'use client';

import { useId, useState } from 'react';
import { Check, Copy, Palette, Pipette, RotateCcw } from 'lucide-react';
import { Card } from '@/components/atoms/card';
import { SectionTitle } from '@/components/atoms/section-title';
import { paletteSwatches, type PalettePreset } from '@/lib/storefront/palette-presets';
import {
  contrastRatio,
  defaultStorefrontPalette,
  hslToHex,
  mixHex,
  rgbToHsl,
  storefrontPaletteVariables,
  type StorefrontPalette,
} from '@/lib/storefront/palette';
import { surfaceColorKeys, type StorefrontAppearance } from '@/lib/storefront/appearance';
import type { StorefrontConfig } from '@/lib/types';
import { StorefrontAppearancePreview } from './StorefrontAppearancePreview';

/* ── Token konfiqurasiyası — komponent reusable olsun deyə ayrıca ── */
export const PALETTE_TOKENS = [
  {
    key: 'primaryColor',
    cssVar: '--sf-primary',
    label: 'Əsas rəng',
    hint: 'Düymələr, linklər və vurğular',
  },
  {
    key: 'secondaryColor',
    cssVar: '--sf-secondary',
    label: 'İkinci rəng',
    hint: 'Arxa planlar və ikinci elementlər',
  },
  {
    key: 'accentColor',
    cssVar: '--sf-accent',
    label: 'Satış vurğusu',
    hint: 'Hero, bazar və CTA düymələri',
  },
] as const satisfies readonly {
  key: keyof Required<StorefrontPalette>;
  cssVar: string;
  label: string;
  hint: string;
}[];

type TokenKey = (typeof PALETTE_TOKENS)[number]['key'];

/* ── Qabaqcıl səth/mətn rəngləri — boşdursa brend palitrasından törəyir ── */
type SurfaceTokenKey = keyof typeof surfaceColorKeys;

export const SURFACE_COLOR_TOKENS = [
  { key: 'canvasColor', label: 'Səhifə arxa planı', hint: 'Bütün səhifənin fon rəngi' },
  { key: 'surfaceColor', label: 'Kart və səth rəngi', hint: 'Məhsul kartları, panellər, dropdown-lar' },
  { key: 'inkColor', label: 'Əsas mətn', hint: 'Başlıqlar və əsas yazılar' },
  { key: 'mutedColor', label: 'İkinci dərəcəli mətn', hint: 'Təsvirlər, meta məlumatlar, placeholder-lar' },
  { key: 'lineColor', label: 'Haşiyə və ayırıcı', hint: 'Karton haşiyələri, divider-lər' },
] as const satisfies readonly { key: SurfaceTokenKey; label: string; hint: string }[];

export type PalettePatch = StorefrontPalette & Partial<Pick<StorefrontConfig, SurfaceTokenKey>>;

/* Ayar yoxdursa CSS-in color-mix törəməsinə yaxın vizual default */
function surfaceDefaults(value: StorefrontAppearance): Record<SurfaceTokenKey, string> {
  const resolved = storefrontPaletteVariables(value);
  const primary = resolved['--sf-primary'];
  const secondary = resolved['--sf-secondary'];
  const canvas = mixHex(secondary, '#fbf5e8', 0.09);
  return {
    canvasColor: canvas,
    surfaceColor: mixHex(secondary, '#fffdf8', 0.04),
    inkColor: mixHex(primary, '#111a13', 0.3),
    mutedColor: mixHex(secondary, '#343e35', 0.3),
    lineColor: mixHex(secondary, canvas, 0.28),
  };
}

/* ── Tək rəng üçün ətraflı redaktor: HEX + HSL sliderlər + kontrast ── */
export function ColorTokenEditor({
  label,
  hint,
  value,
  onChange,
  textOnColor,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (hex: string) => void;
  /** Bu rəngin üzərində avtomatik seçilən mətn rəngi (--sf-on-*) */
  textOnColor?: string;
}) {
  const hsl = rgbToHsl(value);
  // HEX draft-ı baza bağlıdır: xarici dəyişiklikdə (preset klik) köhnə
  // draft avtomatik ignore olunur, effect-ə ehtiyac yoxdur.
  const [draft, setDraft] = useState<{ base: string; text: string } | null>(null);
  const shownHex = draft && draft.base === value ? draft.text : value;
  const ratioVsWhite = contrastRatio(value, '#ffffff');
  const ratioOnText = textOnColor ? contrastRatio(value, textOnColor) : null;

  const commitHex = (raw: string) => {
    const normalized = raw.trim();
    const short = /^#?[0-9a-fA-F]{3}$/.test(normalized)
      ? '#' + [...normalized.replace('#', '')].map((c) => c + c).join('')
      : normalized;
    if (/^#[0-9a-fA-F]{6}$/.test(short)) {
      onChange(short.toLowerCase());
    }
    setDraft(null);
  };

  const slider = (
    name: 'h' | 's' | 'l',
    caption: string,
    min: number,
    max: number,
    background: string,
  ) => (
    <label className="block">
      <span className="flex justify-between text-[10px] font-bold uppercase tracking-wide text-ui-muted">
        <span>{caption}</span>
        <span className="font-mono">{hsl?.[name] ?? 0}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={hsl?.[name] ?? 0}
        disabled={!hsl}
        onChange={(e) => {
          if (!hsl) return;
          const next = { ...hsl, [name]: Number(e.target.value) };
          onChange(hslToHex(next.h, next.s, next.l));
        }}
        className="mt-0.5 h-2 w-full cursor-pointer appearance-none rounded-full outline-none [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow"
        style={{ background }}
        aria-label={`${label} ${caption}`}
      />
    </label>
  );

  return (
    <div className="rounded-ui-sm border border-ui-line bg-ui-surface p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-ui-ink">{label}</p>
          {hint && <p className="text-[11px] text-ui-muted">{hint}</p>}
        </div>
        {/* Rəng seçici */}
        <label
          className="relative h-10 w-14 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-ui-line shadow-inner"
          style={{ backgroundColor: value }}
          title="Rəng seç"
        >
          <Pipette className="pointer-events-none absolute inset-0 m-auto h-4 w-4 text-white/90 mix-blend-difference" aria-hidden="true" />
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={`${label} — rəng seçici`}
          />
        </label>
      </div>

      {/* HEX + sürüşdürülənlər */}
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <input
          value={shownHex}
          onChange={(e) => setDraft({ base: value, text: e.target.value })}
          onBlur={(e) => commitHex(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitHex((e.target as HTMLInputElement).value);
          }}
          spellCheck={false}
          maxLength={7}
          className="w-full rounded-lg border border-ui-line bg-ui-tint px-3 py-1.5 font-mono text-xs font-bold uppercase text-ui-ink outline-none focus:border-ui-brand"
          aria-label={`${label} HEX dəyəri`}
          placeholder="#000000"
        />
        <span className="rounded-md bg-ui-tint px-2 py-1 font-mono text-[10px] text-ui-muted">
          {value}
        </span>
      </div>

      <div className="mt-3 space-y-2">
        {slider('h', 'Çalar', 0, 360, `linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)`)}
        {slider('s', 'Doygunluq', 0, 100, `linear-gradient(to right, hsl(${hsl?.h ?? 0} 0% ${hsl?.l ?? 50}%), hsl(${hsl?.h ?? 0} 100% ${hsl?.l ?? 50}%))`)}
        {slider('l', 'İşıqlıq', 0, 100, `linear-gradient(to right, hsl(${hsl?.h ?? 0} ${hsl?.s ?? 50}% 0%), hsl(${hsl?.h ?? 0} ${hsl?.s ?? 50}% 50%), hsl(${hsl?.h ?? 0} ${hsl?.s ?? 50}% 100%))`)}
      </div>

      {/* Metainfo: üzərindəki mətn + kontrast */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
        {textOnColor && (
          <span
            className="inline-flex items-center gap-1 rounded-md border border-ui-line px-2 py-1 font-semibold"
            style={{ backgroundColor: value, color: textOnColor }}
          >
            Aa
            <span className="font-mono">{textOnColor}</span>
          </span>
        )}
        <span
          className={`rounded-md px-2 py-1 font-semibold ${
            ratioVsWhite >= 4.5
              ? 'bg-emerald-50 text-emerald-700'
              : ratioVsWhite >= 3
                ? 'bg-amber-50 text-amber-700'
                : 'bg-rose-50 text-rose-700'
          }`}
          title="Ağ fon üzərində WCAG kontrast nisbəti"
        >
          Kontrast {ratioVsWhite.toFixed(1)}:1
        </span>
        {ratioOnText !== null && (
          <span className="text-ui-muted">
            Sənəddə {ratioOnText.toFixed(1)}:1
          </span>
        )}
      </div>
    </div>
  );
}

export function PalettePresetPicker({
  value,
  presets,
  onChange,
  title = 'Rəng presetləri',
  description = 'Palitranı seçin və ya hər rəngi ayrıca incə tənzimləyin. Dəyişikliklər «Saxla» düyməsindən sonra yayımlanır.',
}: {
  value: StorefrontAppearance;
  presets: readonly PalettePreset[];
  onChange: (colors: PalettePatch) => void;
  title?: string;
  description?: string;
}) {
  const group = useId();
  const [copied, setCopied] = useState(false);
  const swatches = paletteSwatches(value);
  const signature = swatches.map((swatch) => swatch.color).join('/');
  const options = presets.map((preset) => ({
    ...preset,
    swatches: paletteSwatches(preset.colors),
  }));
  const active = options.find(
    (option) => option.swatches.map((swatch) => swatch.color).join('/') === signature,
  );

  const resolved = storefrontPaletteVariables(value);
  const surfaceFallbacks = surfaceDefaults(value);
  const tokenValue = (key: TokenKey) =>
    resolved[`--sf-${key.replace('Color', '').toLowerCase()}` as keyof typeof resolved] as string;
  const onColor = (key: TokenKey) =>
    resolved[`--sf-on-${key.replace('Color', '').toLowerCase()}` as keyof typeof resolved] as string;

  const cssSnippet = [
    ':root {',
    ...PALETTE_TOKENS.map(
      (t) => `  ${t.cssVar}: ${tokenValue(t.key)};`,
    ),
    '  --sf-on-primary: #…; /* avtomatik */',
    '}',
  ].join('\n');

  const copyCss = async () => {
    try {
      await navigator.clipboard.writeText(cssSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard icazəsi yoxdur */
    }
  };

  return (
    <Card variant="soft" padding="lg" className="ui-section-stack">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <SectionTitle as="h3" id={`${group}-title`} className="flex items-center gap-2">
            <Palette size={22} aria-hidden="true" /> {title}
          </SectionTitle>
          <p className="ui-section-intro mt-2">{description}</p>
        </div>
        <div className="flex items-center gap-2">
          <p className="rounded-ui-sm bg-ui-tint px-3 py-2 text-sm font-semibold text-ui-ink" role="status">
            {active?.name ?? 'Fərdi palitra'}
          </p>
          <button
            type="button"
            onClick={() => onChange({ ...defaultStorefrontPalette })}
            className="inline-flex items-center gap-1.5 rounded-ui-sm border border-ui-line bg-ui-surface px-3 py-2 text-xs font-bold text-ui-ink transition-colors hover:bg-ui-tint"
            title="Bütün rəngləri standart palitraya qaytar"
          >
            <RotateCcw size={13} aria-hidden="true" /> Sıfırla
          </button>
        </div>
      </header>

      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {/* Preset seçimi */}
        <div className="grid min-w-0 gap-4">
          <fieldset className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2" aria-labelledby={`${group}-title`}>
            {options.map((option) => (
              <label key={option.id} className="relative min-w-0 cursor-pointer">
                <input
                  type="radio"
                  name={group}
                  checked={active?.id === option.id}
                  onChange={() => onChange(option.colors)}
                  className="peer sr-only"
                />
                <span className="grid h-full gap-2 rounded-ui-sm border border-ui-line bg-ui-surface p-3 text-ui-ink transition-colors duration-ui peer-checked:border-ui-brand peer-checked:bg-ui-tint peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ui-brand motion-reduce:transition-none">
                  <span aria-hidden="true" className="grid h-5 grid-cols-3 overflow-hidden rounded-ui-sm border border-ui-line">
                    {option.swatches.map((swatch) => (
                      <span key={swatch.label} style={{ backgroundColor: swatch.color }} />
                    ))}
                  </span>
                  <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                    {option.name}{' '}
                    {active?.id === option.id && <Check size={16} aria-hidden="true" />}
                  </span>
                  <span className="text-xs text-ui-muted">{option.description}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {/* Ətraflı token redaktoru */}
          <div className="grid min-w-0 gap-3 sm:grid-cols-1">
            <p className="text-xs font-bold uppercase tracking-wide text-ui-muted">
              Ətraflı tənzimləmə
            </p>
            {PALETTE_TOKENS.map((token) => (
              <ColorTokenEditor
                key={token.key}
                label={token.label}
                hint={token.hint}
                value={tokenValue(token.key)}
                textOnColor={onColor(token.key)}
                onChange={(hex) => onChange({ [token.key]: hex })}
              />
            ))}

            {/* Qabaqcıl səth/mətn rəngləri */}
            <details className="group rounded-ui-sm border border-ui-line bg-ui-surface">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-xs font-bold text-ui-ink [&::-webkit-details-marker]:hidden">
                <span>
                  Səth və mətn rəngləri
                  <span className="ml-2 font-medium text-ui-muted">qabaqcıl</span>
                </span>
                <span className="text-ui-muted transition-transform group-open:rotate-180">▾</span>
              </summary>
              <div className="grid gap-3 border-t border-ui-line p-3">
                <p className="text-[11px] leading-5 text-ui-muted">
                  Boşdursa rənglər brend palitrasından avtomatik törəyir. «Avto»ya
                  basaraq hər birini yenidən avtomatik rejimə qaytarmaq olar.
                </p>
                {SURFACE_COLOR_TOKENS.map((token) => {
                  const configured = value[token.key];
                  const shown =
                    typeof configured === 'string' && configured
                      ? configured
                      : surfaceFallbacks[token.key];
                  return (
                    <div key={token.key} className="relative">
                      <ColorTokenEditor
                        label={token.label}
                        hint={token.hint}
                        value={shown}
                        onChange={(hex) => onChange({ [token.key]: hex })}
                      />
                      {typeof configured === 'string' && configured && (
                        <button
                          type="button"
                          onClick={() => onChange({ [token.key]: undefined })}
                          className="absolute right-3 top-3 rounded-md border border-ui-line bg-ui-surface/90 px-2 py-1 text-[10px] font-bold text-ui-muted backdrop-blur transition-colors hover:bg-ui-tint hover:text-ui-ink"
                          title="Avtomatik (brend palitrasından törəsin)"
                        >
                          Avto
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          </div>
        </div>

        {/* Önbaxış + CSS dəyişənləri */}
        <div className="grid min-w-0 gap-3">
          <StorefrontAppearancePreview settings={value} />
          <dl className="grid gap-2 rounded-ui-sm border border-ui-line bg-ui-surface p-3">
            {swatches.map((swatch) => (
              <div key={swatch.label} className="flex items-center justify-between gap-2 text-sm">
                <dt>{swatch.label}</dt>
                <dd className="flex items-center gap-2 font-mono text-xs text-ui-muted">
                  <span
                    aria-hidden="true"
                    className="size-4 rounded-full border border-ui-line"
                    style={{ backgroundColor: swatch.color }}
                  />
                  {swatch.color.toUpperCase()}
                </dd>
              </div>
            ))}
          </dl>
          <details className="rounded-ui-sm border border-ui-line bg-ui-surface p-3">
            <summary className="cursor-pointer text-xs font-bold text-ui-ink">
              CSS dəyişənləri
            </summary>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-ui-tint p-2 font-mono text-[10px] leading-5 text-ui-muted">
              {cssSnippet}
            </pre>
            <button
              type="button"
              onClick={() => void copyCss()}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-ui-line px-2.5 py-1.5 text-[11px] font-bold text-ui-ink hover:bg-ui-tint"
            >
              <Copy size={12} aria-hidden="true" /> {copied ? 'Kopyalandı' : 'Kopyala'}
            </button>
          </details>
        </div>
      </div>
    </Card>
  );
}
