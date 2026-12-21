import { selectBasketIdeas } from '@/lib/commerce/basket-ideas';
import type { Basket } from '@/types/basket';

const basket = {
  id: 'one', slug: 'kend-sovqati', name: 'Kənd sovqatı',
  media: [
    { type: 'video', url: '/video.mp4', displayOrder: 0 },
    { type: 'image', url: '/basket-real.webp', displayOrder: 1 },
  ],
  variants: [
    { id: 'econom', variant: 'econom', stock: 0, price: '15' },
    { id: 'standard', variant: 'standard', stock: 3, price: '30' },
    { id: 'premium', variant: 'premium', stock: 2, price: '45' },
  ],
  products: [
    { basketVariantId: null, productName: 'Kənd yumurtası' },
    { basketVariantId: 'standard', productName: 'Kənd pendiri' },
    { basketVariantId: 'premium', productName: 'Dağ balı' },
  ],
} as Basket;

test('takes the real photo, stock offer and matching variant composition', () => {
  expect(selectBasketIdeas([basket])).toMatchObject([{
    id: 'one',
    title: 'Kənd sovqatı',
    image: '/basket-real.webp',
    alt: 'Kənd sovqatı',
    contents: ['Kənd yumurtası', 'Kənd pendiri'],
    price: 30,
    href: '/baskets/kend-sovqati?variant=standard',
  }]);
});

test('omits archived, unavailable and private custom baskets', () => {
  expect(selectBasketIdeas([
    { ...basket, archived: true },
    { ...basket, source: 'custom' },
    { ...basket, variants: [] },
  ])).toEqual([]);
});
