import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { yaylaqPhotoOptions } from '@/data/yaylaq-photography';
import { basketMediaUrlSchema } from '@/lib/validations/basketMedia';

describe('Yaylaq photography library', () => {
  it('contains 30 distinct collection images in three categories', () => {
    const collection = yaylaqPhotoOptions.filter(photo => photo.src.includes('/collection/'));
    expect(collection).toHaveLength(30);
    expect(new Set(collection.map(photo => photo.src)).size).toBe(30);
    for (const category of ['hero', 'basket', 'table']) {
      expect(collection.filter(photo => photo.category === category)).toHaveLength(10);
    }
    for (const photo of collection) {
      expect(existsSync(join(process.cwd(), 'public', photo.src))).toBe(true);
      expect(basketMediaUrlSchema.safeParse(photo.src).success).toBe(true);
    }
  });

  it('includes every individual product photo and all successful Gadabay editorial photos', () => {
    const products = yaylaqPhotoOptions.filter(photo => photo.category === 'product');
    const gadabay = yaylaqPhotoOptions.filter(photo => photo.src.includes('/gedebey-collection/'));
    expect(products).toHaveLength(173);
    expect(gadabay).toHaveLength(21);
    expect(new Set(yaylaqPhotoOptions.map(photo => photo.src)).size).toBe(yaylaqPhotoOptions.length);
    for (const photo of [...products, ...gadabay]) {
      expect(existsSync(join(process.cwd(), 'public', photo.src))).toBe(true);
      expect(basketMediaUrlSchema.safeParse(photo.src).success).toBe(true);
    }
  });

  it.each(['//example.com/a.jpg', '/\\example.com/a.jpg', 'javascript:alert(1)', 'https://user:pass@example.com/a.jpg'])(
    'rejects unsafe media URL %s',
    value => expect(basketMediaUrlSchema.safeParse(value).success).toBe(false),
  );
});
