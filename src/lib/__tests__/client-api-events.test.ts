/** @jest-environment jsdom */
import { installApiResultEvents, type ApiResultDetail } from '@/lib/client-api-events';

test('reports only same-origin API failures and ignores cancelled navigation requests', async () => {
  const original = window.fetch;
  const events: ApiResultDetail[] = [];
  const listener = (event: Event) => events.push((event as CustomEvent<ApiResultDetail>).detail);
  window.addEventListener('yaylaq:api-result', listener);
  window.fetch = jest.fn()
    .mockRejectedValueOnce(new DOMException('Navigation', 'AbortError'))
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce({ ok: false, status: 503 }) as typeof fetch;
  try {
    installApiResultEvents();
    await expect(window.fetch('/api/products')).rejects.toMatchObject({ name: 'AbortError' });
    await window.fetch('https://example.org/api/products');
    await window.fetch('/api/products');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ status: 503, ok: false });
  } finally {
    window.fetch = original;
    Reflect.deleteProperty(window, '__yaylaqApiInstrumented');
    window.removeEventListener('yaylaq:api-result', listener);
  }
});
