/** @jest-environment jsdom */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { CatalogQuickChoices } from '@/components/ui/molecules/CatalogQuickChoices';
import { catalogFiltersFromUrl } from '@/lib/commerce/catalog-filters';

test('budget selection preserves the current region-independent search and selects available products', () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const state = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = state.IS_REACT_ACT_ENVIRONMENT;
  state.IS_REACT_ACT_ENVIRONMENT = true;
  const filters = catalogFiltersFromUrl(new URLSearchParams('q=pendir&cat=dairy&min=25'));
  const onChange = jest.fn();

  try {
    act(() => root.render(<CatalogQuickChoices filters={filters} onChange={onChange} />));
    const budget = container.querySelector<HTMLButtonElement>('button')!;
    act(() => budget.click());
    expect(onChange).toHaveBeenCalledWith({ ...filters, minPrice: '', maxPrice: '20', stockFilter: 'in_stock' });
    act(() => root.render(<CatalogQuickChoices filters={onChange.mock.calls[0][0]} onChange={onChange} />));
    expect(budget.getAttribute('aria-pressed')).toBe('true');
    act(() => budget.click());
    expect(onChange.mock.calls[1][0]).toMatchObject({ maxPrice: '', searchTerm: 'pendir', categoryId: 'dairy' });
  } finally {
    act(() => root.unmount());
    state.IS_REACT_ACT_ENVIRONMENT = previous;
  }
});
