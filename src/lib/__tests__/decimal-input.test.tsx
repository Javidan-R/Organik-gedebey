/** @jest-environment jsdom */
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DecimalInput } from '@/components/admin/molecules/DecimalInput';
import { productDetailsSchema } from '@/lib/validations/productDetails';

test.each(['4.5', '4,5'])('preserves the separator while entering %s', async text => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const globals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = globals.IS_REACT_ACT_ENVIRONMENT;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  const changed = jest.fn();
  function Harness() {
    const [value, setValue] = useState(0);
    return <DecimalInput value={value} onValueChange={next => { setValue(Number(next)); changed(next); }} />;
  }
  try {
    await act(async () => root.render(<Harness />));
    const input = host.querySelector('input')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    for (const partial of ['4', text.slice(0, 2), text]) {
      await act(async () => {
        setter.call(input, partial);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      expect(input.value).toBe(partial);
    }
    expect(changed).toHaveBeenLastCalledWith('4.5');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    globals.IS_REACT_ACT_ENVIRONMENT = previous;
  }
});

test('product detail lists trim and reject oversized entries', () => {
  expect(productDetailsSchema.parse({ benefits: [' A ', 'A'] }).benefits).toEqual(['A']);
  expect(productDetailsSchema.safeParse({ allergens: ['x'.repeat(501)] }).success).toBe(false);
});
