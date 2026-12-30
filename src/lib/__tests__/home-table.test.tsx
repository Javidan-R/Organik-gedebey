/** @jest-environment jsdom */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomeTablePlanner } from '@/components/ui/organisms/HomeMarketing';
import { requestJson } from '@/lib/api/client';
import { useBasketStore } from '@/stores/basketStore';
import type { Product } from '@/types/products';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

jest.mock('@/hooks/useBasketTemplates', () => ({
  useBasketTemplates: () => ({
    data: [{
      id: 'table', name: 'Yeni il süfrəsi',
      config: { placement: 'home-table', occasion: 'breakfast', products: [
        { productId: 'milk', productVariantId: 'milk-variant', quantity: '2' },
        { productId: 'honey', productVariantId: 'honey-variant', quantity: '1' },
      ] },
    }],
    isPending: false, isError: false, refetch: jest.fn(),
  }),
}));
jest.mock('@/lib/api/client', () => ({ requestJson: jest.fn() }));
jest.mock('@/components/StorefrontImage', () => ({
  __esModule: true,
  default: () => null,
}));

function product(id: string, name: string, price: number): Product {
  return { id, name, price, variants: [{ id: id + '-variant', name: 'Standart', price, stock: 10, isDefault: true }], images: [] } as unknown as Product;
}

test('configured table loads products beyond the home preview and updates the set total', async () => {
  const milk = product('milk', 'İnək südü', 2.5);
  const honey = product('honey', 'Dağ balı', 10);
  jest.mocked(requestJson).mockResolvedValue({ products: [honey] });
  const container = document.createElement('div');
  const root = createRoot(container);
  const query = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  useBasketStore.getState().clearAll();
  try {
    act(() => root.render(<QueryClientProvider client={query}><HomeTablePlanner products={[milk]} /></QueryClientProvider>));
    for (let attempt = 0; attempt < 10 && container.querySelectorAll('label[data-selected]').length < 2; attempt++) {
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    }
    expect(requestJson).toHaveBeenCalledWith(expect.stringContaining('ids=honey'), expect.objectContaining({ signal: expect.anything() }));
    expect(container.querySelectorAll('label[data-selected]')).toHaveLength(2);
    expect(container.querySelector('strong[aria-live="polite"]')?.textContent).toContain('15.00');
    const milkCheckbox = container.querySelector<HTMLInputElement>('input[aria-label^="İnək südü"]')!;
    act(() => milkCheckbox.click());
    expect(container.querySelector('strong[aria-live="polite"]')?.textContent).toContain('10.00');
    act(() => [...container.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Süfrəni səbətə əlavə et'))!.click());
    const entry = useBasketStore.getState().items[0];
    expect(entry.price).toBe(10);
    expect(entry.customConfig?.products).toEqual([{ productId: 'honey', variantId: 'honey-variant', quantity: 1 }]);
    const increase = container.querySelector<HTMLButtonElement>('button[aria-label="Dəst sayını artır"]')!;
    act(() => increase.click());
    expect(container.querySelector('strong[aria-live="polite"]')?.textContent).toContain('20.00');
    act(() => [...container.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Süfrəni səbətə əlavə et'))!.click());
    expect(useBasketStore.getState().items[0].quantity).toBe(3);
    expect(container.textContent).toContain('Daha 7 dəst əlavə edə bilərsiniz');

  } finally {
    act(() => root.unmount());
    query.clear();
    useBasketStore.getState().clearAll();
    environment.IS_REACT_ACT_ENVIRONMENT = false;
  }
});
