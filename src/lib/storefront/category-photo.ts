import { matchesRegion, regionPhoto, regions } from '@/lib/commerce/regions';

export const dairyPhoto = '/images/home/yaylaq-breakfast-v2.jpg';

export function categoryPhoto(category: { name?: string; slug?: string }) {
  const name = `${category.name ?? ''} ${category.slug ?? ''}`.toLocaleLowerCase('az');
  if (/(?:^|[\s-])bal(?:[\s-]|$)|arıçılıq|ariciliq|honey|nektar/.test(name)) return '/images/categories/bal.jpg';
  if (/pendir|cheese/.test(name)) return '/images/categories/pendir.jpg';
  if (/süd|sud|qatıq|qatiq|yogurt|kərə|kere|qaymaq|ayran/.test(name)) return dairyPhoto;
  const region = regions.find(entry => matchesRegion(name, entry.id));
  if (region) return regionPhoto(region.id);
  if (/yumurta|eggs/.test(name)) return '/images/categories/eggs.webp';
  if (/quru|çərəz|cherez|fındıq|findiq|nuts/.test(name)) return '/images/categories/nuts.webp';
  if (/tərəvəz|terevez|göyərti|goyerti|vegetable/.test(name)) return '/images/categories/vegetables.webp';
  if (/meyvə|meyve|fruit/.test(name)) return '/images/categories/fruit.webp';
  if (/ədviyyat|edviyyat|baharat|spices/.test(name)) return '/images/categories/spices.webp';
  if (/şirniyyat|sirniyyat|tort|pastry/.test(name)) return '/images/categories/pastries.webp';
  if (/çay|cay|tea/.test(name)) return regionPhoto('cenub');
  if (/şirniyyat|sirniyyat|tort|səbət|sovqat|gift|hədiyyə/.test(name)) return '/images/home/yaylaq-sovqat.jpg';
  if (/quru|çərəz|cherez|mürəbbə|murebbe|taxıl|un məmulat|bulgur|arpa|buğda|düyü/.test(name)) return '/images/home/pantry.jpg';
  if (/ədviyyat|edviyyat|baharat|duz|şəkər|sheker|sirke|sirkə|çörək|chorek/.test(name)) return '/images/home/pantry.jpg';
  if (/səhər|breakfast/.test(name)) return dairyPhoto;
  if (/meadow|dağ|yaylaq/.test(name)) return '/images/home/yaylaq-meadow.jpg';
  return '/images/home/table.jpg';
}
