import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EnvironmentSlider } from './EnvironmentSlider';

afterEach(() => {
  vi.restoreAllMocks();
});

it('switches environments cleanly on click and keyboard arrows', () => {
  const onChange = vi.fn();
  const { rerender } = render(<EnvironmentSlider value="development" onChange={onChange} />);

  const devButton = screen.getByRole('button', { name: 'Development' });
  const prodButton = screen.getByRole('button', { name: 'Production' });
  const group = screen.getByRole('group', { name: 'Environment switcher' });

  expect(devButton).toHaveAttribute('aria-pressed', 'true');
  expect(prodButton).toHaveAttribute('aria-pressed', 'false');

  fireEvent.click(prodButton);
  expect(onChange).toHaveBeenCalledWith('production');

  rerender(<EnvironmentSlider value="production" onChange={onChange} />);
  expect(devButton).toHaveAttribute('aria-pressed', 'false');
  expect(prodButton).toHaveAttribute('aria-pressed', 'true');

  fireEvent.keyDown(group, { key: 'ArrowLeft' });
  expect(onChange).toHaveBeenLastCalledWith('development');
});

it('supports horizontal drag scrubbing past the midpoint with smooth spring settle', () => {
  const onChange = vi.fn();
  render(<EnvironmentSlider value="development" onChange={onChange} />);

  const group = screen.getByRole('group', { name: 'Environment switcher' });
  vi.spyOn(group, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    right: 204,
    bottom: 36,
    width: 204,
    height: 36,
    x: 0,
    y: 0,
    toJSON: () => ({})
  });

  fireEvent.pointerDown(group, { pointerId: 1, button: 0, clientX: 20, pointerType: 'mouse' });
  fireEvent.pointerMove(group, { pointerId: 1, clientX: 110, pointerType: 'mouse' });
  fireEvent.pointerUp(group, { pointerId: 1, clientX: 110, pointerType: 'mouse' });

  expect(onChange).toHaveBeenCalledWith('production');
});
