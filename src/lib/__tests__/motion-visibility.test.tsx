/** @jest-environment jsdom */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig, motion } from '@/lib/motion';
import { LazySection } from '@/components/ui/molecules/LazySection';

test('inherited motion variants expose the child content', async () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  try {
    act(() => root.render(<MotionConfig reducedMotion="always">
      <motion.div initial="hidden" animate="show" variants={{ hidden: {}, show: {} }}>
        <motion.label variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}>Süfrənin tərkibi</motion.label>
      </motion.div>
    </MotionConfig>));
    await act(async () => { jest.advanceTimersByTime(200); });
    expect(container.querySelector('label')?.style.opacity).toBe('1');
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
    environment.IS_REACT_ACT_ENVIRONMENT = false;
  }
});

test('lazy table anchor exists and mounts on a direct hash link', () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  window.history.replaceState(null, '', '/#table-planner');
  try {
    act(() => root.render(<LazySection id="table-planner"><p>Süfrənin tərkibi</p></LazySection>));
    expect(container.querySelector('#table-planner')?.textContent).toContain('Süfrənin tərkibi');
  } finally {
    act(() => root.unmount());
    window.history.replaceState(null, '', '/');
    environment.IS_REACT_ACT_ENVIRONMENT = false;
  }
});

test('motion viewport observes only nodes that request viewport animation', () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  const original = globalThis.IntersectionObserver;
  const observed: Element[] = [];
  globalThis.IntersectionObserver = class {
    observe(element: Element) { observed.push(element); }
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
  try {
    act(() => root.render(<><motion.div id="plain" /><motion.div id="animated" whileInView={{ opacity: 1 }} /></>));
    expect(observed.map(element => element.id)).toEqual(['animated']);
  } finally {
    act(() => root.unmount());
    globalThis.IntersectionObserver = original;
    environment.IS_REACT_ACT_ENVIRONMENT = false;
  }
});
