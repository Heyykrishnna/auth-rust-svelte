import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PreviewSequence } from './PreviewSequence';
import { PreviewCard } from './PreviewCard';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('advances one card at a time, pauses for manual input and respects reduced motion', () => {
  vi.useFakeTimers();
  const preference = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal('matchMedia', () => preference);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private callback: (entries: { target: Element; intersectionRatio: number }[]) => void
      ) {}
      observe(target: Element) {
        this.callback([{ target, intersectionRatio: 1 }]);
      }
      disconnect() {}
    }
  );
  const { unmount } = render(
    <PreviewSequence label="examples" className="grid">
      {[0, 1, 2].map((step) => (
        <PreviewCard key={step} step={step} title={String(step)} className="bg-white">
          {step}
        </PreviewCard>
      ))}
    </PreviewSequence>
  );
  const active = () =>
    screen
      .getAllByRole('article')
      .filter((node) => node.dataset.active === 'true')
      .map((node) => node.dataset.step);
  const tick = () => act(() => vi.advanceTimersByTime(3200));
  expect(active()).toEqual(['0']);
  tick();
  expect(active()).toEqual(['1']);
  for (const step of ['2', '0', '1', '2', '0', '1']) {
    tick();
    expect(active()).toEqual([step]);
  }
  const button = screen.getByRole('button', { name: 'Preview 2' });
  fireEvent.click(button);
  tick();
  expect(active()).toEqual(['2']);
  fireEvent.keyDown(button, { key: 'Escape' });
  tick();
  expect(active()).toEqual(['0']);
  fireEvent.click(screen.getByRole('button', { name: 'Pause examples' }));
  tick();
  expect(active()).toEqual(['0']);
  fireEvent.click(screen.getByRole('button', { name: 'Play examples' }));
  tick();
  expect(active()).toEqual(['1']);
  act(() => {
    preference.matches = true;
    preference.dispatchEvent(new Event('change'));
  });
  tick();
  expect(active()).toEqual([]);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it('replays a single visible scene at the configured pace', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private callback: (entries: { target: Element; intersectionRatio: number }[]) => void
      ) {}
      observe(target: Element) {
        this.callback([{ target, intersectionRatio: 1 }]);
      }
      disconnect() {}
    }
  );
  const { unmount } = render(
    <PreviewSequence label="flow" interval={2700} className="grid">
      <PreviewCard step={0} title="event" className="bg-white">
        Event
      </PreviewCard>
    </PreviewSequence>
  );
  const scene = screen.getByRole('article');
  for (let i = 0; i < 3; i++) {
    expect(scene).toHaveAttribute('data-active', 'true');
    act(() => vi.advanceTimersByTime(2700));
    expect(scene).toHaveAttribute('data-active', 'false');
    act(() => vi.advanceTimersByTime(650));
  }
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
