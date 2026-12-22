import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { WorkspaceShowcase } from './WorkspaceShowcase';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('keeps rotating after a manual selection and respects explicit pause and resume', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  }));
  render(<WorkspaceShowcase />);
  const choices = screen.getAllByRole('button', { name: /Show feedback from/ });
  const advance = () =>
    act(() => {
      vi.advanceTimersByTime(6000);
    });
  advance();
  expect(choices[1]).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(choices[2]);
  advance();
  expect(choices[0]).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Pause feedback' }));
  advance();
  expect(choices[0]).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Play feedback' }));
  advance();
  expect(choices[1]).toHaveAttribute('aria-pressed', 'true');
});
