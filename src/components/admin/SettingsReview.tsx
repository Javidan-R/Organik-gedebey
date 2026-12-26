'use client';

import { useEffect, useId, useRef } from 'react';
import { ArrowRight, Check, Eye, Palette, ShieldCheck, CircleAlert, X } from 'lucide-react';
import { settingChanges, storefrontSettingChanges } from '@/lib/settings/draft';
import './settings-premium.css';

type Settings = object;
type ValidationIssue = { field: string; message: string };

const labels: Record<string, string> = {
  siteTitle: 'Mağaza adı', siteDescription: 'Mağaza təsviri', contactEmail: 'Əlaqə emaili',
  contactPhone: 'Əlaqə telefonu', currency: 'Valyuta', primaryColor: 'Əsas rəng', secondaryColor: 'İkinci rəng',
  locale: 'Dil və format', heroTitle: 'Ana səhifə başlığı', heroSubtitle: 'Ana səhifə alt başlığı',
  logoUrl: 'Loqo', shippingFee: 'Çatdırılma haqqı', deliveryPolicy: 'Çatdırılma qaydası', introOffer: 'İlk sifariş kampaniyası',
  working_hours: 'Mağazadan təhvil saatları', businessHours: 'İş saatları', vatRate: 'ƏDV', theme: 'Panel mövzusu',
  sidebarOpen: 'Yan menyu', notifications: 'Bildirişlər', homeSectionLayout: 'Ana səhifə düzülüşü',
  heroSlides: 'Hero slaydları', minimumOrderAmount: 'Minimum sifariş', freeShippingThreshold: 'Pulsuz çatdırılma həddi',
  productCardConfig: 'Məhsul kartları', fontSizeScale: 'Şrift ölçüsü', radiusSize: 'Künc radiusu',
};

function labelFor(key: string) {
  return labels[key] || key.replace(/([a-z])([A-Z])/g, '$1 $2');
}

const sensitive = /password|secret|token|api.?key|authorization/i;

function valueText(value: unknown, key: string): string {
  if (sensitive.test(key)) return 'Gizli dəyər';
  if (value === undefined || value === null || value === '') return 'Standart / təyin edilməyib';
  if (typeof value === 'boolean') return value ? 'Aktiv' : 'Deaktiv';
  if (Array.isArray(value)) return `${value.length} element`;
  if (typeof value === 'object') return 'Daxili seçimlər';
  return String(value).slice(0, 180);
}

function detailText(value: unknown) {
  return JSON.stringify(value, (key, item) => sensitive.test(key) ? '[Gizli]' : item, 2) ?? 'Təyin edilməyib';
}

function ChangeRow({ change }: { change: ReturnType<typeof settingChanges>[number] }) {
  const structured = !sensitive.test(change.key) && (typeof change.before === 'object' && change.before !== null || typeof change.after === 'object' && change.after !== null);
  return (
    <article className="settings-change-row">
      <h4>{labelFor(change.key)}</h4>
      <div className="settings-change-values">
        <div><small>Əvvəl</small><span>{valueText(change.before, change.key)}</span></div>
        <ArrowRight size={16} aria-hidden="true" />
        <div><small>Sonra</small><strong>{valueText(change.after, change.key)}</strong></div>
      </div>
      {structured && <details className="settings-change-details">
        <summary>Ətraflı müqayisə</summary>
        <div><pre>{detailText(change.before)}</pre><pre>{detailText(change.after)}</pre></div>
      </details>}
    </article>
  );
}

export function SettingsReview({ baseline, draft, baselineUI, draftUI, onClose, onSave, pending, error, issues = [] }: {
  baseline: Settings; draft: Settings; baselineUI: Settings; draftUI: Settings;
  onClose: () => void; onSave: () => Promise<void>; pending: boolean; error: string; issues?: ValidationIssue[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const storeChanges = storefrontSettingChanges(baseline, draft);
  const uiChanges = settingChanges(baselineUI, draftUI);
  const count = storeChanges.length + uiChanges.length;
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      if (element?.open) element.close();
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    <dialog ref={dialog} className="settings-review-dialog" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); if (!pending) onClose(); }}
      onClick={event => { if (event.target === event.currentTarget && !pending) onClose(); }}>
      <div className="settings-review-content">
        <header>
          <span className="settings-review-icon"><Eye size={22} aria-hidden="true" /></span>
          <div><h2 id={titleId}>Dəyişikliklərə nəzər salın</h2><p>{count} ayar nəzərdən keçirilir</p></div>
          <button type="button" disabled={pending} onClick={onClose} aria-label="Bağla"><X size={20} /></button>
        </header>
        <div className="settings-review-list">
          {error && <p role="alert" className="settings-review-error">{error}</p>}
          {issues.length > 0 && <div className="settings-review-error" role="alert">
            <strong>Saxlamadan əvvəl yoxlayın</strong>
            <ul>{issues.map((issue, index) => <li key={`${issue.field}-${index}`}>{labelFor(issue.field)} · {issue.message}</li>)}</ul>
          </div>}
          {[{ title: 'Mağaza seçimləri', changes: storeChanges }, { title: 'Admin görünüşü', changes: uiChanges }].map(group => group.changes.length > 0 && (
            <section key={group.title}><h3>{group.title} · {group.changes.length}</h3>
              {group.changes.map(change => <ChangeRow key={change.key} change={change} />)}
            </section>
          ))}
        </div>
        <footer>
          <button type="button" className="settings-subtle-button" disabled={pending} onClick={onClose}>Redaktəyə qayıt</button>
          <button type="button" className="settings-primary-button" disabled={pending || !count || issues.length > 0} onClick={() => void onSave()}>
            <Check size={17} aria-hidden="true" />{pending ? 'Saxlanılır…' : 'Təsdiqlə və saxla'}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

export function SettingsReadiness({ changes, editable, issues }: { changes: number; editable: boolean; issues: ValidationIssue[] }) {
  return (
    <section className="settings-readiness" aria-label="Ayarların vəziyyəti">
      <div><ShieldCheck size={19} aria-hidden="true" /><span><small>Səlahiyyət</small><strong>{editable ? 'Redaktə açıqdır' : 'Yalnız baxış'}</strong></span></div>
      <div><Palette size={19} aria-hidden="true" /><span><small>Dəyişikliklər</small><strong>{changes ? `${changes} gözləyir` : 'Dəyişiklik yoxdur'}</strong></span></div>
      <div data-invalid={issues.length > 0}>{issues.length ? <CircleAlert size={19} aria-hidden="true" /> : <Check size={19} aria-hidden="true" />}
        <span><small>Validasiya</small><strong>{issues.length ? `${issues.length} sahəni yoxlayın` : 'Sahələr uyğundur'}</strong></span>
      </div>
      {issues.length > 0 && <details open><summary>Saxlamadan əvvəl düzəldilməli sahələr</summary>
        <ul>{issues.map((issue, index) => <li key={`${issue.field}-${index}`}><strong>{labelFor(issue.field)}</strong> · {issue.message}</li>)}</ul>
      </details>}
    </section>
  );
}
