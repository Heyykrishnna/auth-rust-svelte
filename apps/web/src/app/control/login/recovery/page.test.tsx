import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { controlApi } from '$lib/api/control';
import { developerSecurityApi } from '$lib/api/developer-security';
import { InitialDeveloperContext, resetControlStore } from '$lib/stores/control';
import ControlRecoveryPage from './page';

const replaceMock = vi.fn();
const refreshMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, refresh: refreshMock })
}));

afterEach(() => {
  resetControlStore();
  replaceMock.mockReset();
  refreshMock.mockReset();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

it('opens a same-tab recovery link after requesting it and clears the fragment', async () => {
  vi.spyOn(developerSecurityApi, 'requestRecovery').mockResolvedValue(undefined);
  render(<ControlRecoveryPage />);
  fireEvent.change(screen.getByLabelText('Workspace email'), {
    target: { value: 'alex@example.test' }
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
  await screen.findByRole('status');
  window.history.replaceState(null, '', '/control/login/recovery#token=local-fixture');
  fireEvent(window, new Event('hashchange'));
  expect(await screen.findByLabelText('New password')).toBeInTheDocument();
  expect(window.location.hash).toBe('');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

it('guides already signed-in developers to account security or explicit sign-out', async () => {
  const signOutSpy = vi.spyOn(controlApi, 'signOut').mockResolvedValue({ message: 'Signed out' });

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
      <ControlRecoveryPage />
    </InitialDeveloperContext.Provider>
  );

  expect(screen.getByRole('heading', { name: 'Already signed in' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Open account security' })).toHaveAttribute(
    'href',
    '/control?view=security'
  );

  fireEvent.click(screen.getByRole('button', { name: 'Sign out to recover another account' }));
  await waitFor(() => expect(signOutSpy).toHaveBeenCalledTimes(1));
  expect(await screen.findByLabelText('Workspace email')).toBeInTheDocument();
});
