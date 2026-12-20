/** @jest-environment jsdom */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { RusticProductCard } from '@/components/ui/organisms/RusticProductCard';
import type { Product } from '@/types/products';

jest.mock('@/lib/store', () => ({
  useApp: (select: (state: { storefrontConfig: object }) => unknown) => select({ storefrontConfig: {} }),
}));

const createdAt = '2026-12-01T00:00:00.000Z';
const product: Product = {
  id: 'honey', slug: 'dag-bali', name: 'Dağ balı', description: '', categoryId: 'honey',
  basePrice: 8, stock: 14, quantityStep: 1, tags: [], soldCount: 0,
  archived: false, isOrganic: false, isFeatured: false, isNewArrival: false, isSeasonal: false, createdAt,
  images: [{ url: '/first.jpg' }, { url: '/first.jpg' }, { url: '/second.jpg' }],
  variants: [
    { id: 'small', name: '250 q', price: 8, stock: 7, grade: 'A', batchDate: createdAt, createdAt },
    { id: 'large', name: '500 q', price: 15, stock: 7, grade: 'A', batchDate: createdAt, createdAt },
  ],
};

test('restored card opens and adds the selected pack', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const globals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previousActEnvironment = globals.IS_REACT_ACT_ENVIRONMENT;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  const addToCart = jest.fn(() => 1);
  const dialogPrototype = HTMLDialogElement.prototype;
  const showModal = Object.getOwnPropertyDescriptor(dialogPrototype, 'showModal');
  const close = Object.getOwnPropertyDescriptor(dialogPrototype, 'close');
  Object.defineProperties(dialogPrototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });

  try {
    await act(async () => root.render(<RusticProductCard product={product} addToCart={addToCart} />));
    expect(container.querySelector('img')?.getAttribute('srcset')).toContain('first.jpg');

    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label^="500 q"]')?.click();
    });
    expect(container.querySelector('a[href^="/products/dag-bali"]')?.getAttribute('href')).toBe('/products/dag-bali?variant=large');

    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')?.click());
    expect(container.querySelector('dialog[open]')).not.toBeNull();
    await act(async () => container.querySelector<HTMLButtonElement>('dialog button[aria-label="Bağla"]')?.click());
    expect(container.querySelector('dialog')).toBeNull();

    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Səbətə əlavə et"]')?.click());
    expect(addToCart).toHaveBeenCalledWith('honey', 'large', 1);
    expect(container.querySelector('button[aria-label="Səbətə əlavə olundu"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    globals.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
    container.remove();
    if (showModal) Object.defineProperty(dialogPrototype, 'showModal', showModal);
    else Reflect.deleteProperty(dialogPrototype, 'showModal');
    if (close) Object.defineProperty(dialogPrototype, 'close', close);
    else Reflect.deleteProperty(dialogPrototype, 'close');
  }
});
