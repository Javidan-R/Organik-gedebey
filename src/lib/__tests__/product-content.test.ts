import { localProductContent, productContentDraft, productContentInput } from '@/lib/commerce/product-content';

test('product suggestion validates input and generates editable draft', () => {
  const input = productContentInput.parse({ name: 'Gədəbəy kənd qatığı', origin: 'Gədəbəy' });
  const draft = localProductContent(input);
  expect(productContentDraft.safeParse(draft).success).toBe(true);
  expect(draft.usageTips.length).toBeGreaterThan(0);
  expect(productContentInput.safeParse({ name: '' }).success).toBe(false);
});

test('untrusted model content is bounded and must contain both fields', () => {
  expect(productContentDraft.safeParse({ benefits: ['x'.repeat(221)], usageTips: ['Məsləhət'] }).success).toBe(false);
  expect(productContentDraft.safeParse({ benefits: ['Fayda'] }).success).toBe(false);
});
