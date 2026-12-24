import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { InitialDeveloperContext, resetControlStore } from '$lib/stores/control';
import ControlLoginPage from './page';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(window.location.search)
}));

afterEach(() => {
  resetControlStore();
  replaceMock.mockReset();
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

it('redirects already signed-in developers away from the sign-up form', () => {
  window.history.replaceState(
    null,
    '',
    '/control/login?mode=signup&returnTo=%2Fcontrol%3Fview%3Dteam'
  );
  render(
    <InitialDeveloperContext.Provider
      value={{
        id: 'dev-1',
        email: 'ada@signet.dev',
        display_name: 'Ada Lovelace',
        email_verified: true,
        status: 'active',
        created_at: '2026-01-01T00:00:00Z'
      }}
    >
      <ControlLoginPage />
    </InitialDeveloperContext.Provider>
  );

  expect(screen.getByRole('status')).toHaveTextContent('Redirecting to your workspace…');
  expect(screen.queryByLabelText('Your name')).toBeNull();
  expect(screen.queryByLabelText('Email address')).toBeNull();
  expect(replaceMock).toHaveBeenCalledWith('/control?view=team');
});
