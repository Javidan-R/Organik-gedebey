'use client';

import { useEffect, useRef } from 'react';
import { ArrowRight, Check, Eye, Globe, Palette, ShieldCheck, X } from 'lucide-react';
import './settings-premium.css';

type Settings = object;
export function settingChanges(baseline: Settings, draft: Settings) {
  const before = baseline as Record<string, unknown>;
  const after = draft as Record<string, unknown>;
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map(key => ({ key, before: before[key], after: after[key] }));
}
const LABELS: Record<string, string> = { siteTitle: 'Mağaza adı', siteDescription: 'Mağaza təsviri', contactEmail: 'Əlaqə emaili', contactPhone: 'Əlaqə telefonu', currency: 'Valyuta', primaryColor: 'Əsas rəng', secondaryColor: 'İkinci rəng', locale: 'Dil və format', heroTitle: 'Ana səhifə başlığı', heroSubtitle: 'Ana səhifə alt başlığı', logoUrl: 'Loqo', shippingFee: 'Çatdırılma haqqı', deliveryPolicy: 'Çatdırılma və kampaniya', working_hours: 'Mağazadan təhvil saatları', vatRate: 'ƏDV', theme: 'Panel mövzusu', sidebarOpen: 'Yan menyu', notifications: 'Bildirişlər' };
function valueText(value: unknown, key: string): string {
  if (/password|secret|token|api.?key/i.test(key)) return 'Gizli dəyər';
  if (value === undefined || value === null || value === '') return 'Təyin edilməyib';
  if (typeof value === 'boolean') return value ? 'Aktiv' : 'Deaktiv';
  if (Array.isArray(value)) return `${value.length} element`;
  if (typeof value === 'object') return 'Daxili seçimlər yenilənib';
  return String(value).slice(0, 120);
}
export function SettingsReview({ baseline, draft, baselineUI, draftUI, onClose, onSave, pending, error }: { baseline: Settings; draft: Settings; baselineUI: Settings; draftUI: Settings; onClose: () => void; onSave: () => Promise<void>; pending: boolean; error: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const storeChanges = settingChanges(baseline, draft);
  const uiChanges = settingChanges(baselineUI, draftUI);
  useEffect(() => { const node = dialog.current; node?.showModal(); const previous = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { node?.close(); document.body.style.overflow = previous; }; }, []);
  return <dialog ref={dialog} className="settings-review-dialog" aria-labelledby="settings-review-title" onCancel={event => { event.preventDefault(); if (!pending) onClose(); }} onClick={event => { if (event.target === event.currentTarget && !pending) onClose(); }}>
    <div className="settings-review-content"><header><span className="settings-review-icon"><Eye size={22}/></span><div><span className="settings-kicker">YADDA SAXLAMADAN ƏVVƏL</span><h2 id="settings-review-title">Dəyişikliklərə nəzər salın</h2></div><button disabled={pending} onClick={onClose} aria-label="Nəzərdən keçirməni bağla"><X size={20}/></button></header>
      <p className="settings-review-description">{storeChanges.length + uiChanges.length} ayar dəyişib. Mağaza seçimləri serverdə, admin görünüşü bu cihazda saxlanılır.</p>
      {error && <p role="alert" className="settings-review-error">{error}</p>}
      <div className="settings-review-list">{[{ title: 'Mağaza seçimləri', changes: storeChanges }, { title: 'Bu cihazdakı admin görünüşü', changes: uiChanges }].map(group => group.changes.length ? <section key={group.title}><h3>{group.title}</h3>{group.changes.map(change => <div key={change.key} className="settings-change-row"><strong>{LABELS[change.key] || change.key.replace(/([a-z])([A-Z])/g, '$1 $2')}</strong><div><span>{valueText(change.before, change.key)}</span><ArrowRight size={14}/><b>{valueText(change.after, change.key)}</b></div></div>)}</section> : null)}{!storeChanges.length && !uiChanges.length && <p className="settings-review-description">Saxlanılacaq dəyişiklik yoxdur.</p>}</div>
      <footer><button className="settings-review-back" disabled={pending} onClick={onClose}>Redaktəyə qayıt</button><button className="settings-review-save" disabled={pending || (!storeChanges.length && !uiChanges.length)} onClick={() => void onSave()}><Check size={17}/>{pending ? 'Saxlanılır…' : 'Təsdiqlə və yadda saxla'}</button></footer>
    </div>
  </dialog>;
}

export function SettingsQuickAccess({ title, color, onSelect }: { title?: string; color?: string; onSelect: (tab: string) => void }) {
  return <div className="settings-quick-access"><div className="settings-store-preview"><span style={{ backgroundColor: /^#[a-fA-F0-9]{3,8}$/.test(color || '') ? color : '#426b43' }}><Globe size={21}/></span><div><small>MAĞAZA PROFİLİ</small><strong>{title || 'Yaylaq mağazası'}</strong></div><i>Canlı ayarlar</i></div><button onClick={() => onSelect('store-finance')}><Globe size={20}/><span>Mağaza və maliyyə<small>Valyuta və çatdırılma seçimləri</small></span><ArrowRight size={16}/></button><button onClick={() => onSelect('premium-ui')}><Palette size={20}/><span>Görünüş studiyası<small>Rənglər və interfeys detalları</small></span><ArrowRight size={16}/></button><button onClick={() => onSelect('security-data')}><ShieldCheck size={20}/><span>Giriş və təhlükəsizlik<small>Şəxsi admin şifrəniz</small></span><ArrowRight size={16}/></button></div>;
}

export function SettingsReadiness({ changes, editable, issues }: { changes: number; editable: boolean; issues: { field: string; message: string }[] }) {
  return <section className="settings-readiness" aria-label="Ayarların vəziyyəti"><div><ShieldCheck size={20}/><span><small>MAĞAZA SƏLAHİYYƏTİ</small><strong>{editable ? 'Redaktə açıqdır' : 'Yalnız baxış'}</strong></span></div><div><Palette size={20}/><span><small>GÖZLƏYƏN DƏYİŞİKLİK</small><strong>{changes ? `${changes} ayar` : 'Dəyişiklik yoxdur'}</strong></span></div><div><Check size={20}/><span><small>YOXLAMA</small><strong>{issues.length ? `${issues.length} məsələni düzəldin` : 'Sahələr uyğundur'}</strong></span></div>{issues.length > 0 && <details><summary>Saxlamadan əvvəl yoxlayın</summary><ul>{issues.map((issue, index) => <li key={`${issue.field}-${index}`}><b>{LABELS[issue.field] || issue.field}:</b> {issue.message}</li>)}</ul></details>}</section>;
}
