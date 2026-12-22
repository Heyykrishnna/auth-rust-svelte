import { act, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LandingFooter } from './LandingFooter';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('rotates all six logos together without collisions and pauses for reduced motion', () => {
  vi.useFakeTimers();
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal('matchMedia', () => media);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        this.callback([{ isIntersecting: true }]);
      }
      disconnect() {}
    }
  );
  const { container, unmount } = render(<LandingFooter />);
  const positions = () =>
    Array.from(container.querySelectorAll('[data-logo].opacity-100'), (logo) => logo.parentElement);
  const initial = positions();
  let last = initial;
  for (let i = 0; i < 4; i++) {
    act(() => vi.advanceTimersByTime(4000));
    const current = positions();
    expect(new Set(current).size).toBe(6);
    expect(current.every((cell) => !last.includes(cell))).toBe(true);
    last = current;
  }
  expect(last).toEqual(initial);
  media.matches = true;
  media.dispatchEvent(new Event('change'));
  act(() => vi.advanceTimersByTime(4000));
  expect(positions()).toEqual(initial);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
