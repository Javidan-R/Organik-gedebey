'use client';

import { useId, useMemo, type ElementType, type ReactNode } from 'react';
import { CheckCircle2, ChevronRight, CircleAlert, Search, Save, RotateCcw, RefreshCw, X } from 'lucide-react';

type Section = { id: string; label: string; icon: ElementType };

const groups = [
  { name: 'Mağaza', ids: ['general', 'store-finance', 'content-management', 'navigation-menu'] },
  { name: 'Vitrin və satış', ids: ['storefront-display', 'storefront-features', 'premium-ui', 'testimonials-faq', 'seo-analytics'] },
  { name: 'İdarəetmə', ids: ['system-advanced', 'user-preferences', 'security-data'] },
] as const;

const sectionKeywords: Record<string, string> = {
  general: 'mağaza adı əlaqə telefon email profil logo loqo',
  'store-finance': 'valyuta vergi ə dv qiymət çatdırılma kampaniya iş saatı',
  'content-management': 'mətn hero banner ana səhifə şəkil',
  'navigation-menu': 'menyu keçid mobil alt naviqasiya',
  'storefront-display': 'məhsul kart kataloq sütun çeşidləmə',
  'storefront-features': 'stok səbət bildiriş ödəniş sosial',
  'premium-ui': 'dizayn rəng palitra şrift font animasiya boşluq',
  'testimonials-faq': 'rəy sual cavab',
  'seo-analytics': 'axtarış reklam google metadata',
  'system-advanced': 'texniki baxış sistem kod elan',
  'user-preferences': 'admin tema yan menyu tünd',
  'security-data': 'hesab giriş şifrə təhlükəsizlik',
};

export function normalizeSettingsSearch(value: string) {
  return value.toLocaleLowerCase('az').normalize('NFD').replace(/\p{M}/gu, '').replace(/ə/g, 'e').replace(/ı/g, 'i').trim();
}

export function SettingsNavigator({ sections, active, search, onSearch, onSelect }: {
  sections: readonly Section[];
  active: string;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (id: string) => void;
}) {
  const inputId = useId();
  const query = normalizeSettingsSearch(search);
  const lists = useMemo(() => groups.map(group => ({
    ...group,
    sections: group.ids.flatMap(id => sections.filter(section => section.id === id))
      .filter(section => !query || query.split(/\s+/).every(word => normalizeSettingsSearch(`${section.label} ${section.id} ${sectionKeywords[section.id] ?? ""}`).includes(word))),
  })), [query, sections]);
  const count = lists.reduce((sum, group) => sum + group.sections.length, 0);

  return (
    <nav className="settings-navigator" aria-label="Ayar bölmələri" data-searching={Boolean(query)}>
      <div className="settings-search">
        <label htmlFor={inputId} className="sr-only">Ayar bölməsi axtar</label>
        <Search size={17} aria-hidden="true" />
        <input id={inputId} type="search" value={search} placeholder="Ayar axtar…" onChange={event => onSearch(event.target.value)} />
        {search && <button type="button" aria-label="Axtarışı təmizlə" onClick={() => onSearch('')}><X size={16} /></button>}
      </div>
      <label className="settings-mobile-select">
        <span>Ayar bölməsi</span>
        <select aria-label="Ayar bölməsi seçin" value={active} onChange={event => onSelect(event.target.value)}>
          {groups.map(group => <optgroup key={group.name} label={group.name}>
            {group.ids.flatMap(id => sections.filter(section => section.id === id)).map(section => <option key={section.id} value={section.id}>{section.label}</option>)}
          </optgroup>)}
        </select>
      </label>
      <div className="settings-section-list">
        {lists.map(group => group.sections.length > 0 && (
          <section key={group.name}>
            <h3>{group.name}</h3>
            {group.sections.map(({ id, label, icon: Icon }) => (
              <button type="button" key={id} aria-current={id === active ? 'page' : undefined} onClick={() => onSelect(id)}>
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
                {id === active && <ChevronRight size={16} aria-hidden="true" />}
              </button>
            ))}
          </section>
        ))}
        {!count && <p role="status" className="settings-empty-search">Uyğun bölmə tapılmadı.</p>}
      </div>
    </nav>
  );
}

export function SettingsActionBar({ changes, issues, pending, savedAt, disabled, ready, failed, onDiscard, onReview }: {
  changes: number;
  issues: number;
  pending: boolean;
  savedAt: string | null;
  disabled: boolean;
  ready: boolean;
  failed: boolean;
  onDiscard: () => void;
  onReview: () => void;
}) {
  const Icon = pending || !ready && !failed ? RefreshCw : failed || issues ? CircleAlert : changes ? Save : CheckCircle2;
  return (
    <div className="settings-action-bar" data-dirty={changes > 0}>
      <div className="settings-action-status" role="status" aria-live="polite">
        <Icon size={19} className={pending ? 'motion-safe:animate-spin' : undefined} aria-hidden="true" />
        <div>
          <strong>{pending ? 'Saxlanılır…' : failed ? 'Ayarlar yüklənmədi' : !ready ? 'Ayarlar yüklənir…' : issues ? `${issues} sahə yoxlanmalıdır` : changes ? `${changes} gözləyən dəyişiklik` : 'Dəyişiklik yoxdur'}</strong>
          {savedAt && !changes && <small>Son saxlanma {savedAt}</small>}
        </div>
      </div>
      <div className="settings-action-buttons">
        {changes > 0 && <button type="button" className="settings-subtle-button" onClick={onDiscard} disabled={pending}><RotateCcw size={16} aria-hidden="true" /> Geri al</button>}
        <button type="button" className="settings-primary-button" onClick={onReview} disabled={disabled}>
          <Save size={17} aria-hidden="true" /> Saxla
        </button>
      </div>
    </div>
  );
}

export function SettingsWorkspaceHeader({ title, color, maintenance, ready, children }: {
  title?: string;
  color?: string;
  maintenance: boolean;
  ready: boolean;
  children: ReactNode;
}) {
  return (
    <header className="settings-workspace-header">
      <div className="settings-workspace-brand">
        <span className="settings-brand-mark" style={{ backgroundColor: /^#[a-f\d]{6}$/i.test(color || '') ? color : undefined }}>Y</span>
        <div>
          <h1>Ayarlar mərkəzi</h1>
          <div className="settings-brand-meta">
            <span>{title || 'Yaylaq'}</span>
            <span className="settings-store-state" data-maintenance={maintenance}><i aria-hidden="true" />{!ready ? 'Vəziyyət yoxlanılır' : maintenance ? 'Texniki baxış' : 'Mağaza açıqdır'}</span>
          </div>
        </div>
      </div>
      <div className="settings-header-actions">{children}</div>
    </header>
  );
}
