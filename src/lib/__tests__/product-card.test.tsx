/** @jest-environment jsdom */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { RusticProductCard } from '@/components/ui/organisms/RusticProductCard';
import { showCartAddition } from '@/lib/commerce/cart-feedback';
import type { Product } from '@/types/products';

jest.mock('@/lib/commerce/cart-feedback', () => ({ showCartAddition: jest.fn() }));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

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
    expect(addToCart).toHaveBeenCalledWith('honey', 'large', 1, product);
    expect(showCartAddition).toHaveBeenCalledWith('Dağ balı', '500 q', 1, 1, true);
    expect(container.querySelector('button[aria-label="Səbətə əlavə olundu"]')).not.toBeNull();
    addToCart.mockReturnValueOnce(0);
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Səbətə əlavə olundu"]')?.click());
    expect(showCartAddition).toHaveBeenLastCalledWith('Dağ balı', '500 q', 0, 1, true);
    expect(container.querySelector('button[aria-label="Səbətə əlavə olundu"]')).toBeNull();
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

test('adds the displayed pack before the shared catalog has loaded it', () => {
  const { useApp } = jest.requireActual<typeof import('@/lib/store')>('@/lib/store');
  const previous = useApp.getState();
  try {
    useApp.setState({ products: [], cart: [] });
    expect(useApp.getState().addToCart(product.id, 'large', 2, product)).toBe(2);
    expect(useApp.getState().cart).toEqual([{ productId: product.id, variantId: 'large', qty: 2 }]);
    expect(useApp.getState().products[0]?.id).toBe(product.id);

    useApp.setState({ products: [{ ...product, archived: true }] });
    expect(useApp.getState().addToCart(product.id, 'large', 1, product)).toBe(0);
    expect(useApp.getState().cart[0]?.qty).toBe(2);
  } finally {
    useApp.setState(previous, true);
  }
});

test('catalog synchronization retains unchanged references and accepts changed variant stock', () => {
  const { useApp } = jest.requireActual<typeof import('@/lib/store')>('@/lib/store');
  const previous = useApp.getState();
  try {
    const other = { ...product, id: 'other' };
    useApp.getState().setProducts([product, other]);
    const initial = useApp.getState().products;
    useApp.getState().upsertProducts([{ ...product, variants: product.variants.map(variant => ({ ...variant })) }]);
    expect(useApp.getState().products).toBe(initial);

    const updated = { ...product, variants: product.variants.map(variant =>
      variant.id === 'large' ? { ...variant, stock: 2 } : variant,
    ) };
    useApp.getState().upsertProducts([updated]);
    const next = useApp.getState().products;
    expect(next[0].variants[1].stock).toBe(2);
    expect(next[1]).toBe(initial[1]);

    useApp.getState().setProducts([other]);
    useApp.getState().upsertProducts([product]);
    expect(useApp.getState().products.map(item => item.id)).toEqual(['other', product.id]);
  } finally {
    useApp.setState(previous, true);
  }
});
