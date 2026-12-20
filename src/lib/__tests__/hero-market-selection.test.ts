import { marketSpotlight } from '@/components/ui/organisms/hero/market-selection';
import { productRegions } from '@/lib/commerce/regions';
import type { Product } from '@/types/products';

function product(id: string, name: string, originRegion?: string): Product {
  return { id, name, originRegion } as Product;
}

const regions = productRegions();
const honey = product('honey', 'Dağ Balı', 'Quba');
const milk = product('milk', 'İnək südü', 'Qusar');
const cheese = product('cheese', 'Kənd pendiri', 'Quba');
const eggs = product('eggs', 'Kənd yumurtası', 'Gədəbəy');
const tea = product('tea', 'Kəklikotu çayı', 'Qəbələ');

test('one region shows multiple local products without substituting a different origin', () => {
  expect(marketSpotlight({
    eligible: [eggs, honey, cheese, milk, tea], featured: [eggs, tea], regions,
    sceneId: 'quba-qusar', regionId: 'quba-qusar', pin: eggs.id,
  })).toEqual([honey, cheese, milk]);
});

test('editorial picks place admin pins first, then themed products without duplicates', () => {
  expect(marketSpotlight({
    eligible: [eggs, cheese, honey, tea], featured: [honey, eggs, cheese], regions,
    sceneId: 'honey', pin: tea.id,
  })).toEqual([tea, honey, eggs]);
});

test('an empty region never borrows unrelated featured products', () => {
  expect(marketSpotlight({
    eligible: [milk, cheese], featured: [milk], regions, sceneId: 'aran', regionId: 'aran',
  })).toEqual([]);
});
