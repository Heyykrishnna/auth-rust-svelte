import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ControlLoginPage from './page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search)
}));

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

it('keeps workspace navigation and password visibility in sync when switching modes', () => {
  window.history.replaceState(null, '', '/control/login?returnTo=%2Fcontrol%3Ftab%3Dteam');
  const { rerender } = render(<ControlLoginPage />);
  const password = screen.getByLabelText('Password');
  expect(password).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password).toHaveAttribute('type', 'text');
  expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
    'href',
    '/control/login/recovery'
  );
  const signup = screen.getByRole('link', { name: 'Create a workspace' });
  window.history.replaceState(null, '', signup.getAttribute('href'));
  rerender(<ControlLoginPage />);
  expect(screen.getByLabelText('Your name')).toBeRequired();
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  expect(screen.queryByRole('link', { name: 'Forgot password?' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
    'href',
    '/control/login?returnTo=%2Fcontrol%3Ftab%3Dteam'
  );
});
