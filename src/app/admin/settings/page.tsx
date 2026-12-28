"use client";
import { freeDeliveryPromotion, introductoryPromotion } from '@/lib/storefront/promotions';
import { PalettePresetPicker } from '@/components/admin/PalettePresetPicker';
import { storefrontPalettePresets } from '@/lib/storefront/palette-presets';
import { storefrontFontOptions } from '@/lib/storefront/appearance';
import { defaultStorefrontPalette } from '@/lib/storefront/palette';
import { defaultDeliveryPolicy, defaultIntroOffer, type IntroOfferSettings } from '@/lib/commerce/delivery';
import { adminRequest, adminFetch } from "@/lib/fetch-admin";
import { StorefrontAppearancePreview } from '@/components/admin/StorefrontAppearancePreview';
import { PendingChangesGuard } from "@/components/common/PendingChangesGuard";
import { SettingsReview, SettingsReadiness } from "@/components/admin/SettingsReview";
import { SettingsActionBar, SettingsNavigator, SettingsWorkspaceHeader } from "@/components/admin/SettingsWorkspace";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { AdminSecuritySettings } from "@/components/admin/AdminSecuritySettings";
import Link from "next/link";
import { settingsPatchSchema } from "@/lib/settings/contracts";
import { settingChanges, storefrontSettingChanges, storefrontSettingsPatch, updateStorefrontDraft, prepareStorefrontDraft } from "@/lib/settings/draft";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminAppearance } from "@/hooks/useAdminAppearance";

import React, {
  useState,
  useCallback,
  useMemo,
  useEffect,
  useRef,
} from "react";
import { motion, MotionConfig } from "framer-motion";
import {
  Settings,
  ArrowRight,
  Globe,
  DollarSign,
  User,
  Shield,
  Palette,
  Eye,
  Phone,
  Mail,
  Clock,
  Percent,
  RefreshCw,
  Database,
  Download,
  Save,
  Check,
  Info,
  Layout,
  FileText,
  Image as ImageIcon,
  Link as LinkIcon,
  Plus,
  X,
  MoveUp,
  MoveDown,
  Share2,
  Navigation,
  Sparkles,
  Type,
  Layers,
  Zap,
  BarChart3,
  Upload,
  Award,
  Grid,
  Search,
  Tag,
  Star,
  MessageSquare,
  HelpCircle,
  Code,
  Monitor,
  ToggleLeft,
  ShoppingBag,
  Menu,
  Globe2,
  Megaphone,
} from "lucide-react";

import { useApp } from "@/lib/store";
import type { AdminUIState, StorefrontConfig } from "@/lib/types";
import { Button } from "@/components/atoms/button";
import { IconButton } from "@/components/atoms/icon-button";
import { Card } from "@/components/atoms/card";
import { Input } from "@/components/atoms/input";
import { Select } from "@/components/atoms/select";
import { Switch } from "@/components/atoms/switch";
import { Textarea } from "@/components/atoms/textarea";


// =========================================================
//   Section Header (səhifə üçün reusable)
// =========================================================
const SectionHeader: React.FC<{
  icon?: React.ElementType;
  title: string;
  subtitle?: string;
}> = ({ icon: Icon, title, subtitle }) => (
  <motion.div
    className="mb-2 flex items-start gap-3 border-b border-slate-100 pb-2"
    initial={{ x: -10, opacity: 0 }}
    animate={{ x: 0, opacity: 1 }}
    transition={{ delay: 0.05 }}
  >
    {Icon && (
      <span className="mt-[2px] flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
        <Icon className="h-4 w-4" />
      </span>
    )}
    <div>
      <h2 className="text-2xl font-extrabold text-slate-900">{title}</h2>
      {subtitle && (
        <p className="text-xs text-slate-500 mt-[2px]">{subtitle}</p>
      )}
    </div>
  </motion.div>
);

// =========================================================
//   Sticky Action Bar
// =========================================================
const StickyActionBar: React.FC<{
  leftContent?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ leftContent, children }) => (
  <motion.div
    initial={{ y: 20, opacity: 0 }}
    animate={{ y: 0, opacity: 1 }}
    className="sticky bottom-0 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50/90 via-white to-amber-50/80 px-4 py-3 backdrop-blur"
  >
    <div className="flex items-center gap-2 text-xs text-slate-500">
      {leftContent}
    </div>
    <div className="flex items-center gap-2">{children}</div>
  </motion.div>
);

// =========================================================
//   Array Editor (mürəkkəb siyahı redaktəsi)
// =========================================================
type ArrayEditorProps<T> = {
  items: T[];
  onChange: (items: T[]) => void;
  renderItem: (
    item: T,
    index: number,
    onUpdate: (item: T) => void,
    onRemove: () => void,
    onMoveUp: () => void,
    onMoveDown: () => void
  ) => React.ReactNode;
  addLabel: string;
  onAdd: () => void;
};

const ArrayEditor = <T,>({
  items,
  onChange,
  renderItem,
  addLabel,
  onAdd,
}: ArrayEditorProps<T>) => (
  <div className="space-y-3">
    {items.map((item, index) => (
      <div key={index}>
        {renderItem(
          item,
          index,
          (updatedItem) => {
            const newItems = [...items] as T[];
            newItems[index] = updatedItem as T;
            onChange(newItems);
          },
          () => {
            const newItems = items.filter((_, i) => i !== index);
            onChange(newItems);
          },
          () => {
            if (index > 0) {
              const newItems = [...items] as T[];
              const temp = newItems[index - 1];
              newItems[index - 1] = newItems[index];
              newItems[index] = temp;
              onChange(newItems);
            }
          },
          () => {
            if (index < items.length - 1) {
              const newItems = [...items] as T[];
              const temp = newItems[index];
              newItems[index] = newItems[index + 1];
              newItems[index + 1] = temp;
              onChange(newItems);
            }
          }
        )}
      </div>
    ))}
    <Button
      onClick={onAdd}
      variant="secondary"
      className="w-full justify-center border-dashed"
    >
      <Plus className="h-4 w-4" />
      {addLabel}
    </Button>
  </div>
);

// =========================================================
//   Color Picker
// =========================================================
const ColorPicker: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  helperText?: string;
}> = ({ label, value, onChange, helperText }) => (
  <div className="space-y-[0.25rem]">
    <label className="block text-[0.75rem] font-semibold text-slate-600">
      {label}
    </label>
    <div className="flex items-center gap-3">
      <div className="relative">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-14 cursor-pointer rounded-lg border-2 border-slate-200 bg-transparent"
        />
      </div>
      <Input
        value={value}
        onChange={(val) => onChange(val)}
        className="flex-1"
        placeholder="#16a34a"
      />
    </div>
    {helperText && (
      <p className="mt-[0.2rem] text-[0.6875rem] text-slate-500">
        {helperText}
      </p>
    )}
  </div>
);

// =========================================================
//   SETTINGS TABS TİPİ
// =========================================================
type SettingTab = {
  id: string;
  label: string;
  icon: React.ElementType;
  component: React.FC<{
    localStorefrontConfig: StorefrontConfig & {
      vatRate?: number;
      contactPhone?: string;
      contactEmail?: string;
      shippingFee?: number;
      locale?: string;
      productViewMode?: string;
      productsPerPage?: string;
      defaultSort?: string;
      gridColumns?: string;
      showProductDescription?: boolean;
      showStockQuantity?: boolean;
      showAddToCartNotification?: boolean;
      metaDescription?: string;
      metaKeywords?: string[];
      ogImage?: string;
      googleAnalyticsId?: string;
      gtmId?: string;
      customAnalyticsCode?: string;
      mainNavigation?: Array<{ label: string; href: string; icon?: string }>;
      categoryNavigation?: Array<{
        label: string;
        href: string;
        icon: string;
      }>;
      testimonials?: Array<{
        name: string;
        role?: string;
        text: string;
        rating?: number;
        avatar?: string;
      }>;
      faq?: Array<{ question: string; answer: string }>;
      maintenanceMode?: boolean;
      maintenanceMessage?: string;
      customCss?: string;
      customJs?: string;
      showAnnouncementBanner?: boolean;
      announcementText?: string;
      announcementColor?: string;
      dailyReport?: StorefrontConfig['dailyReport'];
    };
    setLocalStorefrontConfig: React.Dispatch<
      React.SetStateAction<
        StorefrontConfig & {
          vatRate?: number;
          contactPhone?: string;
          contactEmail?: string;
          shippingFee?: number;
          locale?: string;
          productViewMode?: string;
          productsPerPage?: string;
          defaultSort?: string;
          gridColumns?: string;
          showProductDescription?: boolean;
          showStockQuantity?: boolean;
          showAddToCartNotification?: boolean;
          metaDescription?: string;
          metaKeywords?: string[];
          ogImage?: string;
          googleAnalyticsId?: string;
          gtmId?: string;
          customAnalyticsCode?: string;
          mainNavigation?: Array<{
            label: string;
            href: string;
            icon?: string;
          }>;
          categoryNavigation?: Array<{
            label: string;
            href: string;
            icon: string;
          }>;
          testimonials?: Array<{
            name: string;
            role?: string;
            text: string;
            rating?: number;
            avatar?: string;
          }>;
          faq?: Array<{ question: string; answer: string }>;
          maintenanceMode?: boolean;
          maintenanceMessage?: string;
          customCss?: string;
          customJs?: string;
          showAnnouncementBanner?: boolean;
          announcementText?: string;
          announcementColor?: string;
        }
      >
    >;
    localUIState: AdminUIState;
    setLocalUIState: React.Dispatch<React.SetStateAction<AdminUIState>>;
    onSave: () => void;
    isSaving: boolean;
    hasUnsavedChanges: boolean;
  }>;
};

// =========================================================
//   1. General Settings
// =========================================================
function DeliverySettings({ policy, onChange }: {
  policy: typeof defaultDeliveryPolicy;
  onChange: (policy: typeof defaultDeliveryPolicy) => void;
}) {
  const fieldClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2";
  return (
    <fieldset className="space-y-4 rounded-xl border border-ui-line p-4">
      <legend className="px-2 font-semibold">Çatdırılma</legend>
      <div className="grid gap-4 md:grid-cols-3">
        <label className="space-y-1 text-sm">
          <span>Haqqın növü</span>
          <select className={fieldClass} value={policy.mode} onChange={event => {
            const mode = event.target.value === 'percentage' ? 'percentage' : 'fixed';
            onChange({ ...policy, mode, amount: mode === 'percentage' ? Math.min(policy.amount, 100) : policy.amount });
          }}>
            <option value="fixed">Sabit məbləğ (AZN)</option>
            <option value="percentage">Məhsul cəminin faizi</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>{policy.mode === 'fixed' ? 'Çatdırılma haqqı (AZN)' : 'Çatdırılma faizi (%)'}</span>
          <input className={fieldClass} type="number" min={0} max={policy.mode === 'percentage' ? 100 : 10000} step="0.01"
            value={policy.amount} onChange={event => onChange({ ...policy, amount: Number(event.target.value) })} />
        </label>
        <label className="space-y-1 text-sm">
          <span>MİDA və Kristal kampaniyasının başlanğıcı</span>
          <input className={fieldClass} type="date" value={policy.campaignStart}
            onChange={event => onChange({ ...policy, campaignStart: event.target.value })} />
        </label>
      </div>
      <p className="text-sm text-slate-600">Tarix seçildikdə MİDA və Kristal ünvanlarına Bakı vaxtı ilə bir təqvim ayı pulsuz çatdırılır. Tarix boş olduqda kampaniya deaktivdir.</p>
      <p className="text-sm text-slate-600">Məhsul cəmi 50 ₼-dən çox olan sifarişlərə çatdırılma pulsuzdur. İlk-müştəri kampaniyası aşağıdakı bölmədən idarə olunur.</p>
    </fieldset>
  );
}

function IntroOfferSettings({ offer, onChange }: {
  offer: IntroOfferSettings;
  onChange: (offer: IntroOfferSettings) => void;
}) {
  const fieldClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2";
  return (
    <fieldset className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
      <legend className="px-2 font-semibold">İlk-müştəri kampaniyası</legend>
      <div className="grid gap-4 md:grid-cols-3">
        <label className="flex items-center gap-3 text-sm md:col-span-3">
          <input
            type="checkbox"
            className="h-4 w-4 accent-emerald-700"
            checked={offer.enabled}
            onChange={event => onChange({ ...offer, enabled: event.target.checked })}
          />
          <span>Kampaniya aktivdir</span>
        </label>
        <label className="space-y-1 text-sm">
          <span>Endirimli sifariş sayı</span>
          <input className={fieldClass} type="number" min={1} max={20}
            value={offer.orderLimit}
            onChange={event => onChange({ ...offer, orderLimit: Math.max(1, Math.min(20, Math.round(Number(event.target.value) || 1))) })} />
          <small className="text-[11px] text-slate-400">Neçə çatdırılmış sifarişə endirim+pulsuz çatdırılma verilsin</small>
        </label>
        <label className="space-y-1 text-sm">
          <span>Endirim faizi (%)</span>
          <input className={fieldClass} type="number" min={0} max={90} step={1}
            value={offer.discountPercent}
            onChange={event => onChange({ ...offer, discountPercent: Math.max(0, Math.min(90, Number(event.target.value) || 0)) })} />
        </label>
        <label className="space-y-1 text-sm">
          <span>Pulsuz çatdırılma minimumu (₼)</span>
          <input className={fieldClass} type="number" min={0} max={10000} step={0.5}
            value={offer.freeDeliveryMin}
            onChange={event => onChange({ ...offer, freeDeliveryMin: Math.max(0, Number(event.target.value) || 0) })} />
          <small className="text-[11px] text-slate-400">0 = minimum yoxdur; səbət məbləği buna ≥ olmalıdır</small>
        </label>
      </div>
      <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-slate-600">
        <li>Yalnız <strong>giriş etmiş müştərilər</strong> üçün keçərlidir — qonaq sifarişlərə şamil olunmur.</li>
        <li>“Sifariş” sayı yalnız <strong>DELIVERED (çatdırılmış)</strong> statuslu sifarişləri sayır.</li>
        <li>Pulsuz çatdırılma yalnız səbət məbləği minimum həddi keçdikdə aktivləşir.</li>
        <li>Endirim səbətin məhsul cəminə (subtotal) tətbiq olunur; çatdırılma ayrıca hesablanır.</li>
      </ul>
    </fieldset>
  );
}

const GeneralSettings: SettingTab["component"] = ({
  localStorefrontConfig,
  setLocalStorefrontConfig,
  onSave,
  isSaving,
  hasUnsavedChanges,
}) => (
  <div className="space-y-6">
    <SectionHeader
      icon={Settings}
      title="Ümumi Tənzimləmələr"
      subtitle="Əlaqə məlumatları, dil və əsas valyuta üstünlükləri."
    />

    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Input
        label="Əlaqə E-poçtu"
        type="email"
        value={localStorefrontConfig.contactEmail || ""}
        onChange={(val) =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            contactEmail: val,
          }))
        }
        placeholder="info@yaylaq.az"
        icon={<Mail className="h-4 w-4" />}
      />
      <Input
        label="Əlaqə Nömrəsi"
        value={localStorefrontConfig.contactPhone || ""}
        onChange={(val) =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            contactPhone: val,
          }))
        }
        placeholder="+994 50 XXX XX XX"
        icon={<Phone className="h-4 w-4" />}
      />
      <Input
        label="Mağaza Lokalı (Dil)"
        value={localStorefrontConfig.locale || "az-AZ"}
        onChange={(val) =>
          setLocalStorefrontConfig((s) => ({ ...s, locale: val }))
        }
        icon={<Globe className="h-4 w-4" />}
        helper="Format: en-US, az-AZ, tr-TR. Tarix və pul formatına təsir edir."
      />
      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-600">
          Əsas Valyuta
        </label>
        <select
          value={localStorefrontConfig.currency || "AZN"}
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              currency: e.target.value as StorefrontConfig["currency"],
            }))
          }
          className="h-10 w-full rounded-xl border border-ui-line bg-white/80 px-3 py-2 text-sm text-slate-800 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
        >
          <option value="AZN">₼ AZN (Manat)</option>
          <option value="USD">$ USD (Dollar)</option>
          <option value="EUR">€ EUR (Avro)</option>
        </select>
        <p className="mt-[0.2rem] text-[0.6875rem] text-slate-500">
          Bu seçim dashboard, sifariş və məhsul qiymətlərində istifadə
          olunan default valyutanı təyin edir.
        </p>
      </div>
    </div>

    <div className="mt-2 rounded-2xl border border-ui-line bg-slate-50/80 p-3 text-xs text-slate-600 flex items-start gap-2">
      <Info className="h-4 w-4 text-emerald-500 mt-[2px]" />
      <div>
        <div className="font-semibold mb-[2px]">Canlı ön-baxış</div>
        <p>
          Dil:{" "}
          <span className="font-medium">
            {localStorefrontConfig.locale || "az-AZ"}
          </span>{" "}
          — Valyuta:{" "}
          <span className="font-medium">
            {localStorefrontConfig.currency || "AZN"}
          </span>
        </p>
        <p className="mt-[2px]">
          Məs: məhsul qiyməti <span className="font-semibold">12.50</span> →{" "}
          <span className="font-semibold">
            {localStorefrontConfig.currency === "USD"
              ? "$12.50"
              : localStorefrontConfig.currency === "EUR"
              ? "€12.50"
              : "12.50 ₼"}
          </span>
        </p>
      </div>
    </div>

    <StickyActionBar
      leftContent={
        <>
          <Eye className="h-4 w-4 text-emerald-500" />
          <span>
            Dəyişikliklər admin panelinə və storefront görünüşünə təsir
            edəcək.
          </span>
        </>
      }
    >
      {hasUnsavedChanges && !isSaving && (
        <span className="text-xs font-medium text-amber-700">
          ● Yadda saxlanmamış dəyişikliklər var
        </span>
      )}
      <Button
        onClick={onSave}
        variant="primary"
        disabled={isSaving || !hasUnsavedChanges}
      >
        <Save className="h-4 w-4" />
        {isSaving ? "Yadda saxlanılır…" : "Dəyişiklikləri yadda saxla"}
      </Button>
    </StickyActionBar>
  </div>
);

// =========================================================
//   2. Storefront & Finance Settings
// =========================================================
const StoreFinanceSettings: SettingTab["component"] = ({
  localStorefrontConfig,
  setLocalStorefrontConfig,
  onSave,
  isSaving,
  hasUnsavedChanges,
}) => (
  <div className="space-y-6">
    <SectionHeader
      icon={DollarSign}
      title="Mağaza & Maliyyə Tənzimləmələri"
      subtitle="ƏDV, çatdırılma haqları və maliyyə vizualları."
    />

    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Input
        label="ƏDV Dərəcəsi (Vergi)"
        type="number"
        value={localStorefrontConfig.vatRate ?? 0}
        onChange={(val) =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            vatRate: parseFloat(val || "0"),
          }))
        }
        placeholder="0.18"
        helper="0.18 = 18%"
        icon={<Percent className="h-4 w-4" />}
      />
    </div>
    <DeliverySettings
      policy={localStorefrontConfig.deliveryPolicy ?? defaultDeliveryPolicy}
      onChange={(deliveryPolicy) => setLocalStorefrontConfig(config => ({ ...config, deliveryPolicy }))}
    />
    <IntroOfferSettings
      offer={localStorefrontConfig.introOffer ?? defaultIntroOffer}
      onChange={(introOffer) => setLocalStorefrontConfig(config => ({ ...config, introOffer }))}
    />
    <Input
      label="Mağazadan təhvil üçün iş saatları"
      value={localStorefrontConfig.working_hours ?? ''}
      onChange={(working_hours) => setLocalStorefrontConfig(config => {
        const next = { ...config, working_hours };
        // "HH:MM-HH:MM" formatındadırsa storefront/footer saatlarını da sinxronlaşdır
        const openMatch = /^\s*([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)\s*$/.exec(working_hours);
        if (openMatch) {
          const o = `${openMatch[1]}:${openMatch[2]}`;
          const c = `${openMatch[3]}:${openMatch[4]}`;
          if (o < c) next.businessHours = { ...(config.businessHours ?? {}), open: o, close: c };
        }
        return next;
      })}
      placeholder="09:00-18:00"
      helper="Hər gün üçün saat aralığı. Məsələn, 09:00-18:00. Footer və mağaza saatları ilə sinxronlaşır."
      icon={<Clock className="h-4 w-4" />}
    />



    <div className="rounded-2xl border border-emerald-100 bg-white/90 p-4 shadow-sm">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-1">
        <BarChart3 className="h-4 w-4 text-emerald-600" /> Hesabat & Büdcə
      </h3>
      <p className="mb-4 text-xs leading-6 text-slate-500">
        /admin/summary/daily səhifəsindəki xəbərdarlıqlar, büdcə bölgüsü və proqnoz bu dəyərlərlə işləyir.
      </p>
      {(() => {
        const report = localStorefrontConfig.dailyReport ?? {};
        const setReport = (patch: Partial<NonNullable<typeof report>>) =>
          setLocalStorefrontConfig((s) => ({ ...s, dailyReport: { ...report, ...patch } }));
        const numField = (key: keyof NonNullable<typeof report>, label: string, helper: string, min: number, max: number, step = 1) => (
          <label key={key} className="space-y-1 text-sm">
            <span>{label}</span>
            <input
              className="w-full rounded-ui-sm border border-ui-line bg-ui-surface px-3 py-2"
              type="number" min={min} max={max} step={step}
              value={report[key] ?? ''}
              onChange={(e) => setReport({ [key]: e.target.value === '' ? undefined : Number(e.target.value) } as Partial<NonNullable<typeof report>>)}
            />
            <small className="text-[11px] text-slate-400">{helper}</small>
          </label>
        );
        return (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="space-y-1 text-sm md:col-span-3">
              <span>Yeni mal büdcəsi — aylıq xalis mənfəətin neçə faizi (10–30%)</span>
              <input
                type="range" min={10} max={30} step={1}
                value={Math.min(30, Math.max(10, report.budgetPercent ?? 20))}
                onChange={(e) => setReport({ budgetPercent: Number(e.target.value) })}
                className="w-full accent-emerald-700"
                aria-label="Yeni mal büdcəsi faizi"
              />
              <span className="text-xs font-semibold text-emerald-700">{report.budgetPercent ?? 20}%</span>
            </label>
            {numField('monthlySalesTarget', 'Aylıq satış hədəfi (₼)', '0 = hədəf izlənilmir', 0, 999999999, 100)}
            {numField('marginFloor', 'Marja xəbərdarlıq həddi (%)', 'Xalis marja bundan aşağı düşərsə sarı alert', 0, 100)}
            {numField('expenseRatioLimit', 'Xərc/satış limiti (%)', 'Bu nisbətdən yuxarı xərc sarı alert verir', 1, 100)}
            {numField('spoilageLimit', 'Xarab nisbəti limiti (%)', 'Bu nisbətdən yuxarı itki qırmızı alert verir', 0, 100)}
            {numField('idleDays', 'Yatan mal müddəti (gün)', 'Bu qədər gün satılmayan mallar "yatan" sayılır', 1, 365)}
            {numField('marginTarget', 'Hədəf marja (%)', 'İnformativ göstərici', 0, 100)}
          </div>
        );
      })()}
    </div>

    <div className="settings-operation-links">
      <Link href="/admin/summary/daily"><BarChart3 size={21}/><span><strong>Günlük & dövr hesabatı</strong><small>Satış, mənfəət, büdcə və xəbərdarlıqlar</small></span><ArrowRight size={16}/></Link>
      <Link href="/admin/analytics"><BarChart3 size={21}/><span><strong>Real satış hesabatları</strong><small>Gəlir, təhvil sayı və orta sifariş məbləği</small></span><ArrowRight size={16}/></Link>
      <Link href="/admin/orders"><ShoppingBag size={21}/><span><strong>Sifariş əməliyyatları</strong><small>Gözləyən sifarişləri və ödənişləri yoxlayın</small></span><ArrowRight size={16}/></Link>
    </div>

    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 px-4 py-3 shadow-sm"
    >
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Database className="h-4 w-4 text-emerald-500" />
        <span>
          Mağaza seçimləri serverdə saxlanılır. Yekun ödəniş məbləği sifariş tamamlanarkən serverdə təsdiqlənir.
        </span>
      </div>
      <Button
        onClick={onSave}
        variant="primary"
        disabled={isSaving || !hasUnsavedChanges}
      >
        <Save className="h-4 w-4" />
        {isSaving ? "Yadda saxlanılır…" : "Dəyişiklikləri yadda saxla"}
      </Button>
    </motion.div>
  </div>
);

// =========================================================
//   3. User Preferences (AdminUIState)
// =========================================================
const UserPreferences: SettingTab["component"] = ({
  localUIState,
  setLocalUIState,
  onSave,
  isSaving,
  hasUnsavedChanges,
}) => (
  <div className="space-y-6">
    <SectionHeader
      icon={User}
      title="Admin UI Tənzimləmələri"
      subtitle="Sidebar, tema və animasiya üstünlükləri."
    />

    <div className="space-y-4">
      <Switch
        label="Desktop yan menyusu geniş olsun"
        checked={localUIState.sidebarOpen}
        onChange={(v) =>
          setLocalUIState((s) => ({
            ...s,
            sidebarOpen: v,
          }))
        }
        description="Geniş ekranlarda menyunu açıq saxlayır. Mobil menyu ayrıca açılır."
      />
      <Switch
        label="Tünd Tema (Dark Mode)"
        checked={localUIState.theme === "dark"}
        onChange={(v) =>
          setLocalUIState((s) => ({
            ...s,
            theme: v ? "dark" : "light",
          }))
        }
        description="Admin panelini gecə rejiminə uyğunlaşdır."
      />
      <p className="rounded-ui-sm border border-ui-line bg-ui-tint p-4 text-xs leading-6 text-slate-500">Bu bölmə yalnız panel mövzusunu və yan menyunu idarə edir. Mağazanın animasiya seçimləri görünüş bölməsində ayrıca saxlanılır.</p>
    </div>

    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-ui border border-ui-line bg-ui-tint px-4 py-3"
    >
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Palette className="h-4 w-4 text-emerald-500" />
        <span>
          Təsdiqdən sonra panelin mövzusu və yan menyu bu cihazda saxlanılır.
        </span>
      </div>
      <Button
        onClick={onSave}
        variant="primary"
        disabled={isSaving || !hasUnsavedChanges}
      >
        <Save className="h-4 w-4" />
        {isSaving ? "Yadda saxlanılır…" : "Dəyişiklikləri yadda saxla"}
      </Button>
    </motion.div>
  </div>
);

// =========================================================
//   4. Content Management Settings
// =========================================================
const ContentManagementSettings: SettingTab["component"] = ({
  localStorefrontConfig,
  setLocalStorefrontConfig,
  onSave,
  isSaving,
  hasUnsavedChanges,
}) => (
  <div className="space-y-6">
    <SectionHeader
      icon={Layout}
      title="Məzmun İdarəetməsi"
      subtitle="Ana səhifə, header, footer və digər statik məzmunları idarə edin."
    />

    {/* Branding & Colors */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Palette className="h-4 w-4 text-emerald-600" /> Brend məlumatları
      </h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Input
          label="Sayt Başlığı (Brend)"
          value={localStorefrontConfig.siteTitle || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              siteTitle: val,
            }))
          }
          placeholder="Yaylaq"
          helper="Bütün səhifə başlıqlarını təyin edir"
        />
        <Input
          label="Sayt Təsviri"
          value={localStorefrontConfig.siteDescription || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              siteDescription: val,
            }))
          }
          placeholder="Təbii kənd məhsulları"
          helper="SEO üçün meta description"
        />
      </div>
    </Card>

    {/* Palette presetləri + ətraflı rəng redaktoru */}
    <PalettePresetPicker value={localStorefrontConfig} presets={storefrontPalettePresets}
      onChange={colors => setLocalStorefrontConfig(current => ({ ...current, ...colors }))} />

    {/* Hero Section Link */}
    <Card variant="soft" padding="md">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Ana səhifə düzülüşü
            </h3>
            <p className="text-xs text-slate-500">
              Ana səhifənin görünüşünü idarə edin
            </p>
          </div>
        </div>
        <Link
          href="/admin/settings/home-layout"
          className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-lg text-sm font-bold hover:from-emerald-700 hover:to-teal-700 transition-all shadow-lg shadow-emerald-500/20"
        >
          <Settings className="w-4 h-4" />
          Konfiqurasiya
        </Link>
      </div>
    </Card>

    {/* Logo & Branding */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <ImageIcon className="h-4 w-4 text-emerald-600" /> Logo və Brendinq
      </h3>
      <div className="space-y-4">
        <Input
          label="Logo URL"
          value={localStorefrontConfig.logoUrl || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              logoUrl: val,
            }))
          }
          placeholder="/yaylaq-mark.jpg"
          icon={<ImageIcon className="h-4 w-4" />}
          helper="Saytınızın loqosu"
        />
        <Input
          label="Favicon URL"
          value={localStorefrontConfig.faviconUrl || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              faviconUrl: val,
            }))
          }
          placeholder="/favicon.ico"
          icon={<ImageIcon className="h-4 w-4" />}
          helper="Brauzer tab ikonu"
        />
      </div>
    </Card>

    {/* Navigation Links */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Navigation className="h-4 w-4 text-emerald-600" /> Naviqasiya
        Linkləri
      </h3>
      <ArrayEditor
        items={localStorefrontConfig.navItems || []}
        onChange={(items) =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            navItems: items,
          }))
        }
        addLabel="Link Əlavə Et"
        onAdd={() =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            navItems: [
              ...(s.navItems || []),
              { label: "", href: "", icon: "" },
            ],
          }))
        }
        renderItem={(
          item,
          index,
          onUpdate,
          onRemove,
          onMoveUp,
          onMoveDown
        ) => (
          <div className="flex gap-2 items-start">
            <div className="flex-1 space-y-2">
              <Input
                label={`Link ${index + 1} Adı`}
                value={item.label}
                onChange={(val) => onUpdate({ ...item, label: val })}
                placeholder="Məhsullar"
              />
              <Input
                label={`Link ${index + 1} URL`}
                value={item.href}
                onChange={(val) => onUpdate({ ...item, href: val })}
                placeholder="/products"
                icon={<LinkIcon className="h-4 w-4" />}
              />
              <Input
                label={`Link ${index + 1} İkon`}
                value={item.icon || ""}
                onChange={(val) => onUpdate({ ...item, icon: val })}
                placeholder="package"
                helper="Lucide icon adı"
              />
            </div>
            <div className="flex flex-col gap-1">
              <IconButton icon={<MoveUp className="h-4 w-4" />} onClick={onMoveUp} disabled={index === 0} aria-label="Yuxarı köçür" tone="neutral" size="sm" />
              <IconButton icon={<MoveDown className="h-4 w-4" />} onClick={onMoveDown} disabled={index === (localStorefrontConfig.navItems?.length || 0) - 1} aria-label="Aşağı köçür" tone="neutral" size="sm" />
              <IconButton icon={<X className="h-4 w-4" />} onClick={onRemove} aria-label="Sil" tone="red" size="sm" />
            </div>
          </div>
        )}
      />
    </Card>

    {/* Premium SEO */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <BarChart3 className="h-4 w-4 text-emerald-600" /> Premium SEO
        (Expert Level)
      </h3>
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Meta Title"
            value={localStorefrontConfig.metaTitle || ""}
            onChange={(val) =>
              setLocalStorefrontConfig((s) => ({
                ...s,
                metaTitle: val,
              }))
            }
            placeholder="Yaylaq - Təbii Kənd Məhsulları"
            helper="SEO başlıq (60-70 simvol)"
          />
          <Input
            label="Canonical URL"
            value={localStorefrontConfig.canonicalUrl || ""}
            onChange={(val) =>
              setLocalStorefrontConfig((s) => ({
                ...s,
                canonicalUrl: val,
              }))
            }
            placeholder="https://yaylaq.az"
            icon={<LinkIcon className="h-4 w-4" />}
            helper="Kanonik URL"
          />
        </div>
        <Textarea
          label="Meta Description"
          value={localStorefrontConfig.metaDescription || ""}
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              metaDescription: e.target.value,
            }))
          }
          rows={3}
          placeholder="Təbii məhsullar..."
        />
        <Textarea
          label="Meta Keywords"
          value={
            localStorefrontConfig.metaKeywords?.join(", ") || ""
          }
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              metaKeywords: e.target.value
                .split(",")
                .map((k) => k.trim())
                .filter(Boolean),
            }))
          }
          rows={2}
          placeholder="organik, təbii, kənd"
        />
        <Input
          label="OG Image"
          value={localStorefrontConfig.ogImage || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              ogImage: val,
            }))
          }
          placeholder="/og-image.jpg"
          icon={<ImageIcon className="h-4 w-4" />}
          helper="Open Graph şəkli"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Twitter Card Type"
            value={
              localStorefrontConfig.twitterCard ||
              "summary_large_image"
            }
            onChange={val => {
            if (val === 'summary' || val === 'summary_large_image' || val === 'app' || val === 'player') {
              setLocalStorefrontConfig(previous => ({ ...previous, twitterCard: val }));
            }
          }}
            placeholder="summary_large_image"
            helper="summary, summary_large_image, app, player"
          />
          <Input
            label="Twitter Site"
            value={localStorefrontConfig.twitterSite || ""}
            onChange={(val) =>
              setLocalStorefrontConfig((s) => ({
                ...s,
                twitterSite: val,
              }))
            }
            placeholder="@yaylaq"
            helper="Twitter hesab adı"
          />
        </div>
        <Textarea
          label="Robots.txt"
          value={localStorefrontConfig.robotsTxt || ""}
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              robotsTxt: e.target.value,
            }))
          }
          rows={4}
          placeholder="User-agent: *"
        />
        <Switch
          label="Sitemap Aktiv"
          checked={localStorefrontConfig.sitemapEnabled !== false}
          onChange={(v) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              sitemapEnabled: v,
            }))
          }
          description="Avtomatik sitemap generasiyası"
        />
        <Textarea
          label="Structured Data (JSON-LD)"
          value={localStorefrontConfig.structuredData || ""}
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              structuredData: e.target.value,
            }))
          }
          rows={6}
          placeholder='{ "@context": "https://schema.org" ... }'
        />
      </div>
    </Card>

    {/* Header Banners */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Share2 className="h-4 w-4 text-emerald-600" /> Promo Banner-ləri
      </h3>
      <ArrayEditor
        items={localStorefrontConfig.headerBanners || []}
        onChange={(items) =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            headerBanners: items,
          }))
        }
        addLabel="Banner Əlavə Et"
        onAdd={() =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            headerBanners: [
              ...(s.headerBanners || []),
              {
                text: "",
                color: "from-emerald-600 to-teal-600",
                link: "",
              },
            ],
          }))
        }
        renderItem={(
          banner,
          index,
          onUpdate,
          onRemove,
          onMoveUp,
          onMoveDown
        ) => (
          <div className="flex gap-2 items-start">
            <div className="flex-1 space-y-2">
              <Input
                label={`Banner ${index + 1} Mətni`}
                value={banner.text}
                onChange={(val) =>
                  onUpdate({ ...banner, text: val })
                }
                placeholder="🚀 PULSUZ çatdırılma!"
              />
              <Input
                label={`Banner ${index + 1} Rəngi`}
                value={banner.color}
                onChange={(val) =>
                  onUpdate({ ...banner, color: val })
                }
                placeholder="from-emerald-600 to-teal-600"
                helper="Boş saxlayanda mağaza palitrası işləyir. Presetlər: from-emerald-600 to-teal-600 və from-orange-500 to-red-500."
              />
              <Input
                label={`Banner ${index + 1} Linki`}
                value={banner.link || ""}
                onChange={(val) =>
                  onUpdate({ ...banner, link: val })
                }
                placeholder="/products"
                icon={<LinkIcon className="h-4 w-4" />}
              />
            </div>
            <div className="flex flex-col gap-1">
              <IconButton icon={<MoveUp className="h-4 w-4" />} onClick={onMoveUp} disabled={index === 0} aria-label="Yuxarı köçür" tone="neutral" size="sm" />
              <IconButton icon={<MoveDown className="h-4 w-4" />} onClick={onMoveDown} disabled={index === (localStorefrontConfig.headerBanners?.length || 0) - 1} aria-label="Aşağı köçür" tone="neutral" size="sm" />
              <IconButton icon={<X className="h-4 w-4" />} onClick={onRemove} aria-label="Sil" tone="red" size="sm" />
            </div>
          </div>
        )}
      />
    </Card>

    {/* Header Top Bar */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Navigation className="h-4 w-4 text-emerald-600" /> Header Top
        Bar
      </h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Input
          label="Şüar"
          value={localStorefrontConfig.headerTopBar?.tagline || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              headerTopBar: {
                ...s.headerTopBar,
                tagline: val,
              },
            }))
          }
          placeholder="Gədəbəy & Gəncə ailə təsərrüfatları"
        />
        <Input
          label="Məkan"
          value={localStorefrontConfig.headerTopBar?.location || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              headerTopBar: {
                ...s.headerTopBar,
                location: val,
              },
            }))
          }
          placeholder="Özü götürmə & Çatdırılma"
        />
        <Input
          label="İş Saatları"
          value={localStorefrontConfig.headerTopBar?.hours || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              headerTopBar: {
                ...s.headerTopBar,
                hours: val,
              },
            }))
          }
          placeholder="Hər gün 09:00 - 21:00"
        />
      </div>
    </Card>

    {/* Footer */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <FileText className="h-4 w-4 text-emerald-600" /> Footer
      </h3>
      <div className="space-y-4">
        <Textarea
          label="Haqqında Mətni"
          value={localStorefrontConfig.footerAboutText || ""}
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              footerAboutText: e.target.value,
            }))
          }
          rows={3}
          placeholder="Təbii kənd məhsulları..."
        />
        <Input
          label="Copyright Mətni"
          value={localStorefrontConfig.footerCopyright || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              footerCopyright: val,
            }))
          }
          placeholder="© 2024 Yaylaq"
        />
        <div>
          <label className="block text-[0.75rem] font-semibold text-slate-600 mb-2">
            Sürətli Keçidlər
          </label>
          <ArrayEditor
            items={localStorefrontConfig.footerQuickLinks || []}
            onChange={(items) =>
              setLocalStorefrontConfig((s) => ({
                ...s,
                footerQuickLinks: items,
              }))
            }
            addLabel="Keçid Əlavə Et"
            onAdd={() =>
              setLocalStorefrontConfig((s) => ({
                ...s,
                footerQuickLinks: [
                  ...(s.footerQuickLinks || []),
                  { label: "", href: "" },
                ],
              }))
            }
            renderItem={(
              link,
              _index,
              onUpdate,
              onRemove
            ) => (
              <div className="flex gap-2 items-start">
                <div className="flex-1 grid grid-cols-2 gap-2">
                  <Input
                    label="Etiket"
                    value={link?.label || ""}
                    onChange={(val) =>
                      onUpdate({ ...link, label: val })
                    }
                    placeholder="Ana Səhifə"
                  />
                  <Input
                    label="Link"
                    value={link?.href || ""}
                    onChange={(val) =>
                      onUpdate({ ...link, href: val })
                    }
                    placeholder="/"
                    icon={<LinkIcon className="h-4 w-4" />}
                  />
                </div>
                <IconButton
                  onClick={onRemove}
                  className="mt-6"
                  icon={<X className="h-4 w-4" />}
                  aria-label="Sil"
                  tone="red"
                  size="sm"
                />
              </div>
            )}
          />
        </div>
      </div>
    </Card>

    {/* Social Media */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Share2 className="h-4 w-4 text-emerald-600" /> Sosial Media
      </h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Input
          label="Instagram"
          value={localStorefrontConfig.socialInstagram || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              socialInstagram: val,
            }))
          }
          placeholder="https://instagram.com/yaylaq"
          icon={<LinkIcon className="h-4 w-4" />}
        />
        <Input
          label="Facebook"
          value={localStorefrontConfig.socialFacebook || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              socialFacebook: val,
            }))
          }
          placeholder="https://facebook.com/yaylaq"
          icon={<LinkIcon className="h-4 w-4" />}
        />
        <Input
          label="WhatsApp"
          value={localStorefrontConfig.socialWhatsapp || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              socialWhatsapp: val,
            }))
          }
          placeholder="+994501234567"
          icon={<Phone className="h-4 w-4" />}
        />
        <Input
          label="Telegram"
          value={localStorefrontConfig.socialTelegram || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              socialTelegram: val,
            }))
          }
          placeholder="https://t.me/yaylaq"
          icon={<LinkIcon className="h-4 w-4" />}
        />
        <Input
          label="YouTube"
          value={localStorefrontConfig.socialYoutube || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              socialYoutube: val,
            }))
          }
          placeholder="https://youtube.com/@yaylaq"
          icon={<LinkIcon className="h-4 w-4" />}
        />
        <Input
          label="Twitter/X"
          value={localStorefrontConfig.socialTwitter || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              socialTwitter: val,
            }))
          }
          placeholder="https://twitter.com/yaylaq"
          icon={<LinkIcon className="h-4 w-4" />}
        />
      </div>
    </Card>

    <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-5"><h3 className="flex items-center gap-2 text-sm font-bold text-emerald-900"><BarChart3 size={17}/>Real statistika</h3><p className="mt-3 text-xs leading-6 text-slate-500">Məhsul, müştəri, satış və aktivlik göstəriciləri verilənlər bazasından hesablanır. Əl ilə müştəri və satış rəqəmləri daxil edilmir.</p><Link href="/admin/analytics" className="mt-3 inline-flex min-h-11 items-center gap-2 text-xs font-bold text-emerald-700">Statistika mərkəzini aç <BarChart3 size={15}/></Link></div>

    {/* Trust Badges */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Award className="h-4 w-4 text-emerald-600" /> Etibar Nişanları
      </h3>
      <ArrayEditor
        items={localStorefrontConfig.trustBadges || []}
        onChange={(items) =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            trustBadges: items,
          }))
        }
        addLabel="Etibar Nişanı Əlavə Et"
        onAdd={() =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            trustBadges: [
              ...(s.trustBadges || []),
              { icon: "✓", title: "", description: "" },
            ],
          }))
        }
        renderItem={(
          badge,
          index,
          onUpdate,
          onRemove,
          onMoveUp,
          onMoveDown
        ) => (
          <div className="flex gap-2 items-start">
            <div className="flex-1 space-y-2">
              <Input
                label="Emoji"
                value={badge?.icon || ""}
                onChange={(val) =>
                  onUpdate({ ...badge, icon: val })
                }
                placeholder="🌿"
              />
              <Input
                label="Başlıq"
                value={badge?.title || ""}
                onChange={(val) =>
                  onUpdate({ ...badge, title: val })
                }
                placeholder="100% Organik"
              />
              <Input
                label="Təsvir"
                value={badge?.description || ""}
                onChange={(val) =>
                  onUpdate({ ...badge, description: val })
                }
                placeholder="Təbii məhsullar"
              />
            </div>
            <div className="flex flex-col gap-1">
              <IconButton icon={<MoveUp className="h-4 w-4" />} onClick={onMoveUp} disabled={index === 0} aria-label="Yuxarı köçür" tone="neutral" size="sm" />
              <IconButton icon={<MoveDown className="h-4 w-4" />} onClick={onMoveDown} disabled={index === (localStorefrontConfig.trustBadges?.length || 0) - 1} aria-label="Aşağı köçür" tone="neutral" size="sm" />
              <IconButton icon={<X className="h-4 w-4" />} onClick={onRemove} aria-label="Sil" tone="red" size="sm" />
            </div>
          </div>
        )}
      />
    </Card>

    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 px-4 py-3 shadow-sm"
    >
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Layout className="h-4 w-4 text-emerald-500" />
        <span>
          Bu dəyişikliklər dərhal storefront-da görünəcək.
        </span>
      </div>
      <Button
        onClick={onSave}
        variant="primary"
        disabled={isSaving || !hasUnsavedChanges}
      >
        <Save className="h-4 w-4" />
        {isSaving ? "Yadda saxlanılır…" : "Dəyişiklikləri yadda saxla"}
      </Button>
    </motion.div>
  </div>
);

// =========================================================
//   6. Premium UI Settings
// =========================================================
const PremiumUISettings: SettingTab["component"] = ({
  localStorefrontConfig,
  setLocalStorefrontConfig,
  onSave,
  isSaving,
  hasUnsavedChanges,
}) => (
  <div className="space-y-6">
    <SectionHeader
      icon={Sparkles}
      title="Premium UI Tənzimləmələri"
      subtitle="Tema, animasiyalar, şriftlər və spacing üstünlükləri."
    />

    {/* Typography */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Type className="h-4 w-4 text-emerald-600" /> Tipografiya
      </h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Select
          label="Əsas Şrift"
          name="fontFamily"
          value={localStorefrontConfig.fontFamily || "system"}
          onChange={(value) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              fontFamily: value,
            }))
          }
          options={[
            ...storefrontFontOptions,
            ...(localStorefrontConfig.fontFamily && !storefrontFontOptions.some(option => option.value === localStorefrontConfig.fontFamily)
              ? [{ value: localStorefrontConfig.fontFamily, label: `Saxlanmış şrift · ${localStorefrontConfig.fontFamily}` }]
              : []),
          ]}
        />
        <Select
          label="Başlıq Şrifti"
          name="headingFont"
          value={localStorefrontConfig.headingFont || "editorial"}
          onChange={(value) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              headingFont: value,
            }))
          }
          options={[
            ...storefrontFontOptions,
            ...(localStorefrontConfig.headingFont && !storefrontFontOptions.some(option => option.value === localStorefrontConfig.headingFont)
              ? [{ value: localStorefrontConfig.headingFont, label: `Saxlanmış şrift · ${localStorefrontConfig.headingFont}` }]
              : []),
          ]}
        />
      </div>
      <div className="mt-4">
        <label className="block">
          <span className="flex justify-between text-xs font-bold text-slate-700">
            <span>Şrift ölçüsü</span>
            <span className="font-mono text-emerald-700">
              {Math.round((localStorefrontConfig.fontSizeScale ?? 1) * 100)}%
            </span>
          </span>
          <input
            type="range"
            min={80}
            max={125}
            step={5}
            value={Math.round((localStorefrontConfig.fontSizeScale ?? 1) * 100)}
            onChange={(e) => {
              const pct = Number(e.target.value);
              setLocalStorefrontConfig((s) => ({
                ...s,
                fontSizeScale: pct === 100 ? undefined : pct / 100,
              }));
            }}
            className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-200 outline-none [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-emerald-600 [&::-webkit-slider-thumb]:shadow"
            aria-label="Şrift ölçüsü faizi"
          />
          <span className="mt-1 block text-[11px] text-slate-400">
            Bütün mətn ölçülərini miqyaslayır (80–125%). 100% = standart.
          </span>
        </label>
      </div>
    </Card>

    <StorefrontAppearancePreview settings={localStorefrontConfig} />

    {/* Spacing & Layout */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Layers className="h-4 w-4 text-emerald-600" /> Spacing & Layout
      </h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Select
          label="Konteyner Genişliyi"
          name="containerWidth"
          value={localStorefrontConfig.containerWidth || "default"}
          onChange={value => {
            if (value === 'narrow' || value === 'default' || value === 'wide' || value === 'full') {
              setLocalStorefrontConfig(previous => ({ ...previous, containerWidth: value }));
            }
          }}
          options={[
            { value: "narrow", label: "Dar (1024px)" },
            { value: "default", label: "Default (1280px)" },
            { value: "wide", label: "Geniş (1440px)" },
            { value: "full", label: "Tam Genişlik" },
          ]}
        />
        <Select
          label="Boşluq Ölçüsü"
          name="spacingSize"
          value={localStorefrontConfig.spacingSize || "medium"}
          onChange={value => {
            if (value === 'compact' || value === 'medium' || value === 'relaxed' || value === 'spacious') {
              setLocalStorefrontConfig(previous => ({ ...previous, spacingSize: value }));
            }
          }}
          options={[
            { value: "compact", label: "Sıx (Compact)" },
            { value: "medium", label: "Orta (Medium)" },
            { value: "relaxed", label: "Geniş (Relaxed)" },
            { value: "spacious", label: "Çox Geniş (Spacious)" },
          ]}
        />
      </div>
    </Card>

    {/* Animations */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Zap className="h-4 w-4 text-emerald-600" /> Animasiyalar
      </h3>
      <div className="space-y-4">
        <Switch
          label="Səhifə Keçidlərini Animasiya Et"
          checked={
            localStorefrontConfig.enablePageTransitions !== false
          }
          onChange={(v) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              enablePageTransitions: v,
            }))
          }
          description="Səhifələr arasında yumşaq keçid animasiyalarını aktiv edin."
        />
        <Switch
          label="Hover Animasiyaları"
          checked={
            localStorefrontConfig.enableHoverEffects !== false
          }
          onChange={(v) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              enableHoverEffects: v,
            }))
          }
          description="Düymələr və kartlar üzərində hover effektlərini aktiv edin."
        />
        <Select
          label="Animasiya Sürəti"
          name="animationSpeed"
          value={localStorefrontConfig.animationSpeed || "normal"}
          onChange={value => {
            if (value === 'slow' || value === 'normal' || value === 'fast' || value === 'instant') {
              setLocalStorefrontConfig(previous => ({ ...previous, animationSpeed: value }));
            }
          }}
          options={[
            { value: "slow", label: "Yavaş (Slow)" },
            { value: "normal", label: "Normal" },
            { value: "fast", label: "Sürətli (Fast)" },
            { value: "instant", label: "Ani (Instant)" },
          ]}
        />
        <Select
          label="Hərəkət Stili (Easing)"
          name="animationEasing"
          value={localStorefrontConfig.animationEasing || "ease-out"}
          onChange={value => {
            if (value === 'ease' || value === 'ease-out' || value === 'ease-in-out' || value === 'snappy') {
              setLocalStorefrontConfig(previous => ({
                ...previous,
                animationEasing: value === 'ease-out' ? undefined : value,
              }));
            }
          }}
          options={[
            { value: "ease-out", label: "Yumşaq (standart)" },
            { value: "ease", label: "Aksentli (Ease)" },
            { value: "ease-in-out", label: "Simmetrik (Ease-in-out)" },
            { value: "snappy", label: "Cəld (Snappy)" },
          ]}
        />
      </div>
    </Card>

    {/* Advanced UI Options */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Sparkles className="h-4 w-4 text-emerald-600" /> Advanced UI
      </h3>
      <div className="space-y-4">
        <Switch
          label="Gölgə Effektləri"
          checked={localStorefrontConfig.enableShadows !== false}
          onChange={(v) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              enableShadows: v,
            }))
          }
          description="Kartlar və düymələr üçün gölgə effektlərini aktiv edin."
        />
        <Switch
          label="Yuvarlaq Künclər"
          checked={
            localStorefrontConfig.enableRoundedCorners !== false
          }
          onChange={(v) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              enableRoundedCorners: v,
            }))
          }
          description="Elementlər üçün yuvarlaq küncləri aktiv edin."
        />
        <Switch
          label="Gradient Arxa Planlar"
          checked={
            localStorefrontConfig.enableGradients !== false
          }
          onChange={(v) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              enableGradients: v,
            }))
          }
          description="Hero bölmələri və bannerlər üçün gradient arxa planları aktiv edin."
        />
        <div className="grid grid-cols-1 gap-4 pt-1 md:grid-cols-2">
          <Select
            label="Künc Radiusu"
            name="radiusSize"
            value={localStorefrontConfig.radiusSize || "medium"}
            onChange={value => {
              if (value === 'small' || value === 'medium' || value === 'large') {
                setLocalStorefrontConfig(previous => ({
                  ...previous,
                  radiusSize: value === 'medium' ? undefined : value,
                }));
              }
            }}
            options={[
              { value: "small", label: "Kiçik (8.8px)" },
              { value: "medium", label: "Orta (13.6px)" },
              { value: "large", label: "Böyük (20px)" },
            ]}
          />
          <Select
            label="Gölgə Stili"
            name="shadowStyle"
            value={localStorefrontConfig.shadowStyle || "medium"}
            onChange={value => {
              if (value === 'none' || value === 'soft' || value === 'medium' || value === 'dramatic') {
                setLocalStorefrontConfig(previous => ({
                  ...previous,
                  shadowStyle: value === 'medium' ? undefined : value,
                }));
              }
            }}
            options={[
              { value: "none", label: "Yoxdur" },
              { value: "soft", label: "Yüngül" },
              { value: "medium", label: "Orta (standart)" },
              { value: "dramatic", label: "Dərin" },
            ]}
          />
        </div>
      </div>
    </Card>

    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 px-4 py-3 shadow-sm"
    >
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Sparkles className="h-4 w-4 text-emerald-500" />
        <span>
          Bu tənzimləmələr dərhal storefront görünüşünə təsir edir.
        </span>
      </div>
      <Button
        onClick={onSave}
        variant="primary"
        disabled={isSaving || !hasUnsavedChanges}
      >
        <Save className="h-4 w-4" />
        {isSaving ? "Yadda saxlanılır…" : "Dəyişiklikləri yadda saxla"}
      </Button>
    </motion.div>
  </div>
);

// =========================================================
//   8. Storefront Display Settings
// =========================================================
const StorefrontDisplaySettings: SettingTab["component"] = ({
  localStorefrontConfig,
  setLocalStorefrontConfig,
  onSave,
  isSaving,
  hasUnsavedChanges,
}) => (
  <div className="space-y-6">
    <SectionHeader
      icon={Grid}
      title="Storefront Görünüşü"
      subtitle="Məhsul səhifəsi, grid və list görünüşləri."
    />

    {/* Product Display */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <ShoppingBag className="h-4 w-4 text-emerald-600" /> Məhsul
        Görünüşü
      </h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Select
          label="Default Görünüş"
          name="productViewMode"
          value={localStorefrontConfig.productViewMode || "grid"}
          onChange={(value) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              productViewMode: value,
            }))
          }
          options={[
            { value: "grid", label: "Grid (Tor)" },
            { value: "list", label: "List (Siyahı)" },
          ]}
        />
        <Select
          label="Səhifə başına məhsul sayı"
          name="productsPerPage"
          value={localStorefrontConfig.productsPerPage || "12"}
          onChange={(value) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              productsPerPage: value,
            }))
          }
          options={[
            { value: "8", label: "8 məhsul" },
            { value: "12", label: "12 məhsul" },
            { value: "16", label: "16 məhsul" },
            { value: "24", label: "24 məhsul" },
            { value: "36", label: "36 məhsul" },
          ]}
        />
        <Select
          label="Default Sıralama"
          name="defaultSort"
          value={localStorefrontConfig.defaultSort || "newest"}
          onChange={(value) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              defaultSort: value,
            }))
          }
          options={[
            { value: "newest", label: "Ən Yenilər" },
            { value: "price-asc", label: "Qiymət: Aşağıdan Yuxarı" },
            { value: "price-desc", label: "Qiymət: Yuxarıdan Aşağı" },
            { value: "name-asc", label: "Ad: A-Z" },
            { value: "popular", label: "Populyar" },
          ]}
        />
        <Select
          label="Grid Sütun Sayı"
          name="gridColumns"
          value={localStorefrontConfig.gridColumns || "3"}
          onChange={(value) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              gridColumns: value,
            }))
          }
          options={[
            { value: "2", label: "2 sütun" },
            { value: "3", label: "3 sütun (Default)" },
            { value: "4", label: "4 sütun" },
          ]}
        />
      </div>
    </Card>

    {/* Product Card Settings */}
    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Layers className="h-4 w-4 text-emerald-600" /> Məhsul Kartı
      </h3>
      <div className="space-y-4">
        <Switch
          label="Məhsul təsvirini göstər"
          checked={
            localStorefrontConfig.showProductDescription !== false
          }
          onChange={(v) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              showProductDescription: v,
            }))
          }
          description="Məhsul kartlarında qısa təsviri göstər."
        />
        <Switch
          label="Stok miqdarını göstər"
          checked={
            localStorefrontConfig.showStockQuantity !== false
          }
          onChange={(v) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              showStockQuantity: v,
            }))
          }
          description="Məhsul kartlarında qalan stok miqdarını göstər."
        />
        <Switch
          label="Əlavə olundu bildirişini göstər"
          checked={
            localStorefrontConfig.showAddToCartNotification !==
            false
          }
          onChange={(v) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              showAddToCartNotification: v,
            }))
          }
          description="Məhsulun detal səhifəsində səbətə əlavə etdikdən sonra ayrıca təsdiq bildirişi göstər."
        />
      </div>
    </Card>

    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 px-4 py-3 shadow-sm"
    >
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Grid className="h-4 w-4 text-emerald-500" />
        <span>
          Bu tənzimləmələr məhsul səhifəsinin görünüşünə təsir edir.
        </span>
      </div>
      <Button
        onClick={onSave}
        variant="primary"
        disabled={isSaving || !hasUnsavedChanges}
      >
        <Save className="h-4 w-4" />
        {isSaving ? "Yadda saxlanılır…" : "Dəyişiklikləri yadda saxla"}
      </Button>
    </motion.div>
  </div>
);

// =========================================================
//   9. SEO & Analytics Settings
// =========================================================
const SEOAnalyticsSettings: SettingTab["component"] = ({
  localStorefrontConfig,
  setLocalStorefrontConfig,
  onSave,
  isSaving,
  hasUnsavedChanges,
}) => (
  <div className="space-y-6">
    <SectionHeader
      icon={Globe2}
      title="SEO & Analytics"
      subtitle="Axtarış optimallaşdırması və analytics tənzimləmələri."
    />

    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Search className="h-4 w-4 text-emerald-600" /> SEO Tənzimləmələri
      </h3>
      <div className="space-y-4">
        <Textarea
          label="Meta Description"
          value={localStorefrontConfig.metaDescription || ""}
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              metaDescription: e.target.value,
            }))
          }
          rows={3}
          placeholder="Təbii məhsullar..."
        />
        <Textarea
          label="Meta Keywords"
          value={
            localStorefrontConfig.metaKeywords?.join(", ") || ""
          }
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              metaKeywords: e.target.value
                .split(",")
                .map((k) => k.trim()),
            }))
          }
          rows={2}
          placeholder="organik, təbii, kənd"
        />
        <Input
          label="OG Image URL"
          value={localStorefrontConfig.ogImage || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              ogImage: val,
            }))
          }
          placeholder="/og-image.jpg"
          icon={<ImageIcon className="h-4 w-4" />}
          helper="Social media paylaşımı üçün Open Graph şəkli"
        />
      </div>
    </Card>

    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Monitor className="h-4 w-4 text-emerald-600" /> Analytics &
        Tracking
      </h3>
      <div className="space-y-4">
        <Input
          label="Google Analytics ID"
          value={localStorefrontConfig.googleAnalyticsId || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              googleAnalyticsId: val,
            }))
          }
          placeholder="G-XXXXXXXXXX"
          icon={<Monitor className="h-4 w-4" />}
          helper="Google Analytics 4 Property ID"
        />
        <Input
          label="Google Tag Manager ID"
          value={localStorefrontConfig.gtmId || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              gtmId: val,
            }))
          }
          placeholder="GTM-XXXXXX"
          icon={<Tag className="h-4 w-4" />}
          helper="Google Tag Manager Container ID"
        />
        <Textarea
          label="Custom Analytics Code"
          value={localStorefrontConfig.customAnalyticsCode || ""}
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              customAnalyticsCode: e.target.value,
            }))
          }
          rows={4}
          placeholder="<script>...</script>"
        />
      </div>
    </Card>

    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 px-4 py-3 shadow-sm"
    >
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Globe2 className="h-4 w-4 text-emerald-500" />
        <span>
          SEO və analytics kodları dərhal aktiv olunacaq.
        </span>
      </div>
      <Button
        onClick={onSave}
        variant="primary"
        disabled={isSaving || !hasUnsavedChanges}
      >
        <Save className="h-4 w-4" />
        {isSaving ? "Yadda saxlanılır…" : "Dəyişiklikləri yadda saxla"}
      </Button>
    </motion.div>
  </div>
);

// =========================================================
//   10. Navigation Menu Settings
// =========================================================
const NavigationMenuSettings: SettingTab["component"] = ({
  localStorefrontConfig,
  setLocalStorefrontConfig,
  onSave,
  isSaving,
  hasUnsavedChanges,
}) => (
  <div className="space-y-6">
    <SectionHeader
      icon={Menu}
      title="Navigasiya Menyu"
      subtitle="Header və footer menyu elementlərini idarə edin."
    />

    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Navigation className="h-4 w-4 text-emerald-600" /> Əsas
        Navigasiya
      </h3>
      <ArrayEditor
        items={localStorefrontConfig.mainNavigation || []}
        onChange={(items) =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            mainNavigation: items,
          }))
        }
        addLabel="Menyu Elementi Əlavə Et"
        onAdd={() =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            mainNavigation: [
              ...(s.mainNavigation || []),
              { label: "", href: "", icon: "" },
            ],
          }))
        }
        renderItem={(
          item,
          index,
          onUpdate,
          onRemove,
          onMoveUp,
          onMoveDown
        ) => (
          <div className="flex gap-2 items-start">
            <div className="flex-1 grid grid-cols-3 gap-2">
              <Input
                label="Etiket"
                value={item?.label || ""}
                onChange={(val) =>
                  onUpdate({ ...item, label: val })
                }
                placeholder="Ana Səhifə"
              />
              <Input
                label="Link"
                value={item?.href || ""}
                onChange={(val) =>
                  onUpdate({ ...item, href: val })
                }
                placeholder="/"
                icon={<LinkIcon className="h-4 w-4" />}
              />
              <Input
                label="Emoji Icon"
                value={item?.icon || ""}
                onChange={(val) =>
                  onUpdate({ ...item, icon: val })
                }
                placeholder="🏠"
              />
            </div>
            <div className="flex flex-col gap-1">
              <IconButton icon={<MoveUp className="h-4 w-4" />} onClick={onMoveUp} disabled={index === 0} aria-label="Yuxarı köçür" tone="neutral" size="sm" />
              <IconButton icon={<MoveDown className="h-4 w-4" />} onClick={onMoveDown} disabled={index === (localStorefrontConfig.mainNavigation?.length || 0) - 1} aria-label="Aşağı köçür" tone="neutral" size="sm" />
              <IconButton icon={<X className="h-4 w-4" />} onClick={onRemove} aria-label="Sil" tone="red" size="sm" />
            </div>
          </div>
        )}
      />
    </Card>

    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Tag className="h-4 w-4 text-emerald-600" /> Kateqoriya
        Navigasiyası
      </h3>
      <ArrayEditor
        items={localStorefrontConfig.categoryNavigation || []}
        onChange={(items) =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            categoryNavigation: items,
          }))
        }
        addLabel="Kateqoriya Əlavə Et"
        onAdd={() =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            categoryNavigation: [
              ...(s.categoryNavigation || []),
              { label: "", href: "", icon: "" },
            ],
          }))
        }
        renderItem={(
          item,
          index,
          onUpdate,
          onRemove,
          onMoveUp,
          onMoveDown
        ) => (
          <div className="flex gap-2 items-start">
            <div className="flex-1 grid grid-cols-3 gap-2">
              <Input
                label="Kateqoriya Adı"
                value={item?.label || ""}
                onChange={(val) =>
                  onUpdate({ ...item, label: val })
                }
                placeholder="Meyvə və Tərəvəz"
              />
              <Input
                label="Link"
                value={item?.href || ""}
                onChange={(val) =>
                  onUpdate({ ...item, href: val })
                }
                placeholder="/category/fruits"
                icon={<LinkIcon className="h-4 w-4" />}
              />
              <Input
                label="Emoji Icon"
                value={item?.icon || ""}
                onChange={(val) =>
                  onUpdate({ ...item, icon: val })
                }
                placeholder="🍎"
              />
            </div>
            <div className="flex flex-col gap-1">
              <IconButton icon={<MoveUp className="h-4 w-4" />} onClick={onMoveUp} disabled={index === 0} aria-label="Yuxarı köçür" tone="neutral" size="sm" />
              <IconButton icon={<MoveDown className="h-4 w-4" />} onClick={onMoveDown} disabled={index === (localStorefrontConfig.categoryNavigation ?.length || 0) - 1} aria-label="Aşağı köçür" tone="neutral" size="sm" />
              <IconButton icon={<X className="h-4 w-4" />} onClick={onRemove} aria-label="Sil" tone="red" size="sm" />
            </div>
          </div>
        )}
      />
    </Card>

    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 px-4 py-3 shadow-sm"
    >
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Menu className="h-4 w-4 text-emerald-500" />
        <span>
          Navigasiya dəyişiklikləri təsdiqdən sonra vitrində görünəcək.
        </span>
      </div>
      <Button
        onClick={onSave}
        variant="primary"
        disabled={isSaving || !hasUnsavedChanges}
      >
        <Save className="h-4 w-4" />
        {isSaving ? "Yadda saxlanılır…" : "Dəyişiklikləri yadda saxla"}
      </Button>
    </motion.div>
  </div>
);

// =========================================================
//   11. Testimonials & FAQ Settings
// =========================================================
const TestimonialsFAQSettings: SettingTab["component"] = ({
  localStorefrontConfig,
  setLocalStorefrontConfig,
  onSave,
  isSaving,
  hasUnsavedChanges,
}) => (
  <div className="space-y-6">
    <SectionHeader
      icon={MessageSquare}
      title="Rəylər & FAQ"
      subtitle="Müştəri rəyləri və tez-tez verilən sualları idarə edin."
    />

    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Star className="h-4 w-4 text-emerald-600" /> Müştəri Rəyləri
      </h3>
      <ArrayEditor
        items={localStorefrontConfig.testimonials || []}
        onChange={(items) =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            testimonials: items,
          }))
        }
        addLabel="Rəy Əlavə Et"
        onAdd={() =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            testimonials: [
              ...(s.testimonials || []),
              { name: "", text: "", rating: 5, role: "" },
            ],
          }))
        }
        renderItem={(
          testimonial,
          index,
          onUpdate,
          onRemove,
          onMoveUp,
          onMoveDown
        ) => (
          <div className="flex gap-2 items-start">
            <div className="flex-1 space-y-2">
              <Input
                label="Müştəri Adı"
                value={testimonial?.name || ""}
                onChange={(val) =>
                  onUpdate({ ...testimonial, name: val })
                }
                placeholder="Əli Vəliyev"
              />
              <Input
                label="Rol/Vəzifə"
                value={testimonial?.role || ""}
                onChange={(val) =>
                  onUpdate({ ...testimonial, role: val })
                }
                placeholder="Qaiməkam"
              />
              <Textarea
                label="Rəy Mətni"
                value={testimonial?.text || ""}
                onChange={(e) =>
                  onUpdate({
                    ...testimonial,
                    text: e.target.value,
                  })
                }
                rows={2}
                placeholder="Məhsullarınız çox yaxşıdır..."
              />
              <Select
                label="Reytinq"
                name={`rating-${index}`}
                value={testimonial?.rating?.toString() || "5"}
                onChange={(value) =>
                  onUpdate({
                    ...testimonial,
                    rating: parseInt(value),
                  })
                }
                options={[
                  { value: "5", label: "⭐⭐⭐⭐⭐ (5)" },
                  { value: "4", label: "⭐⭐⭐⭐ (4)" },
                  { value: "3", label: "⭐⭐⭐ (3)" },
                  { value: "2", label: "⭐⭐ (2)" },
                  { value: "1", label: "⭐ (1)" },
                ]}
              />
            </div>
            <div className="flex flex-col gap-1">
              <IconButton icon={<MoveUp className="h-4 w-4" />} onClick={onMoveUp} disabled={index === 0} aria-label="Yuxarı köçür" tone="neutral" size="sm" />
              <IconButton icon={<MoveDown className="h-4 w-4" />} onClick={onMoveDown} disabled={index === (localStorefrontConfig.testimonials?.length || 0) - 1} aria-label="Aşağı köçür" tone="neutral" size="sm" />
              <IconButton icon={<X className="h-4 w-4" />} onClick={onRemove} aria-label="Sil" tone="red" size="sm" />
            </div>
          </div>
        )}
      />
    </Card>

    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <HelpCircle className="h-4 w-4 text-emerald-600" /> Tez-tez
        Verilən Suallar (FAQ)
      </h3>
      <ArrayEditor
        items={localStorefrontConfig.faq || []}
        onChange={(items) =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            faq: items,
          }))
        }
        addLabel="Sual Əlavə Et"
        onAdd={() =>
          setLocalStorefrontConfig((s) => ({
            ...s,
            faq: [
              ...(s.faq || []),
              { question: "", answer: "" },
            ],
          }))
        }
        renderItem={(
          item,
          index,
          onUpdate,
          onRemove,
          onMoveUp,
          onMoveDown
        ) => (
          <div className="flex gap-2 items-start">
            <div className="flex-1 space-y-2">
              <Input
                label="Sual"
                value={item?.question || ""}
                onChange={(val) =>
                  onUpdate({ ...item, question: val })
                }
                placeholder="Çatdırılma neçə gün çəkir?"
              />
              <Textarea
                label="Cavab"
                value={item?.answer || ""}
                onChange={(e) =>
                  onUpdate({
                    ...item,
                    answer: e.target.value,
                  })
                }
                rows={2}
                placeholder="Çatdırılma adətən 1-3 iş günü çəkir..."
              />
            </div>
            <div className="flex flex-col gap-1">
              <IconButton icon={<MoveUp className="h-4 w-4" />} onClick={onMoveUp} disabled={index === 0} aria-label="Yuxarı köçür" tone="neutral" size="sm" />
              <IconButton icon={<MoveDown className="h-4 w-4" />} onClick={onMoveDown} disabled={index === (localStorefrontConfig.faq?.length || 0) - 1} aria-label="Aşağı köçür" tone="neutral" size="sm" />
              <IconButton icon={<X className="h-4 w-4" />} onClick={onRemove} aria-label="Sil" tone="red" size="sm" />
            </div>
          </div>
        )}
      />
    </Card>

    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 px-4 py-3 shadow-sm"
    >
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <MessageSquare className="h-4 w-4 text-emerald-500" />
        <span>
          Rəylər və FAQ dərhal storefront-da görünəcək.
        </span>
      </div>
      <Button
        onClick={onSave}
        variant="primary"
        disabled={isSaving || !hasUnsavedChanges}
      >
        <Save className="h-4 w-4" />
        {isSaving ? "Yadda saxlanılır…" : "Dəyişiklikləri yadda saxla"}
      </Button>
    </motion.div>
  </div>
);

// =========================================================
//   12. System & Advanced Settings
// =========================================================
const SystemAdvancedSettings: SettingTab["component"] = ({
  localStorefrontConfig,
  setLocalStorefrontConfig,
  onSave,
  isSaving,
  hasUnsavedChanges,
}) => (
  <div className="space-y-6">
    <SectionHeader
      icon={Code}
      title="Sistem & Advanced"
      subtitle="Baxış rejimi, custom kod və advanced tənzimləmələr."
    />

    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <ToggleLeft className="h-4 w-4 text-emerald-600" /> Baxış Rejimi
      </h3>
      <div className="space-y-4">
        <p className="text-sm text-ui-muted">Mağazanın açıq və ya bağlı olmasını yuxarıdakı ayrıca əməliyyat idarə edir. Mesajı burada redaktə edə bilərsiniz.</p>
        <Textarea
          label="Baxış Mesajı"
          value={localStorefrontConfig.maintenanceMessage || ""}
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              maintenanceMessage: e.target.value,
            }))
          }
          rows={3}
          maxLength={500}
          placeholder="Sayt texniki baxışdadır..."
        />
      </div>
    </Card>

    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Code className="h-4 w-4 text-emerald-600" /> Custom Kod
      </h3>
      <div className="space-y-4">
        <Textarea
          label="Custom CSS"
          value={localStorefrontConfig.customCss || ""}
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              customCss: e.target.value,
            }))
          }
          rows={6}
          placeholder=".my-class { color: red; }"
        />
        <Textarea
          label="Custom JavaScript"
          value={localStorefrontConfig.customJs || ""}
          onChange={(e) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              customJs: e.target.value,
            }))
          }
          rows={6}
          placeholder="console.log('hello');"
        />
      </div>
    </Card>

    <Card variant="soft" padding="md">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-4">
        <Megaphone className="h-4 w-4 text-emerald-600" /> Elan Banner-i
      </h3>
      <div className="space-y-4">
        <Switch
          label="Elan Banner-i Göstər"
          checked={
            localStorefrontConfig.showAnnouncementBanner || false
          }
          onChange={(v) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              showAnnouncementBanner: v,
            }))
          }
          description="Saytın yuxarı hissəsində elan banner-i göstər."
        />
        <Input
          label="Elan Mətni"
          value={localStorefrontConfig.announcementText || ""}
          onChange={(val) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              announcementText: val,
            }))
          }
          placeholder="🎉 Yeni məhsullarımız gəldi!"
        />
        <ColorPicker
          label="Banner Rəngi"
          value={localStorefrontConfig.announcementColor || "#f59e0b"}
          onChange={(value) =>
            setLocalStorefrontConfig((s) => ({
              ...s,
              announcementColor: value,
            }))
          }
        />
      </div>
    </Card>

    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 px-4 py-3 shadow-sm"
    >
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Code className="h-4 w-4 text-emerald-500" />
        <span>Sistem tənzimləmələri təsdiqdən sonra aktiv olunacaq.</span>
      </div>
      <Button
        onClick={onSave}
        variant="primary"
        disabled={isSaving || !hasUnsavedChanges}
      >
        <Save className="h-4 w-4" />
        {isSaving ? "Yadda saxlanılır…" : "Dəyişiklikləri yadda saxla"}
      </Button>
    </motion.div>
  </div>
);

// =========================================================
//   13. Security & Data Settings
// =========================================================
const SecurityDataSettings: SettingTab["component"] = () => <AdminSecuritySettings />;

// =========================================================
//   12. Təkmil Storefront Funksiyaları
// =========================================================
const StorefrontFeaturesSettings: SettingTab["component"] = ({
  localStorefrontConfig: cfg,
  setLocalStorefrontConfig: setCfg,
  onSave,
  isSaving,
  hasUnsavedChanges,
}) => {
  type Cfg = typeof cfg;
  const set = (partial: Partial<Cfg>) => setCfg((s) => ({ ...s, ...partial }));
  const nest = <K extends "productCardConfig" | "backToTop" | "cookieConsent" | "stockIndicator" | "socialSharing" | "minimumOrderAmount" | "recentlyViewed" | "businessHours" | "socialLinks">(
    key: K,
    partial: Partial<NonNullable<Cfg[K]>>,
  ) => setCfg((s) => ({ ...s, [key]: { ...((s[key] as object) ?? {}), ...partial } }));

  const sharePlatforms = cfg.socialSharing?.platforms ?? [];
  const toggleSharePlatform = (p: string) => {
    const next = sharePlatforms.includes(p)
      ? sharePlatforms.filter((x) => x !== p)
      : [...sharePlatforms, p];
    nest("socialSharing", { platforms: next });
  };

  /* businessHours.open/close dəyişəndə working_hours-i ("HH:MM-HH:MM")
     sinxronlaşdırır — təhvil slotları və header eyni mənbəni oxuyur. */
  const setBusinessHour = (key: 'open' | 'close', value: string) => {
    const open = key === 'open' ? value : cfg.businessHours?.open;
    const close = key === 'close' ? value : cfg.businessHours?.close;
    const timeOk = (v?: string): v is string => !!v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
    setCfg(s => ({
      ...s,
      businessHours: { ...(s.businessHours ?? {}), open, close },
      working_hours: timeOk(open) && timeOk(close) && open < close ? `${open}-${close}` : s.working_hours,
    }));
  };

  const fieldGrid = "grid grid-cols-1 gap-4 md:grid-cols-2";
  const card = "rounded-2xl border border-slate-100 bg-white/90 p-4 shadow-sm";
  const cardTitle = "flex items-center gap-2 text-sm font-bold text-slate-800 mb-4";

  return (
    <div className="space-y-6">
      <SectionHeader
        icon={ToggleLeft}
        title="Təkmil Storefront Funksiyaları"
        subtitle="Məhsul kartı, widget-lar, sosial paylaşım və əlavə storefront elementləri."
      />

      {/* Funksionallıq flag-ları */}
      <div className={card}>
        <h3 className={cardTitle}><Zap className="h-4 w-4 text-emerald-600" /> Funksionallıq</h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Switch label="Favorilər (ürək düyməsi)" checked={cfg.enableWishlist !== false}
            onChange={(v) => set({ enableWishlist: v })} description="Məhsul səhifəsində 'Saxla' düyməsi." />
          <Switch label="Məhsul rəyləri" checked={cfg.enableReviews !== false}
            onChange={(v) => set({ enableReviews: v })} description="Məhsul səhifəsində Rəylər tab-ı." />
          <Switch label="WhatsApp üzən düymə" checked={cfg.enableWhatsappButton !== false}
            onChange={(v) => set({ enableWhatsappButton: v })} description="Ekranın sağ altında WhatsApp ikonu." />
          <Switch label="Az qalan stok nişanı" checked={cfg.enableLowStockBadge !== false}
            onChange={(v) => set({ enableLowStockBadge: v })} description="'Son X ədəd', 'Tez bitir' xəbərdarlıqları." />
          <Switch label="Qiymətlərə ƏDV daxildir" checked={cfg.enableVatOnPrices === true}
            onChange={(v) => set({ enableVatOnPrices: v })} description="Qiymət yanında 'ƏDV X% daxildir' yazısı." />
          <Switch label="Canlı dəstək skripti" checked={Boolean(cfg.liveChatScript)}
            onChange={(v) => set({ liveChatScript: v ? cfg.liveChatScript || '<script>\n// Tawk.to / Intercom kodunuzu buraya yazın\n</script>' : '' })}
            description="Tawk.to, Intercom və s. üçün skript (aşağıda)." />
        </div>
      </div>

      {/* Məhsul kartı */}
      <div className={card}>
        <h3 className={cardTitle}><Layers className="h-4 w-4 text-emerald-600" /> Məhsul Kartı</h3>
        <div className="space-y-4">
          <div className={fieldGrid}>
            <Select label="Kart üslubu" name="cardStyle" value={cfg.productCardConfig?.cardStyle || "default"}
              onChange={(v) => nest("productCardConfig", { cardStyle: v as "default" | "compact" | "premium" })}
              options={[
                { value: "default", label: "Standart" },
                { value: "compact", label: "Kompakt (sıx)" },
                { value: "premium", label: "Premium (geniş)" },
              ]} />
            <Select label="Defolt görünüş" name="cardLayout" value={cfg.productCardConfig?.layout || cfg.productViewMode || "grid"}
              onChange={(v) => { nest("productCardConfig", { layout: v as "grid" | "list" }); set({ productViewMode: v as "grid" | "list" }); }}
              options={[
                { value: "grid", label: "Grid (tor)" },
                { value: "list", label: "List (siyahı)" },
              ]} />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Switch label="Endirim nişanı" checked={cfg.productCardConfig?.showDiscountBadge !== false}
              onChange={(v) => nest("productCardConfig", { showDiscountBadge: v })} />
            <Switch label="Stok göstəricisi" checked={cfg.productCardConfig?.showStockIndicator !== false}
              onChange={(v) => nest("productCardConfig", { showStockIndicator: v })} />
            <Switch label="'Səbətə' düyməsi" checked={cfg.productCardConfig?.showAddToCartButton !== false}
              onChange={(v) => nest("productCardConfig", { showAddToCartButton: v })} />
            <Switch label="Reytinq göstər" checked={cfg.productCardConfig?.showRating !== false}
              onChange={(v) => nest("productCardConfig", { showRating: v })} />
          </div>
        </div>
      </div>

      {/* Katalog */}
      <div className={card}>
        <h3 className={cardTitle}><Grid className="h-4 w-4 text-emerald-600" /> Katalog Səhifəsi</h3>
        <div className={fieldGrid}>
          <Select label="Səhifə başına məhsul" name="productsPerPage" value={cfg.productsPerPage || "12"}
            onChange={(v) => set({ productsPerPage: v })}
            options={["8", "12", "16", "24", "36"].map((n) => ({ value: n, label: `${n} məhsul` }))} />
          <Select label="Defolt sıralama" name="defaultSort" value={cfg.defaultSort || "newest"}
            onChange={(v) => set({ defaultSort: v })}
            options={[
              { value: "newest", label: "Ən yenilər" },
              { value: "price-asc", label: "Qiymət: ucuz → baha" },
              { value: "price-desc", label: "Qiymət: baha → ucuz" },
              { value: "popular", label: "Ən çox satılan" },
              { value: "name-asc", label: "Ad: A → Z" },
            ]} />
          <Select label="Grid sütunları" name="gridColumns" value={cfg.gridColumns || "4"}
            onChange={(v) => set({ gridColumns: v })}
            options={[
              { value: "2", label: "2 sütun" },
              { value: "3", label: "3 sütun" },
              { value: "4", label: "4 sütun" },
            ]} />
        </div>
      </div>

      {/* Widget-lar */}
      <div className={card}>
        <h3 className={cardTitle}><Sparkles className="h-4 w-4 text-emerald-600" /> Widget-lar</h3>
        <div className="space-y-5">
          <div>
            <Switch label="'Yuxarı qayıt' düyməsi" checked={cfg.backToTop?.enabled !== false}
              onChange={(v) => nest("backToTop", { enabled: v })} />
            {cfg.backToTop?.enabled !== false && (
              <div className="mt-3 max-w-xs">
                <Input label="Neçə pikseldən sonra görünsün" type="number" value={String(cfg.backToTop?.showAfter ?? 300)}
                  onChange={(v) => nest("backToTop", { showAfter: Math.max(0, Number(v) || 0) })} />
              </div>
            )}
          </div>
          <div>
            <Switch label="Çərəz razılığı (cookie banner)" checked={cfg.cookieConsent?.enabled !== false}
              onChange={(v) => nest("cookieConsent", { enabled: v })} />
            {cfg.cookieConsent?.enabled !== false && (
              <div className="mt-3 space-y-3">
                <Textarea label="Banner mətni" value={cfg.cookieConsent?.message || ""}
                  onChange={(e) => nest("cookieConsent", { message: e.target.value })} rows={2}
                  placeholder="Sayt təcrübənizi yaxşılaşdırmaq üçün çərəzlərdən istifadə edirik." />
                <Input label="Siyasət linki" value={cfg.cookieConsent?.policyLink || ""}
                  onChange={(v) => nest("cookieConsent", { policyLink: v })} placeholder="/cookies" />
              </div>
            )}
          </div>
          <div>
            <Switch label="Stok göstəricisi (kartlarda)" checked={cfg.stockIndicator?.enabled !== false}
              onChange={(v) => nest("stockIndicator", { enabled: v })} />
            {cfg.stockIndicator?.enabled !== false && (
              <div className={fieldGrid + " mt-3"}>
                <Select label="Göstərici tipi" name="stockIndicatorType" value={cfg.stockIndicator?.type || "bar"}
                  onChange={(v) => nest("stockIndicator", { type: v as "bar" | "text" })}
                  options={[{ value: "bar", label: "Vizual bar" }, { value: "text", label: "Yazı" }]} />
                <Input label="Aşağı stok həddi (ədəd)" type="number" value={String(cfg.stockIndicator?.threshold ?? 10)}
                  onChange={(v) => nest("stockIndicator", { threshold: Math.max(0, Number(v) || 0) })} />
              </div>
            )}
          </div>
          <div>
            <Switch label="Son baxılan məhsullar" checked={cfg.recentlyViewed?.enabled !== false}
              onChange={(v) => nest("recentlyViewed", { enabled: v })} />
            {cfg.recentlyViewed?.enabled !== false && (
              <div className="mt-3 max-w-xs">
                <Input label="Maksimum məhsul sayı" type="number" value={String(cfg.recentlyViewed?.maxItems ?? 4)}
                  onChange={(v) => nest("recentlyViewed", { maxItems: Math.min(12, Math.max(1, Number(v) || 4)) })} />
              </div>
            )}
          </div>
          <div>
            <Input label="Pulsuz çatdırılma həddi (₼)" type="number" value={String(cfg.freeShippingThreshold ?? 50)} onChange={v => setCfg(s => ({ ...s, freeShippingThreshold: Math.max(0, Number(v) || 0) }))} />
            <Switch label="Minimum sifariş məbləği" checked={Boolean(cfg.minimumOrderAmount?.enabled)}
              onChange={(v) => nest("minimumOrderAmount", { enabled: v })} />
            {cfg.minimumOrderAmount?.enabled && (
              <div className="mt-3 space-y-3">
                <div className={fieldGrid}>
                  <Input label="Minimum məbləğ (₼)" type="number" value={String(cfg.minimumOrderAmount?.amount ?? 20)}
                    onChange={(v) => nest("minimumOrderAmount", { amount: Math.max(0, Number(v) || 0) })} />
                  <Input label="Xəbərdarlıq mətni" value={cfg.minimumOrderAmount?.message || ""}
                    onChange={(v) => nest("minimumOrderAmount", { message: v })} placeholder="Minimum sifariş məbləği 20₼" />
                </div>
                <p className="text-xs text-slate-500">Səbətdə məbləğ minimuma çatmadıqda xəbərdarlıq göstərilir və sifariş düyməsi bloklanır.</p>
              </div>
            )}
          </div>
          <div>
            <Switch label="Sosial paylaşım düymələri" checked={cfg.socialSharing?.enabled !== false}
              onChange={(v) => nest("socialSharing", { enabled: v })} />
            {cfg.socialSharing?.enabled !== false && (
              <div className="mt-3">
                <p className="text-xs font-semibold text-slate-600 mb-2">Göstəriləcək platformalar</p>
                <div className="flex flex-wrap gap-2">
                  {["facebook", "twitter", "whatsapp", "telegram"].map((p) => {
                    const active = sharePlatforms.length === 0 || sharePlatforms.includes(p);
                    return (
                      <button key={p} type="button" onClick={() => toggleSharePlatform(p)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-bold capitalize transition ${active ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-white text-slate-400"}`}>
                        {p}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-slate-400">Heç biri seçilməyibsə hamısı göstərilir. Seçim etdikdə yalnız seçilənlər (+ Email, Link kopyala) qalır.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Əlaqə & məkan */}
      <div className={card}>
        <h3 className={cardTitle}><Phone className="h-4 w-4 text-emerald-600" /> Əlaqə & İş Saatları</h3>
        <div className="space-y-4">
          <div className={fieldGrid}>
            <Input label="İş saatı açılışı" value={cfg.businessHours?.open || ""} placeholder="09:00"
              onChange={(v) => setBusinessHour('open', v)} />
            <Input label="İş saatı bağlanması" value={cfg.businessHours?.close || ""} placeholder="21:00"
              onChange={(v) => setBusinessHour('close', v)} />
          </div>
          <Input label="İş saatı etiketi" value={cfg.businessHours?.label || ""} placeholder="Hər gün"
            onChange={(v) => nest("businessHours", { label: v })} />
          <p className="text-[11px] text-slate-400 -mt-2">Açılış/bağlanma saatları mağaza saatları (təhvil slotları, header) ilə sinxronlaşır.</p>
          <div className={fieldGrid}>
            <Input label="Ünvan" value={cfg.contactAddress || ""} placeholder="Bakı, Azərbaycan"
              onChange={(v) => set({ contactAddress: v })} />
            <Input label="Xəritə linki" value={cfg.mapUrl || ""} placeholder="https://maps.google.com/..."
              onChange={(v) => set({ mapUrl: v })} helper="Footer-da 'Xəritədə aç' linki kimi görünür" />
          </div>
          <Textarea label="Çatdırılma məlumatı" value={cfg.deliveryInfo || ""} rows={2}
            onChange={(e) => set({ deliveryInfo: e.target.value })}
            placeholder="Bakı üzrə 24 saat, regionlara 1-3 iş günü..." />
        </div>
      </div>

      {/* Sosial şəbəkələr (geniş) */}
      <div className={card}>
        <h3 className={cardTitle}><Share2 className="h-4 w-4 text-emerald-600" /> Sosial Şəbəkələr</h3>
        <div className={fieldGrid}>
          {(["facebook", "instagram", "twitter", "youtube", "tiktok", "whatsapp"] as const).map((net) => (
            <Input key={net} label={net[0].toUpperCase() + net.slice(1)} value={cfg.socialLinks?.[net] || ""}
              placeholder={`https://${net}.com/...`} onChange={(v) => nest("socialLinks", { [net]: v })} />
          ))}
        </div>
        <p className="mt-3 text-[11px] text-slate-400">Doldurulan linklər footer-dəki sosial bölmədə görünür. Üst hissədəki tək sahələr (Instagram, Facebook və s.) ilə birlikdə işləyir.</p>
      </div>

      {/* Analitika & chat */}
      <div className={card}>
        <h3 className={cardTitle}><Monitor className="h-4 w-4 text-emerald-600" /> Analitika & Canlı Dəstək</h3>
        <div className="space-y-4">
          <div className={fieldGrid}>
            <Input label="Facebook Pixel ID" value={cfg.facebookPixelId || ""} placeholder="123456789012345"
              onChange={(v) => set({ facebookPixelId: v })} />
            <Input label="Google Tag Manager ID" value={cfg.gtmId || cfg.googleTagManagerId || ""} placeholder="GTM-XXXXXX"
              onChange={(v) => set({ gtmId: v })} />
          </div>
          <Textarea label="Canlı dəstək skripti" value={cfg.liveChatScript || ""} rows={5}
            onChange={(e) => set({ liveChatScript: e.target.value })}
            placeholder={'<script type="text/javascript">\n// Tawk.to, Intercom, Crisp və s. kodu\n</script>'} />
          <p className="text-[11px] text-slate-400">Skript storefront-a avtomatik inyeksiya olunur. Yalnız etibarlı mənbələrdən kod yapışdırın.</p>
        </div>
      </div>

      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 px-4 py-3 shadow-sm"
      >
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <ToggleLeft className="h-4 w-4 text-emerald-500" />
          <span>Dəyişikliklər təsdiqləndikdən sonra vitrində tətbiq olunur.</span>
        </div>
        <Button onClick={onSave} variant="primary" disabled={isSaving || !hasUnsavedChanges}>
          <Save className="h-4 w-4" />
          {isSaving ? "Yadda saxlanılır…" : "Dəyişiklikləri yadda saxla"}
        </Button>
      </motion.div>
    </div>
  );
};

// =========================================================
//   TAB LIST
// =========================================================
const settingsTabs: SettingTab[] = [
  {
    id: "general",
    label: "Ümumi",
    icon: Settings,
    component: GeneralSettings,
  },
  {
    id: "store-finance",
    label: "Mağaza & Maliyyə",
    icon: DollarSign,
    component: StoreFinanceSettings,
  },
  {
    id: "content-management",
    label: "Məzmun",
    icon: Layout,
    component: ContentManagementSettings,
  },
  {
    id: "storefront-display",
    label: "Storefront",
    icon: Grid,
    component: StorefrontDisplaySettings,
  },
  {
    id: "storefront-features",
    label: "Təkmil funksiyalar",
    icon: ToggleLeft,
    component: StorefrontFeaturesSettings,
  },
  {
    id: "navigation-menu",
    label: "Navigasiya",
    icon: Menu,
    component: NavigationMenuSettings,
  },
  {
    id: "seo-analytics",
    label: "SEO & Analytics",
    icon: Globe2,
    component: SEOAnalyticsSettings,
  },
  {
    id: "testimonials-faq",
    label: "Rəylər & FAQ",
    icon: MessageSquare,
    component: TestimonialsFAQSettings,
  },
  {
    id: "premium-ui",
    label: "Premium UI",
    icon: Sparkles,
    component: PremiumUISettings,
  },
  {
    id: "system-advanced",
    label: "Sistem",
    icon: Code,
    component: SystemAdvancedSettings,
  },
  {
    id: "user-preferences",
    label: "Admin UI",
    icon: User,
    component: UserPreferences,
  },
  {
    id: "security-data",
    label: "Təhlükəsizlik",
    icon: Shield,
    component: SecurityDataSettings,
  },
];

// =========================================================
//   MAIN SETTINGS PAGE
// =========================================================
export default function AdminSettingsPage() {
  const storefrontConfig = useApp(state => state.storefrontConfig);
  const adminUIState = useApp(state => state.adminUIState);
  const updateStorefrontConfig = useApp(state => state.updateStorefrontConfig);
  const setAdminUIState = useApp(state => state.setAdminUIState);
  const { collapsed, setCollapsed, theme, setTheme } = useAdminAppearance();

  const [activeTab, setActiveTab] = useState<string>("general");
  const [isSaving, setIsSaving] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [maintenanceIntent, setMaintenanceIntent] = useState<boolean | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [search, setSearch] = useState("");
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [loadKey, setLoadKey] = useState(0);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const saveLock = useRef(false);
  const { user: adminUser } = useAdminAuth();
  const canEditStore = ["ADMIN", "SUPERADMIN"].includes(adminUser?.role ?? "");
  useEffect(() => {
    const controller = new AbortController();
    adminFetch<{ settings: Partial<StorefrontConfig> }>("/api/admin/settings", { signal: controller.signal, cache: "no-store" })
      .then(data => { if (!controller.signal.aborted) updateStorefrontConfig(data.settings); })
      .catch(error => { if (!controller.signal.aborted) setLoadError(error.message || "Ayarlar yüklənmədi"); })
      .finally(() => { if (!controller.signal.aborted) setSettingsLoading(false); });
    return () => controller.abort();
  }, [loadKey, updateStorefrontConfig]);

  // Tam default dəyərlər (orijinaldakı kimi)
  const defaultStorefrontConfig = useMemo<
    StorefrontConfig & {
      vatRate?: number;
      contactPhone?: string;
      contactEmail?: string;
      shippingFee?: number;
      locale?: string;
    }
  >(
    () =>
      storefrontConfig ?? {
        currency: "AZN",
        locale: "az-AZ",
        vatRate: 0.18,
        contactEmail: "info@yaylaq.az",
        contactPhone: "",
        shippingFee: 0,
        ...defaultStorefrontPalette,
        logoUrl: "/yaylaq-mark.jpg",
        siteTitle: "Yaylaq",
        siteDescription: "Təbii kənd məhsulları",
        fontFamily: "system",
        headingFont: "editorial",
        containerWidth: "default",
        spacingSize: "medium",
        enablePageTransitions: true,
        enableHoverEffects: true,
        animationSpeed: "normal",
        enableShadows: true,
        enableRoundedCorners: true,
        enableGradients: true,
        heroTitle: "Təbii məhsullar bir klik uzağınızda",
        heroSubtitle: "100% organik və təzə",
        heroButtonText: "Sifariş et",
        heroButtonLink: "/products",
        heroImageUrl: "",
        topBannerText:
          freeDeliveryPromotion,
        topBannerEnabled: true,
        stats: [],
        footerCopyright:
          "© 2024 Yaylaq. Bütün hüquqlar qorunur.",
        footerAboutText:
          "Təbiətin əvəzsiz nemətləri bir klik uzağınızda. 100% organik və təzə məhsullar.",
        headerBanners: [
          {
            text: freeDeliveryPromotion,
            color: "from-emerald-600 to-teal-600",
            link: "",
          },
          {
            text: introductoryPromotion,
            color: "from-orange-500 to-red-500",
            link: "",
          },
        ],
        headerTopBar: {
          tagline: "Gədəbəy & Gəncə ailə təsərrüfatları",
          location: "Özü götürmə & Çatdırılma",
          hours: "Hər gün 09:00 - 21:00",
        },
        footerQuickLinks: [
          { label: "Ana Səhifə", href: "/" },
          { label: "Haqqımızda", href: "/about" },
          { label: "FAQ", href: "/faq" },
        ],
        trustBadges: [
          {
            icon: "🌿",
            title: "100% Organik",
            description: "Təbii məhsullar",
          },
          {
            icon: "🚚",
            title: "Sürətli Çatdırılma",
            description: "24 saat ərzində",
          },
          {
            icon: "💯",
            title: "Keyfiyyət Təminatı",
            description: "Təzəlik zəmanəti",
          },
        ],
        socialInstagram: "",
        socialFacebook: "",
        socialWhatsapp: "",
        socialTelegram: "",
        socialYoutube: "",
        socialTwitter: "",
        // Storefront Display
        productViewMode: "grid",
        productsPerPage: "12",
        defaultSort: "newest",
        gridColumns: "3",
        showProductDescription: true,
        showStockQuantity: true,
        showAddToCartNotification: true,
        // SEO & Analytics
        metaTitle:
          "Yaylaq – Təbii Kənd Məhsulları və Azərbaycanın Yerli Nemətləri",
        metaDescription:
          "Yaylaq-dan təbii bal, pendir, qaymaq və kənd nemətləri sifariş edin. Azərbaycanda ünvana çatdırılma, təhlükəsiz ödəniş və təzə məhsullar.",
        metaKeywords: [
          "təbii kənd məhsulları",
          "Azərbaycan kənd məhsulları",
          "Gədəbəy balı",
          "təbii bal",
          "kənd pendiri",
          "qaymaq",
          "orqanik məhsullar",
          "kənd nemətləri",
          "evə çatdırılma",
        ],
        canonicalUrl: "https://yaylaq.az",
        ogImage: "/og-image.jpg",
        twitterCard: "summary_large_image",
        twitterSite: "@yaylaq",
        robotsTxt: "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\nDisallow: /cart\nDisallow: /checkout\nDisallow: /account\nDisallow: /login\nDisallow: /signup\nSitemap: https://yaylaq.az/sitemap.xml",
        sitemapEnabled: true,
        structuredData: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "OnlineStore",
          name: "Yaylaq",
          url: "https://yaylaq.az",
          logo: "https://yaylaq.az/yaylaq-mark.jpg",
          image: "https://yaylaq.az/og-image.jpg",
          description: "Azərbaycanın təbii kənd məhsulları və yerli nemətləri.",
          inLanguage: "az",
          areaServed: { "@type": "Country", name: "Azərbaycan" },
          sameAs: [
            "https://instagram.com/yaylaq",
            "https://tiktok.com/@yaylaq",
          ],
          contactPoint: {
            "@type": "ContactPoint",
            telephone: "+994773676021",
            contactType: "customer service",
            availableLanguage: ["az", "ru", "en"],
          },
        }, null, 2),
        googleAnalyticsId: "",
        gtmId: "",
        customAnalyticsCode: "",
        // Navigation
        mainNavigation: [
          { label: "Ana Səhifə", href: "/", icon: "🏠" },
          { label: "Məhsullar", href: "/products", icon: "🛒" },
          { label: "Haqqımızda", href: "/about", icon: "ℹ️" },
          { label: "Əlaqə", href: "/contact", icon: "📞" },
        ],
        categoryNavigation: [
          {
            label: "Meyvə və Tərəvəz",
            href: "/category/fruits-vegetables",
            icon: "🍎",
          },
          {
            label: "Süd Məhsulları",
            href: "/category/dairy",
            icon: "🥛",
          },
          {
            label: "Bal və Mürəbbə",
            href: "/category/honey-jam",
            icon: "🍯",
          },
        ],
        // Testimonials & FAQ
        testimonials: [
          {
            name: "Əli Vəliyev",
            role: "Qaiməkam",
            text: "Məhsullarınız çox yaxşıdır, həmişə sifariş edirəm.",
            rating: 5,
          },
          {
            name: "Ayşə Məmmədova",
            role: "Ev xanımı",
            text: "Təzə və keyfiyyətli məhsullar üçün təşəkkürlər.",
            rating: 5,
          },
        ],
        faq: [
          {
            question: "Çatdırılma neçə gün çəkir?",
            answer: "Çatdırılma adətən 1-3 iş günü çəkir.",
          },
          {
            question: "Məhsullar təzədir?",
            answer:
              "Bəli, bütün məhsullarımız birbaşa kənd təsərrüfatlarından gətirilir.",
          },
        ],
        // System & Advanced
        maintenanceMode: false,
        maintenanceMessage:
          "Sayt texniki baxışdadır. Yaxın zamanda geri qayıdacağıq.",
        customCss: "",
        customJs: "",
        showAnnouncementBanner: false,
        announcementText: "",
        announcementColor: "#f59e0b",
        // Təkmil funksiyalar
        enableWishlist: true,
        enableReviews: true,
        enableWhatsappButton: true,
        enableLowStockBadge: true,
        enableVatOnPrices: false,
        productCardConfig: {
          layout: "grid",
          showRating: true,
          showDiscountBadge: true,
          showStockIndicator: true,
          showAddToCartButton: true,
          cardStyle: "default",
        },
        backToTop: { enabled: true, showAfter: 300 },
        cookieConsent: {
          enabled: true,
          message: "Sayt təcrübənizi yaxşılaşdırmaq üçün çərəzlərdən istifadə edirik.",
          policyLink: "/cookies",
        },
        stockIndicator: { enabled: true, type: "bar", threshold: 10 },
        socialSharing: { enabled: true, platforms: [] },
        minimumOrderAmount: { enabled: false, amount: 20, message: "" },
        recentlyViewed: { enabled: true, maxItems: 4 },
        businessHours: { open: "09:00", close: "21:00", label: "Hər gün" },
        contactAddress: "",
        mapUrl: "",
        deliveryInfo: "",
        socialLinks: {},
        facebookPixelId: "",
        liveChatScript: "",
        // Hesabat & Büdcə (daily report)
        dailyReport: {
          budgetPercent: 20,
          marginTarget: 30,
          idleDays: 30,
          monthlySalesTarget: 0,
          expenseRatioLimit: 40,
          marginFloor: 20,
          spoilageLimit: 5,
        },
      },
    [storefrontConfig]
  );

  const defaultUIState = useMemo<AdminUIState>(() => ({
    ...adminUIState,
    sidebarOpen: !collapsed,
    theme,
  }), [adminUIState, collapsed, theme]);

  const [storeDraft, setStoreDraft] = useState<Partial<typeof defaultStorefrontConfig>>();
  const [uiDraft, setUIDraft] = useState<Partial<AdminUIState>>();
  const localStorefrontConfig = useMemo(() => ({ ...defaultStorefrontConfig, ...storeDraft }), [defaultStorefrontConfig, storeDraft]);
  const localUIState = useMemo(() => ({ ...defaultUIState, ...uiDraft }), [defaultUIState, uiDraft]);
  const preparedConfig = useMemo(() => prepareStorefrontDraft(defaultStorefrontConfig, localStorefrontConfig), [defaultStorefrontConfig, localStorefrontConfig]);
  const pendingStoreChanges = useMemo(() => storefrontSettingChanges(defaultStorefrontConfig, preparedConfig), [defaultStorefrontConfig, preparedConfig]);
  const pendingPatch = useMemo(() => storefrontSettingsPatch(defaultStorefrontConfig, preparedConfig), [defaultStorefrontConfig, preparedConfig]);
  const readinessCheck = useMemo(() => pendingStoreChanges.length ? settingsPatchSchema.safeParse(pendingPatch) : null, [pendingStoreChanges.length, pendingPatch]);
  const readinessIssues = readinessCheck && !readinessCheck.success ? readinessCheck.error.issues.map(issue => ({ field: issue.path.map(String).join('.'), message: issue.message })) : [];
  const changedCount = pendingStoreChanges.length + settingChanges(defaultUIState, localUIState).length;
  const hasUnsavedChanges = changedCount > 0;
  const reviewDisabled = !hasUnsavedChanges || isSaving || settingsLoading || !!loadError || (!canEditStore && pendingStoreChanges.length > 0);
  const requestReview = useCallback(() => {
    if (!reviewDisabled) setReviewOpen(true);
  }, [reviewDisabled]);
  const discardChanges = useCallback(() => {
    setStoreDraft(undefined);
    setUIDraft(undefined);
    setSaveError("");
    setSaveSuccess(false);
    setReviewOpen(false);
  }, []);
  const selectTab = useCallback((id: string) => {
    setActiveTab(id);
    setSearch("");
  }, []);
  if (reviewOpen && !hasUnsavedChanges) setReviewOpen(false);

  const setLocalStorefrontConfig = useCallback((value: React.SetStateAction<typeof defaultStorefrontConfig>) => {
    setStoreDraft(current => {
      const effective = { ...defaultStorefrontConfig, ...current };
      const next = typeof value === 'function' ? value(effective) : value;
      return updateStorefrontDraft(defaultStorefrontConfig, current, next);
    });
  }, [defaultStorefrontConfig]);
  const setLocalUIState = useCallback((value: React.SetStateAction<AdminUIState>) => {
    setUIDraft(current => {
      const effective = { ...defaultUIState, ...current };
      const next = typeof value === 'function' ? value(effective) : value;
      const edits = Object.fromEntries(settingChanges(effective, next).map(change => [change.key, change.after]));
      return Object.fromEntries(settingChanges(defaultUIState, { ...current, ...edits }).map(change => [change.key, change.after]));
    });
  }, [defaultUIState]);
  const updateLocalStorefrontConfig = setLocalStorefrontConfig;
  const updateLocalUIState = setLocalUIState;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!hasUnsavedChanges) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasUnsavedChanges]);

  const handleSave = useCallback(async () => {
    if (saveLock.current || settingsLoading || loadError) return;
    saveLock.current = true;
    setIsSaving(true);
    setSaveError("");
    setSaveSuccess(false);
    try {
      const syncedConfig = preparedConfig;
      const patch = pendingPatch;
      if (Object.keys(patch).length && !canEditStore) throw new Error("Mağaza ayarlarını yalnız admin dəyişə bilər");
      if (Object.keys(patch).length) {
        const check = settingsPatchSchema.safeParse(patch);
        if (!check.success) throw new Error(check.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join(' · '));
        const response = await adminRequest("/api/admin/settings", {
          method: "POST",
          body: check.data,
        });
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || `Ayarlar saxlanmadı (${response.status})`);
        }
        // Update precisely the fields successfully saved. Keep undefined locally for optional reset values.
        const savedFields = Object.fromEntries(Object.keys(check.data).map(key => [key, syncedConfig[key as keyof typeof syncedConfig]]));
        updateStorefrontConfig(savedFields);
      }
      const uiChanges = settingChanges(defaultUIState, localUIState);
      if (uiChanges.length) {
        if (uiChanges.some(change => change.key === 'sidebarOpen')) setCollapsed(!localUIState.sidebarOpen);
        if (uiChanges.some(change => change.key === 'theme')) setTheme(localUIState.theme);
        setAdminUIState(Object.fromEntries(uiChanges.map(change => [change.key, change.after])));
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Ayarlar saxlanmadı");
      setIsSaving(false);
      saveLock.current = false;
      return;
    }
    setIsSaving(false);
    saveLock.current = false;
    setSaveSuccess(true);
    setReviewOpen(false);
    setSavedAt(new Date().toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit' }));
    setStoreDraft(current => current === storeDraft ? undefined : current);
    setUIDraft(current => current === uiDraft ? undefined : current);
  }, [storeDraft, uiDraft, preparedConfig, pendingPatch, localUIState, updateStorefrontConfig, setAdminUIState, settingsLoading, loadError, defaultUIState, canEditStore, setCollapsed, setTheme]);

  const maintenanceActive = defaultStorefrontConfig.maintenanceMode === true;

  async function changeStorefrontAvailability() {
    if (saveLock.current || settingsLoading || loadError || !canEditStore) return;
    if (maintenanceIntent === null) return;
    const next = maintenanceIntent;
    saveLock.current = true;
    setIsSaving(true);
    setSaveError('');
    try {
      await adminFetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'x-settings-intent': 'storefront-availability' },
        body: { maintenanceMode: next },
      });
      updateStorefrontConfig({ maintenanceMode: next });
      setMaintenanceIntent(null);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Mağazanın vəziyyəti dəyişmədi.');
    } finally {
      saveLock.current = false;
      setIsSaving(false);
    }
  }

  useEffect(() => {
    const keyboardSave = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        requestReview();
      }
    };
    window.addEventListener('keydown', keyboardSave);
    return () => window.removeEventListener('keydown', keyboardSave);
  }, [requestReview]);

  const ActiveComponent = useMemo(() => {
    const tab = settingsTabs.find((t) => t.id === activeTab);
    if (!tab) return null;
    const Component = tab.component;
    return (
      <Component
        localStorefrontConfig={localStorefrontConfig}
        setLocalStorefrontConfig={updateLocalStorefrontConfig}
        localUIState={localUIState}
        setLocalUIState={updateLocalUIState}
        onSave={requestReview}
        isSaving={isSaving}
        hasUnsavedChanges={hasUnsavedChanges}
      />
    );
  }, [
    activeTab,
    localStorefrontConfig,
    localUIState,
    updateLocalStorefrontConfig,
    updateLocalUIState,
    requestReview,
    isSaving,
    hasUnsavedChanges,
  ]);

  return (
    <MotionConfig reducedMotion="user">
    <div className="settings-workspace">
      <PendingChangesGuard dirty={hasUnsavedChanges} onDiscard={discardChanges} />
      <SettingsWorkspaceHeader title={localStorefrontConfig.siteTitle} color={localStorefrontConfig.primaryColor} maintenance={maintenanceActive} ready={!settingsLoading && !loadError}>
          <label className="settings-subtle-button cursor-pointer" title="Ayarları JSON faylı kimi yüklə">
            <Download size={16}/> İdxal
            <input type="file" accept="application/json,.json" className="sr-only" disabled={!canEditStore || settingsLoading || isSaving || !!loadError} onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              try {
                if (file.size > 1_000_000) throw new Error('Ayar faylı 1 MB-dan böyük ola bilməz');
                const parsed = JSON.parse(await file.text());
                const candidate = parsed?.settings && typeof parsed.settings === 'object' ? parsed.settings : parsed;
                if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) throw new Error('Fayl formatı düzgün deyil');
                const merged = { ...defaultStorefrontConfig, ...candidate, maintenanceMode: defaultStorefrontConfig.maintenanceMode };
                const patch = storefrontSettingsPatch(defaultStorefrontConfig, merged);
                if (Object.keys(patch).length) {
                  const check = settingsPatchSchema.safeParse(patch);
                  if (!check.success) throw new Error(check.error.issues[0]?.message || 'Ayarlar yoxlamadan keçmədi');
                }
                setLocalStorefrontConfig(merged);
                setSaveError('');
              } catch (error) {
                setSaveError(error instanceof Error ? error.message : 'Fayl oxunmadı');
              }
            }} />
          </label>
          <button type="button" className="settings-subtle-button" title="Bütün ayarları JSON kimi yüklə" disabled={settingsLoading || !!loadError}
            onClick={() => {
              const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), settings: localStorefrontConfig }, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url; link.download = `yaylaq-ayarlar-${new Date().toISOString().slice(0, 10)}.json`; link.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}>
            <Upload size={16}/> İxrac
          </button>
          <Link href="/" target="_blank" rel="noopener noreferrer" className="settings-subtle-button"><Monitor size={16} aria-hidden="true" /> Mağazaya bax</Link>
      </SettingsWorkspaceHeader>
      {!settingsLoading && !loadError && (maintenanceActive || activeTab === 'system-advanced') && (
        <section className="ui-panel mb-5 flex flex-wrap items-center justify-between gap-3 p-4" aria-label="Mağazanın vəziyyəti">
          <p className="text-sm font-semibold">{maintenanceActive ? 'Mağaza ziyarətçilər üçün bağlıdır' : 'Mağaza ziyarətçilər üçün açıqdır'}</p>
          {canEditStore && <Button variant={maintenanceActive ? 'primary' : 'danger'} disabled={isSaving} onClick={() => { setSaveError(""); setMaintenanceIntent(!maintenanceActive); }}>
            {maintenanceActive ? 'Mağazanı aç' : 'Texniki baxışı başlat'}
          </Button>}
        </section>
      )}
      {!settingsLoading && !loadError && <SettingsReadiness changes={changedCount} editable={canEditStore} issues={readinessIssues} />}
      {reviewOpen && <SettingsReview baseline={defaultStorefrontConfig} draft={preparedConfig} baselineUI={defaultUIState} draftUI={localUIState} pending={isSaving} error={saveError} issues={readinessIssues} onClose={() => setReviewOpen(false)} onSave={handleSave} />}
      {maintenanceIntent !== null && <ConfirmDialog open title={maintenanceIntent ? "Texniki baxışı başlat" : "Mağazanı aç"} description={maintenanceIntent ? "Mağaza ziyarətçilər üçün bağlanacaq." : "Mağaza yenidən ziyarətçilər üçün əlçatan olacaq."} mode={maintenanceIntent ? "danger" : "default"} pending={isSaving} error={saveError} confirmLabel={maintenanceIntent ? "Mağazanı bağla" : "Mağazanı aç"} onClose={() => setMaintenanceIntent(null)} onConfirm={() => void changeStorefrontAvailability()} />}
      {!canEditStore && adminUser && <div role="status" className="mb-5 rounded-ui-sm border border-ui-line bg-ui-tint p-4 text-xs leading-6 text-slate-500">Bu hesab mağaza ayarlarına yalnız baxa bilər. Şəxsi şifrənizi təhlükəsizlik bölməsindən yeniləyə bilərsiniz.</div>}
      {loadError && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">{loadError}<button onClick={() => { setSettingsLoading(true); setLoadError(""); setLoadKey(key => key + 1); }} className="min-h-11 font-bold underline">Yenidən yüklə</button></div>}
      {saveError && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">{saveError}</div>}
      {saveSuccess && !hasUnsavedChanges && <div className="settings-success" role="status"><Check size={18} aria-hidden="true" /> Dəyişikliklər yadda saxlandı.</div>}

      <div className="settings-workspace-grid">
        <SettingsNavigator sections={settingsTabs} active={activeTab} search={search} onSearch={setSearch} onSelect={selectTab} />
        <div className="settings-form-panel">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
            >
              <fieldset disabled={isSaving || settingsLoading || !!loadError || (!canEditStore && !["security-data", "user-preferences"].includes(activeTab))} className="min-w-0 disabled:opacity-60">{settingsLoading ? <div role="status" className="flex min-h-60 items-center justify-center gap-3 text-sm text-slate-400"><RefreshCw size={20} className="animate-spin"/>Ayarlar yüklənir…</div> : ActiveComponent}</fieldset>
            </motion.div>
        </div>
      </div>
      <SettingsActionBar changes={changedCount} issues={readinessIssues.length} pending={isSaving} savedAt={savedAt} disabled={reviewDisabled} ready={!settingsLoading && !loadError} failed={!!loadError} onDiscard={discardChanges} onReview={requestReview} />
    </div>
    </MotionConfig>
  );
}
