/** @jest-environment jsdom */
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HomeLayoutSettings } from '@/app/admin/settings/hero/HomeLayoutSettings';
import { resolveHomeSections, type HomeSectionPlacement } from '@/lib/storefront/home-layout';

test('editor moves, configures, hides, and restores sections within its draft', async () => {
  const rootNode = document.createElement('div');
  document.body.append(rootNode);
  const root = createRoot(rootNode);
  const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  let current = resolveHomeSections(undefined);
  function Harness() {
    const [rows, setRows] = useState<HomeSectionPlacement[]>(current);
    return <HomeLayoutSettings value={rows} onChange={next => { current = next; setRows(next); }} settings={{}} onEnableFeature={() => {}}/>;
  }
  try {
    act(() => root.render(<Harness/>));
    const click = (selector: string) => act(() => rootNode.querySelector<HTMLButtonElement>(selector)!.click());
    click('[aria-label="Vitrin və Yaylaq bazarı · aşağı"]');
    expect(current[1].id).toBe('hero');
    click('[aria-label="Geri al"]');
    expect(current[0].id).toBe('hero');
    click('[aria-controls="layout-config-catalog"]');
    const select = rootNode.querySelector<HTMLSelectElement>('#layout-config-catalog select')!;
    act(() => { select.value = 'wide'; select.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(current.find(row => row.id === 'catalog')?.width).toBe('wide');
    click('[aria-label="Məhsul seçimləri · gizlət"]');
    expect(current.find(row => row.id === 'catalog')?.visible).toBe(false);
    expect(rootNode.querySelector('.layout-preview-screen')?.textContent).not.toContain('Məhsul seçimləri');
    click('[aria-label="Geri al"]');
    expect(current.find(row => row.id === 'catalog')?.visible).toBe(true);
  } finally { act(() => root.unmount()); rootNode.remove(); environment.IS_REACT_ACT_ENVIRONMENT = false; }
});
