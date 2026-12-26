/** @jest-environment jsdom */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Settings, Palette, Shield } from 'lucide-react';
import { SettingsNavigator, normalizeSettingsSearch, SettingsActionBar } from '@/components/admin/SettingsWorkspace';
import { SettingsReview } from '@/components/admin/SettingsReview';

test('Azerbaijani search folding matches keyboard transliteration', () => {
  expect(normalizeSettingsSearch('ŞRİFT Ölçüsü')).toBe('srift olcusu');
  expect(normalizeSettingsSearch('RƏNG')).toBe('reng');
});

test('settings navigation searches by the actual feature and save actions remain guarded', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const globals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = globals.IS_REACT_ACT_ENVIRONMENT;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  const onSelect = jest.fn();
  const onReview = jest.fn();
  try {
    await act(async () => root.render(<>
      <SettingsNavigator sections={[{ id: 'general', label: 'Ümumi', icon: Settings }, { id: 'premium-ui', label: 'Premium UI', icon: Palette }, { id: 'security-data', label: 'Təhlükəsizlik', icon: Shield }]} active="general" search="rəng" onSearch={() => {}} onSelect={onSelect} />
      <SettingsActionBar changes={1} issues={0} pending={false} savedAt={null} disabled={false} ready failed={false} onDiscard={() => {}} onReview={onReview} />
    </>));
    const matches = host.querySelectorAll<HTMLButtonElement>('.settings-section-list button');
    expect(matches).toHaveLength(1);
    expect(matches[0].textContent).toContain('Premium UI');
    await act(async () => matches[0].click());
    expect(onSelect).toHaveBeenCalledWith('premium-ui');
    await act(async () => host.querySelector<HTMLButtonElement>('.settings-primary-button')?.click());
    expect(onReview).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    globals.IS_REACT_ACT_ENVIRONMENT = previous;
  }
});

test('a review dialog blocks invalid settings and exposes nested comparisons', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const globals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = globals.IS_REACT_ACT_ENVIRONMENT;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  const show = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  const close = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  const save = jest.fn(async () => {});
  try {
    await act(async () => root.render(<SettingsReview baseline={{ businessHours: { open: '09:00', close: '18:00' } }} draft={{ businessHours: { open: '20:00', close: '18:00' } }} baselineUI={{}} draftUI={{}} onClose={() => {}} onSave={save} pending={false} error="" issues={[{ field: 'businessHours', message: 'Saatlar düzgün deyil' }]} />));
    expect(host.querySelector('dialog')?.open).toBe(true);
    expect(host.querySelector('.settings-change-details pre')?.textContent).toContain('09:00');
    expect(host.querySelector<HTMLButtonElement>('.settings-primary-button')?.disabled).toBe(true);
    expect(save).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    if (show) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', show); else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    if (close) Object.defineProperty(HTMLDialogElement.prototype, 'close', close); else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
    globals.IS_REACT_ACT_ENVIRONMENT = previous;
  }
});
