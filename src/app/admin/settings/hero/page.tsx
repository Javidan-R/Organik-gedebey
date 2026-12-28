'use client';

import { HeroProductSelection } from './HeroProductSelection';
import { useProducts } from '@/hooks/useProducts';
import { adminFetch } from '@/lib/fetch-admin';
import  { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Sparkles, 
  Image as ImageIcon, 
  Save, 
  Eye, 
  EyeOff,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ArrowLeft,
  Settings,
  Package,
  Clock,
  MapPin,
  Award,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { useApp } from '@/lib/store';
import type { HeroAdvancedSettingsProps, HeroTimelineStep, HeroTrustBadge } from '@/components/admin/organisms/HeroConfiguration';
import type { HomeHeroSlide, StorefrontConfig } from '@/lib/types';
import Link from 'next/link';
import Image from '@/components/StorefrontImage';
import { productRegions, type ProductRegionSetting } from '@/lib/commerce/regions';
import { YaylaqPhotoPicker } from '@/components/admin/media/YaylaqPhotoPicker';
import { editorialSceneIds, getHomeScene, homeScenes } from '@/data/home-scenes';

interface ValidationError {
  field: string;
  message: string;
}

export default function HeroConfigurationPage() {
  const storefrontConfig = useApp((s) => s.storefrontConfig);
  const updateStorefrontConfig = useApp((s) => s.updateStorefrontConfig);
  const productQuery = useProducts();
  const products = productQuery.data ?? [];
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [settingsLoadError, setSettingsLoadError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    adminFetch<{ settings: Partial<StorefrontConfig> }>('/api/admin/settings', { signal: controller.signal })
      .then(({ settings }) => { if (!controller.signal.aborted) updateStorefrontConfig(settings); })
      .catch(error => { if (!controller.signal.aborted) setSettingsLoadError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoadingSettings(false); });
    return () => controller.abort();
  }, [updateStorefrontConfig]);

  const [activeTab, setActiveTab] = useState<'basic' | 'advanced' | 'products'>('basic');
  const [showPreview, setShowPreview] = useState(false);
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [draft, setDraft] = useState<Partial<StorefrontConfig>>({});
  const localConfig = { ...storefrontConfig, ...draft };
  const hasChanges = Object.entries(draft).some(([key, value]) =>
    JSON.stringify(value) !== JSON.stringify(storefrontConfig[key as keyof StorefrontConfig]),
  );

  const validateConfig = (): boolean => {
    const newErrors: ValidationError[] = [];

    if (localConfig.heroCarouselSeconds !== undefined && (!Number.isInteger(localConfig.heroCarouselSeconds) || localConfig.heroCarouselSeconds < 5 || localConfig.heroCarouselSeconds > 20)) {
      newErrors.push({ field: 'heroCarouselSeconds', message: 'Slayd müddəti 5–20 tam saniyə olmalıdır' });
    }

    const count = localConfig.heroSliderProductCount;
    if (count !== undefined && (!Number.isInteger(count) || count < 1 || count > 20)) {
      newErrors.push({ field: 'heroSliderProductCount', message: 'Mağaza seçimində 1–20 məhsul göstərilə bilər.' });
    }

    for (const region of localConfig.productRegions ?? []) {
      if (region.name.trim().length < 2 || region.match.length > 24 || region.match.some(alias => alias.trim().length < 2)) {
        newErrors.push({ field: 'productRegions', message: 'Bölgə və uyğun məkan adları ən azı 2 simvol, uyğun adların sayı ən çox 24 olmalıdır.' });
        break;
      }
    }

    setErrors(newErrors);
    return newErrors.length === 0;
  };

  const handleSave = async () => {
    if (!validateConfig()) {
      return;
    }

    if (isSaving || loadingSettings || settingsLoadError) return;
    setSaveError('');
    setIsSaving(true);
    try {
      const changes = Object.fromEntries(Object.entries(localConfig).filter(([key, value]) =>
        (key.startsWith('hero') || key.startsWith('topBanner') || key.startsWith('homeVillage') || key === 'homeStoryCards' || key === 'homeSectionLayout' || key === 'productRegions') &&
        JSON.stringify(value) !== JSON.stringify(storefrontConfig[key as keyof StorefrontConfig])
      ));
      if (Object.keys(changes).length > 0) await adminFetch('/api/admin/settings', { method: 'POST', body: changes });
      updateStorefrontConfig(changes);
      setDraft(current => current === draft ? {} : current);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Ana səhifə ayarları saxlanmadı.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setDraft({});
    setErrors([]);
  };

  const updateConfig = (updates: Partial<StorefrontConfig>) => {
    setDraft(current => ({ ...current, ...updates }));
  };

  const toggleBoolean = (field: keyof StorefrontConfig) => {
    const enabled = localConfig[field] !== false;
    updateConfig({ [field]: !enabled });
  };

  const addTimelineStep = () => {
    const newSteps = localConfig.heroTimelineSteps || [];
    updateConfig({
      heroTimelineSteps: [
        ...newSteps,
        { time: '00:00', label: 'Yeni addım', icon: '📍', color: 'emerald' }
      ]
    });
  };

  const updateTimelineStep = (index: number, updates: Partial<HeroTimelineStep>) => {
    const newSteps = [...(localConfig.heroTimelineSteps || [])];
    newSteps[index] = { ...newSteps[index], ...updates };
    updateConfig({ heroTimelineSteps: newSteps });
  };

  const removeTimelineStep = (index: number) => {
    const newSteps = [...(localConfig.heroTimelineSteps || [])];
    newSteps.splice(index, 1);
    updateConfig({ heroTimelineSteps: newSteps });
  };

  const addHarvestTime = () => {
    const newTimes = localConfig.heroHarvestTimes || [];
    updateConfig({ heroHarvestTimes: [...newTimes, 'Yeni vaxt'] });
  };

  const updateHarvestTime = (index: number, value: string) => {
    const newTimes = [...(localConfig.heroHarvestTimes || [])];
    newTimes[index] = value;
    updateConfig({ heroHarvestTimes: newTimes });
  };

  const removeHarvestTime = (index: number) => {
    const newTimes = [...(localConfig.heroHarvestTimes || [])];
    newTimes.splice(index, 1);
    updateConfig({ heroHarvestTimes: newTimes });
  };

  const addRegion = () => {
    const newRegions = localConfig.heroRegions || [];
    updateConfig({ heroRegions: [...newRegions, 'Yeni bölgə'] });
  };

  const updateRegion = (index: number, value: string) => {
    const newRegions = [...(localConfig.heroRegions || [])];
    newRegions[index] = value;
    updateConfig({ heroRegions: newRegions });
  };

  const removeRegion = (index: number) => {
    const newRegions = [...(localConfig.heroRegions || [])];
    newRegions.splice(index, 1);
    updateConfig({ heroRegions: newRegions });
  };

  const addTrustBadge = () => {
    const newBadges = localConfig.heroTrustBadges || [];
    updateConfig({
      heroTrustBadges: [
        ...newBadges,
        { icon: '🌟', title: 'Yeni badge', description: 'Təsvir' }
      ]
    });
  };

  const updateTrustBadge = (index: number, updates: Partial<HeroTrustBadge>) => {
    const newBadges = [...(localConfig.heroTrustBadges || [])];
    newBadges[index] = { ...newBadges[index], ...updates };
    updateConfig({ heroTrustBadges: newBadges });
  };

  const removeTrustBadge = (index: number) => {
    const newBadges = [...(localConfig.heroTrustBadges || [])];
    newBadges.splice(index, 1);
    updateConfig({ heroTrustBadges: newBadges });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-emerald-50 p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/admin/settings"
            className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-800 mb-4 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Geri qayıt
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl shadow-lg">
                <Sparkles className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Hero Bölməsi Konfiqurasiyası</h1>
                <p className="text-sm text-slate-500">Ana səhifənin görünüşünü idarə edin</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleReset}
                disabled={!hasChanges}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-ui-line hover:bg-slate-50 transition-colors text-sm font-medium text-slate-700 disabled:opacity-50"
              >
                <RefreshCw className="w-4 h-4" />
                Sıfırla
              </button>
              <button
                onClick={() => setShowPreview(!showPreview)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-ui-line hover:bg-slate-50 transition-colors text-sm font-medium text-slate-700"
              >
                {showPreview ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showPreview ? 'Gizlət' : 'Preview'}
              </button>
              <button
                onClick={handleSave}
                disabled={loadingSettings || Boolean(settingsLoadError) || isSaving || !hasChanges}
                className="flex items-center gap-2 px-6 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-emerald-500/20"
              >
                {isSaving ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {isSaving ? 'Yadda saxlanılır...' : 'Yadda saxla'}
              </button>
            </div>
          </div>
        </div>

        {/* Success Message */}
        <AnimatePresence>
          {settingsLoadError && <p role="alert" className="text-sm text-red-700">{settingsLoadError}</p>}
          {saveError && <p role="alert" className="text-sm text-red-700">{saveError}</p>}
          {saveSuccess && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span className="text-sm font-medium text-emerald-800">Konfiqurasiya uğurla yadda saxlandı</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Errors */}
        <AnimatePresence>
          {errors.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-red-800 mb-2">Xətalar:</h4>
                  <ul className="space-y-1">
                    {errors.map((error, idx) => (
                      <li key={idx} className="text-xs text-red-700">
                        • {error.message}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 p-1 bg-ui-surface rounded-ui-sm shadow-ui mb-6 border border-ui-line">
          {[
            { id: 'basic' as const, label: 'Əsas', icon: ImageIcon },
            { id: 'advanced' as const, label: 'Qabaqcıl', icon: Settings },
            { id: 'products' as const, label: 'Məhsullar', icon: Package },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-medium transition-all ${
                activeTab === tab.id
                  ? 'bg-emerald-100 text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-800 hover:bg-slate-50'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="bg-ui-surface rounded-ui border border-ui-line shadow-ui overflow-hidden">
          {activeTab === 'basic' && (
            <BasicSettings config={localConfig} updateConfig={updateConfig} products={products} />
          )}
          {activeTab === 'advanced' && (
            <AdvancedSettings
              config={localConfig}
              updateConfig={updateConfig}
              toggleBoolean={toggleBoolean}
              addTimelineStep={addTimelineStep}
              updateTimelineStep={updateTimelineStep}
              removeTimelineStep={removeTimelineStep}
              addHarvestTime={addHarvestTime}
              updateHarvestTime={updateHarvestTime}
              removeHarvestTime={removeHarvestTime}
              addRegion={addRegion}
              updateRegion={updateRegion}
              removeRegion={removeRegion}
              addTrustBadge={addTrustBadge}
              updateTrustBadge={updateTrustBadge}
              removeTrustBadge={removeTrustBadge}
            />
          )}
          {activeTab === 'products' && (
            <HeroProductSelection
              config={localConfig}
              updateConfig={updateConfig}
              products={products}
            />
          )}
        </div>

        {/* Preview */}
        {showPreview && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 bg-ui-surface rounded-ui border border-ui-line shadow-ui p-8"
          >
            <HomeScenePreview config={localConfig} />
          </motion.div>
        )}
      </div>
    </div>
  );
}

function HomeScenePreview({ config }: { config: StorefrontConfig }) {
  const [index, setIndex] = useState(0);
  const current = config.heroCarouselEnabled === false ? 0 : index;
  const scene = getHomeScene(current, config);

  return (
    <section aria-label="Mənzərə slayderinin önizləməsi">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800"><Eye size={16} /> Slaydların önizləməsi</h3>
      {config.heroCarouselEnabled !== false && (
        <div role="group" aria-label="Önizləmə slaydı" className="mb-3 flex flex-wrap gap-2">
          {homeScenes.map((item, position) => (
            <button type="button" key={item.id} aria-pressed={current === position} onClick={() => setIndex(position)}
              className="rounded-lg border px-3 py-2 text-sm aria-pressed:bg-emerald-900 aria-pressed:text-white">
              {item.name}
            </button>
          ))}
        </div>
      )}
      <div className="relative isolate grid min-h-72 place-items-center overflow-hidden rounded-xl bg-emerald-950 p-6 text-center text-white">
        <Image src={scene.image} fallback={homeScenes[current].image} alt="" fill sizes="(max-width: 720px) 90vw, 760px" className="-z-20 object-cover" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-emerald-950/55" />
        <div>
          <p className="font-serif text-4xl">{scene.title} {scene.accent && <em className="text-amber-200">{scene.accent}</em>}</p>
          <p className="mt-2 text-sm">{scene.text}</p>
          <span className="mt-5 inline-flex rounded-md bg-amber-200 px-4 py-2 text-sm font-bold text-emerald-950">{scene.action}</span>
          <p className="mt-2 text-xs">{scene.href}</p>
        </div>
      </div>
    </section>
  );
}

function BasicSettings({ config, updateConfig, products }: {
  config: StorefrontConfig;
  updateConfig: (updates: Partial<StorefrontConfig>) => void;
  products: { id: string; name: string }[];
}) {
  function updateStory(id: 'morning' | 'gift' | 'village', patch: { title?: string; description?: string; image?: string }) {
    updateConfig({ homeStoryCards: { ...config.homeStoryCards, [id]: { ...config.homeStoryCards?.[id], ...patch } } });
  }

  function updateScene(id: string, patch: Partial<HomeHeroSlide>) {
    const slides = config.heroSlides ?? [];
    const current = slides.find(slide => slide.id === id);
    updateConfig({ heroSlides: [...slides.filter(slide => slide.id !== id), { ...current, ...patch, id }] });
  }

  const catalogRegions = productRegions(config.productRegions);

  function updateRegion(region: ProductRegionSetting) {
    const saved = config.productRegions ?? [];
    updateConfig({ productRegions: saved.some(item => item.id === region.id)
      ? saved.map(item => item.id === region.id ? region : item)
      : [...saved, region] });
  }

  return (
    <div className="p-6 space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-slate-700">Hero Başlığı</label>
          <input
            type="text"
            value={config.heroTitle || ''}
            onChange={(e) => updateConfig({ heroTitle: e.target.value })}
            placeholder="Təbii məhsullar bir klik uzağınızda"
            className="w-full px-4 py-3 rounded-xl border border-ui-line focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-all text-sm"
          />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-slate-700">Hero Alt Başlığı</label>
          <input
            type="text"
            value={config.heroSubtitle || ''}
            onChange={(e) => updateConfig({ heroSubtitle: e.target.value })}
            placeholder="100% organik və təzə"
            className="w-full px-4 py-3 rounded-xl border border-ui-line focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-all text-sm"
          />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-slate-700">Düymə Mətni</label>
          <input
            type="text"
            value={config.heroButtonText || ''}
            onChange={(e) => updateConfig({ heroButtonText: e.target.value })}
            placeholder="Sifariş et"
            className="w-full px-4 py-3 rounded-xl border border-ui-line focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-all text-sm"
          />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-slate-700">Düymə Linki</label>
          <input
            type="text"
            value={config.heroButtonLink || ''}
            onChange={(e) => updateConfig({ heroButtonLink: e.target.value })}
            placeholder="/products"
            className="w-full px-4 py-3 rounded-xl border border-ui-line focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-all text-sm"
          />
        </div>
      </div>
      <div className="space-y-2">
        <label className="block text-sm font-semibold text-slate-700">Hero Şəkil URL</label>
        <input
          type="text"
          value={config.heroImageUrl || ''}
          onChange={(e) => updateConfig({ heroImageUrl: e.target.value })}
          placeholder="/images/home/yaylaq-sufre.jpg"
          className="w-full px-4 py-3 rounded-xl border border-ui-line focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-all text-sm"
        />
        <p className="text-xs text-slate-500">Boş qoyulsa default şəkil istifadə olunacaq</p>
      </div>
      <fieldset className="grid gap-4 rounded-xl border border-ui-line p-4">
        <legend className="px-2 text-sm font-bold text-slate-800">Mənzərə slayderi</legend>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={config.heroCarouselEnabled !== false}
          onChange={event => updateConfig({ heroCarouselEnabled: event.target.checked })} /> Mənzərə slaydlarını göstər</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={config.heroCarouselAutoplay !== false}
          onChange={event => updateConfig({ heroCarouselAutoplay: event.target.checked })} /> Avtomatik keçidi aktiv et</label>
        <label className="grid max-w-48 gap-1 text-sm">Keçid müddəti (saniyə)
          <input type="number" min={5} max={20} step={1} className="rounded-xl border p-3" value={config.heroCarouselSeconds ?? 8}
            onChange={event => updateConfig({ heroCarouselSeconds: event.target.value === '' ? undefined : event.target.valueAsNumber })} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={config.heroSpotlightEnabled !== false}
            onChange={event => updateConfig({ heroSpotlightEnabled: event.target.checked })} />
          Yaylaq bazarında hər səhnə üçün üçədək stokda olan məhsul göstər
        </label>
        <div className="grid gap-3 md:grid-cols-2">
          {editorialSceneIds.map(id => (
            <label key={id} className="grid gap-1 text-sm">
              {homeScenes.find(scene => scene.id === id)?.name} · ilk bazar məhsulu
              <select className="rounded-lg border p-2" value={config.heroSlideProductIds?.[id] ?? ''}
                onChange={event => {
                  const heroSlideProductIds = { ...config.heroSlideProductIds };
                  if (event.target.value) heroSlideProductIds[id] = event.target.value;
                  else delete heroSlideProductIds[id];
                  updateConfig({ heroSlideProductIds });
                }}>
                <option value="">İlk məhsulu avtomatik seç</option>
                {products.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}
              </select>
            </label>
          ))}
        </div>
        <div className="grid gap-3">
          {homeScenes.map((scene, index) => {
            const saved = config.heroSlides?.find(slide => slide.id === scene.id);
            const preview = getHomeScene(index, config, catalogRegions);
            return (
              <details key={scene.id} className="rounded-lg border border-ui-line p-3">
                <summary className="cursor-pointer text-sm font-semibold">{preview.name}</summary>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <label className="grid gap-1 text-sm">Naviqasiya adı
                    <input maxLength={60} className="rounded-lg border p-2" placeholder={scene.name}
                      value={saved?.label ?? ''} onChange={event => updateScene(scene.id, { label: event.target.value })} />
                  </label>
                  <label className="grid gap-1 text-sm">Məhsul kataloqunun bölgəsi
                    <select className="rounded-lg border p-2" value={saved?.regionId ?? ''}
                      onChange={event => updateScene(scene.id, { regionId: event.target.value })}>
                      <option value="">Səhnənin standart seçimi</option>
                      {catalogRegions.map(region => <option key={region.id} value={region.id}>{region.name}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm">Şəklin fokus nöqtəsi
                    <input maxLength={60} className="rounded-lg border p-2" placeholder={scene.position}
                      value={saved?.position ?? ''} onChange={event => updateScene(scene.id, { position: event.target.value })} />
                  </label>
                  <label className="grid gap-1 text-sm">Başlıq
                    <input maxLength={160} className="rounded-lg border p-2" placeholder={scene.title}
                      value={saved?.title ?? ''} onChange={event => updateScene(scene.id, { title: event.target.value })} />
                  </label>
                  <label className="grid gap-1 text-sm">Vurğulu mətn
                    <input maxLength={160} className="rounded-lg border p-2" placeholder={scene.accent}
                      value={saved?.accent ?? ''} onChange={event => updateScene(scene.id, { accent: event.target.value || undefined })} />
                  </label>
                  <label className="grid gap-1 text-sm">Qısa təsvir
                    <input maxLength={400} className="rounded-lg border p-2" placeholder={scene.text}
                      value={saved?.text ?? ''} onChange={event => updateScene(scene.id, { text: event.target.value })} />
                  </label>
                  <label className="grid gap-1 text-sm">Şəkil ünvanı
                    <input className="rounded-lg border p-2" placeholder={preview.image} value={saved?.image ?? ''}
                      onChange={event => updateScene(scene.id, { image: event.target.value })} />
                  </label>
                  <div className="min-w-0 md:col-span-2">
                    <YaylaqPhotoPicker value={preview.image} allowedCategories={['hero', 'basket', 'table']}
                      onSelect={photo => updateScene(scene.id, { image: photo.src, position: photo.position })} />
                  </div>
                  <label className="grid gap-1 text-sm">Düymə mətni
                    <input maxLength={60} className="rounded-lg border p-2" placeholder={scene.action}
                      value={saved?.ctaText ?? ''} onChange={event => updateScene(scene.id, { ctaText: event.target.value })} />
                  </label>
                  <label className="grid gap-1 text-sm">Düymə keçidi
                    <input maxLength={300} className="rounded-lg border p-2" placeholder={scene.href}
                      value={saved?.ctaLink ?? ''} onChange={event => updateScene(scene.id, { ctaLink: event.target.value })} />
                  </label>
                </div>
              </details>
            );
          })}
        </div>
      </fieldset>
      <fieldset id="product-region-catalog" className="grid gap-3 rounded-xl border border-ui-line p-4">
        <legend className="px-2 text-sm font-bold text-slate-800">Məhsul bölgələri</legend>
        <p className="text-sm text-slate-600">Məhsulun mənşə sahəsindəki rayon və kənd adları uyğun adlar əsasında kataloqda qruplaşdırılır.</p>
        <button type="button" className="w-fit rounded-lg bg-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-800"
          disabled={(config.productRegions?.length ?? 0) >= 40}
          onClick={() => updateRegion({ id: `region-${crypto.randomUUID()}`, name: 'Yeni bölgə', note: '', match: [] })}>
          Bölgə əlavə et
        </button>
        {catalogRegions.map(region => (
          <details key={region.id} className="rounded-lg border border-ui-line p-3">
            <summary className="cursor-pointer text-sm font-semibold">{region.name}</summary>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <label className="grid gap-1 text-sm">Bölgənin adı
                <input maxLength={100} className="rounded-lg border p-2" value={region.name}
                  onChange={event => updateRegion({ ...region, match: [...region.match], name: event.target.value })} />
              </label>
              <label className="grid gap-1 text-sm">Rayon və kənd adları
                <input defaultValue={region.match.join(', ')} className="rounded-lg border p-2" placeholder="Vergüllə ayırın"
                  onChange={event => {
                    const match = [...new Set(event.target.value.split(',').map(value => value.trim()).filter(Boolean))];
                    if (match.join(', ') !== region.match.join(', ')) updateRegion({ ...region, match });
                  }} />
              </label>
              <label className="grid gap-1 text-sm">Qısa qeyd
                <input maxLength={240} className="rounded-lg border p-2" value={region.note}
                  onChange={event => updateRegion({ ...region, match: [...region.match], note: event.target.value })} />
              </label>
              <label className="grid gap-1 text-sm">Şəkil ünvanı
                <input className="rounded-lg border p-2" value={region.image ?? ''}
                  onChange={event => updateRegion({ ...region, match: [...region.match], image: event.target.value })} />
              </label>
            </div>
          </details>
        ))}
      </fieldset>
      <fieldset className="grid gap-3 rounded-xl border border-ui-line p-4">
        <legend className="px-2 text-sm font-bold text-slate-800">Kənddən süfrənizə, süfrədən sovqata</legend>
        {([
          { id: 'morning', label: 'Səhər süfrəsi' },
          { id: 'gift', label: 'Kənd sovqatı' },
          { id: 'village', label: 'Yaylaq hekayəsi' },
        ] as const).map(({ id, label }) => (
          <details key={id} className="rounded-lg border border-ui-line p-3">
            <summary className="cursor-pointer text-sm font-semibold">{label}</summary>
            <div className="mt-3 grid gap-3">
              <label className="grid gap-1 text-sm">Başlıq
                <input maxLength={120} value={config.homeStoryCards?.[id]?.title ?? ''} className="rounded-lg border p-2"
                  onChange={event => updateStory(id, { title: event.target.value })} />
              </label>
              <label className="grid gap-1 text-sm">Təsvir
                <textarea maxLength={300} value={config.homeStoryCards?.[id]?.description ?? ''} className="rounded-lg border p-2"
                  onChange={event => updateStory(id, { description: event.target.value })} />
              </label>
              <label className="grid gap-1 text-sm">Şəkil ünvanı
                <input value={config.homeStoryCards?.[id]?.image ?? ''} className="rounded-lg border p-2"
                  onChange={event => updateStory(id, { image: event.target.value })} />
              </label>
            </div>
          </details>
        ))}
      </fieldset>
      <fieldset className="grid gap-3 rounded-xl border border-ui-line p-4">
        <legend className="px-2 text-sm font-bold text-slate-800">Bizi bir süfrə birləşdirir</legend>
        <label className="grid gap-1 text-sm">Hekayənin başlığı
          <input maxLength={120} className="rounded-xl border p-3" value={config.homeVillageTitle ?? ''}
            onChange={event => updateConfig({ homeVillageTitle: event.target.value })} />
        </label>
        <label className="grid gap-1 text-sm">Hekayənin mətni
          <textarea rows={3} maxLength={500} className="rounded-xl border p-3" value={config.homeVillageDescription ?? ''}
            onChange={event => updateConfig({ homeVillageDescription: event.target.value })} />
        </label>
        <label className="grid gap-1 text-sm">Hekayənin şəkli
          <input className="rounded-xl border p-3" placeholder="/images/… və ya https://…" value={config.homeVillageImageUrl ?? ''}
            onChange={event => updateConfig({ homeVillageImageUrl: event.target.value })} />
        </label>
      </fieldset>

    </div>
  );
}

function AdvancedSettings({
  config,
  updateConfig,
  toggleBoolean,
  addTimelineStep,
  updateTimelineStep,
  removeTimelineStep,
  addHarvestTime,
  updateHarvestTime,
  removeHarvestTime,
  addRegion,
  updateRegion,
  removeRegion,
  addTrustBadge,
  updateTrustBadge,
  removeTrustBadge,
}: HeroAdvancedSettingsProps) {
  return (
    <div className="p-6 space-y-8">
      {/* Toggles */}
      <div>
        <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
          <Settings className="w-4 h-4" />
          Aktivləşdirmələr
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {([
            { field: 'heroTableEnabled', label: 'Məhsul Cədvəli', desc: 'Ana səhifədə süfrə planlayıcısı' },
            { field: 'heroSliderEnabled', label: 'Mağaza seçimi', desc: 'Yaylaq bazarında seçilmiş məhsullara keçidi göstərir' },
            { field: 'heroTimelineEnabled', label: 'Vaxt Xətti', desc: 'Əlavə edilən yığım mərhələlərini göstərir' },
          ] as const).map((item) => (
            <div
              key={item.field}
              className="flex items-center justify-between p-4 bg-ui-tint rounded-ui-sm border border-ui-line"
            >
              <div>
                <p className="text-sm font-semibold text-slate-800">{item.label}</p>
                <p className="text-xs text-slate-500">{item.desc}</p>
              </div>
              <button
                onClick={() => toggleBoolean(item.field)}
                className={`p-2 rounded-lg transition-colors ${
                  (config[item.field] !== false) ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-200 text-slate-400'
                }`}
              >
                {(config[item.field] !== false) ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
              </button>
            </div>
          ))}
        </div>
      </div>

      <Link href="/admin/settings/home-layout" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-ui-line px-4 font-semibold text-emerald-800">Ana səhifənin düzülüş redaktoru ↗</Link>
      <fieldset className="grid gap-4 rounded-xl border border-ui-line p-4 sm:grid-cols-2">
        <legend className="px-2 text-sm font-bold text-slate-800">Yaylaq bazarı</legend>
        <label className="grid gap-2 text-sm font-semibold text-slate-700">
          Bölmənin başlığı
          <input className="rounded-xl border p-3" maxLength={90} placeholder="Yaylaq bazarı"
            value={config.heroMarketTitle ?? ''} onChange={event => updateConfig({ heroMarketTitle: event.target.value })} />
        </label>
        <label className="grid gap-2 text-sm font-semibold text-slate-700">
          Mağaza seçiminin başlığı
          <input className="rounded-xl border p-3" maxLength={90} placeholder="Yaylaq seçimi"
            value={config.heroSliderTitle ?? ''} onChange={event => updateConfig({ heroSliderTitle: event.target.value })} />
        </label>
        <label className="grid gap-2 text-sm font-semibold text-slate-700 sm:col-span-2">
          Bölmənin qısa təsviri
          <textarea className="rounded-xl border p-3" maxLength={200} rows={2}
            placeholder="Bölgəni seçin, süfrəniz üçün məhsulları kəşf edin."
            value={config.heroMarketDescription ?? ''} onChange={event => updateConfig({ heroMarketDescription: event.target.value })} />
        </label>
        <label className="grid max-w-48 gap-2 text-sm font-semibold text-slate-700">
          Mağaza seçimində məhsul sayı
          <input type="number" min={1} max={20} step={1} className="rounded-xl border p-3"
            value={config.heroSliderProductCount ?? 4}
            onChange={event => updateConfig({ heroSliderProductCount: event.target.value === '' ? 4 : event.target.valueAsNumber })} />
        </label>
      </fieldset>
      <div className="grid gap-3 rounded-xl border p-4 text-sm">
        <label><input type="checkbox" checked={config.heroPhotoStoriesEnabled !== false} onChange={event => updateConfig({ heroPhotoStoriesEnabled: event.target.checked })} /> Ana səhifədə süfrə və sovqat hekayələri</label>
        <label><input type="checkbox" checked={config.heroRegionCollectionEnabled !== false} onChange={event => updateConfig({ heroRegionCollectionEnabled: event.target.checked })} /> Ana səhifədə bölgə seçimi</label>
      </div>
      {/* Timeline Steps */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Vaxt Xətti Addımları
          </h3>
          <button
            onClick={addTimelineStep}
            className="flex items-center gap-1 px-3 py-1.5 bg-emerald-100 text-emerald-700 rounded-lg text-xs font-bold hover:bg-emerald-200 transition-colors"
          >
            <Plus className="w-3 h-3" />
            Əlavə et
          </button>
        </div>
        <div className="space-y-2">
          {config.heroTimelineSteps?.map((step, index) => (
            <div key={index} className="flex gap-2 items-start">
              <div className="flex-1 grid grid-cols-4 gap-2">
                <input
                  type="text"
                  value={step.time}
                  onChange={(e) => updateTimelineStep(index, { time: e.target.value })}
                  placeholder="05:30"
                  className="px-3 py-2 rounded-lg border border-ui-line text-xs"
                />
                <input
                  type="text"
                  value={step.label}
                  onChange={(e) => updateTimelineStep(index, { label: e.target.value })}
                  placeholder="Arı yuvası"
                  className="px-3 py-2 rounded-lg border border-ui-line text-xs"
                />
                <input
                  type="text"
                  value={step.icon}
                  onChange={(e) => updateTimelineStep(index, { icon: e.target.value })}
                  placeholder="🐝"
                  className="px-3 py-2 rounded-lg border border-ui-line text-xs"
                />
                <select
                  value={step.color}
                  onChange={(e) => updateTimelineStep(index, { color: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-ui-line text-xs"
                >
                  <option value="amber">Amber</option>
                  <option value="sky">Sky</option>
                  <option value="emerald">Emerald</option>
                  <option value="lime">Lime</option>
                  <option value="slate">Slate</option>
                </select>
              </div>
              <button
                onClick={() => removeTimelineStep(index)}
                className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Harvest Times */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Yığım Vaxtları
          </h3>
          <button
            onClick={addHarvestTime}
            className="flex items-center gap-1 px-3 py-1.5 bg-emerald-100 text-emerald-700 rounded-lg text-xs font-bold hover:bg-emerald-200 transition-colors"
          >
            <Plus className="w-3 h-3" />
            Əlavə et
          </button>
        </div>
        <div className="space-y-2">
          {config.heroHarvestTimes?.map((time: string, index: number) => (
            <div key={index} className="flex gap-2">
              <input
                type="text"
                value={time}
                onChange={(e) => updateHarvestTime(index, e.target.value)}
                placeholder="Sübh 05:30"
                className="flex-1 px-3 py-2 rounded-lg border border-ui-line text-xs"
              />
              <button
                onClick={() => removeHarvestTime(index)}
                className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Regions */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <MapPin className="w-4 h-4" />
            Bölgələr
          </h3>
          <button
            onClick={addRegion}
            className="flex items-center gap-1 px-3 py-1.5 bg-emerald-100 text-emerald-700 rounded-lg text-xs font-bold hover:bg-emerald-200 transition-colors"
          >
            <Plus className="w-3 h-3" />
            Əlavə et
          </button>
        </div>
        <div className="space-y-2">
          {config.heroRegions?.map((region: string, index: number) => (
            <div key={index} className="flex gap-2">
              <input
                type="text"
                value={region}
                onChange={(e) => updateRegion(index, e.target.value)}
                placeholder="Söyüdlü, Gədəbəy"
                className="flex-1 px-3 py-2 rounded-lg border border-ui-line text-xs"
              />
              <button
                onClick={() => removeRegion(index)}
                className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Trust Badges */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Award className="w-4 h-4" />
            Etibar Badge-ləri
          </h3>
          <button
            onClick={addTrustBadge}
            className="flex items-center gap-1 px-3 py-1.5 bg-emerald-100 text-emerald-700 rounded-lg text-xs font-bold hover:bg-emerald-200 transition-colors"
          >
            <Plus className="w-3 h-3" />
            Əlavə et
          </button>
        </div>
        <div className="space-y-2">
          {config.heroTrustBadges?.map((badge, index) => (
            <div key={index} className="flex gap-2 items-start">
              <div className="flex-1 grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={badge.icon}
                  onChange={(e) => updateTrustBadge(index, { icon: e.target.value })}
                  placeholder="🌿"
                  className="px-3 py-2 rounded-lg border border-ui-line text-xs"
                />
                <input
                  type="text"
                  value={badge.title}
                  onChange={(e) => updateTrustBadge(index, { title: e.target.value })}
                  placeholder="100% Organik"
                  className="px-3 py-2 rounded-lg border border-ui-line text-xs"
                />
                <input
                  type="text"
                  value={badge.description}
                  onChange={(e) => updateTrustBadge(index, { description: e.target.value })}
                  placeholder="Təbii kənd məhsulları"
                  className="px-3 py-2 rounded-lg border border-ui-line text-xs"
                />
              </div>
              <button
                onClick={() => removeTrustBadge(index)}
                className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
