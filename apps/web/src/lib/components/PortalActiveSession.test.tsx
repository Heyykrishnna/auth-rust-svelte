import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { portalApi, type PortalTransactionContext } from '$lib/api/portal';
import { PortalActiveSession } from './PortalActiveSession';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock })
}));

const baseContext: PortalTransactionContext = {
  tx_id: 'tx_123',
  application_name: 'Ferrum App',
  application_slug: 'ferrum-app',
  environment_kind: 'production',
  enrollment_policy: 'open',
  branding: {},
  scopes: ['openid', 'profile', 'email'],
  redirect_uri: 'https://ferrum.example/callback',
  csrf_token: 'csrf_abc',
  requires_consent: false,
  active_user: {
    sub: 'usr_1',
    email: 'ada@ferrum.example',
    display_name: 'Ada Lovelace',
    avatar_url: null
  },
  social_providers: []
};

describe('PortalActiveSession', () => {
  afterEach(() => {
    pushMock.mockReset();
    vi.restoreAllMocks();
  });

  it('continues directly with active SSO session or signs out to switch accounts', async () => {
    const consentSpy = vi.spyOn(portalApi, 'submitConsent').mockResolvedValue({
      action: 'redirect',
      redirect_url: ''
    });
    const logoutSpy = vi.spyOn(portalApi, 'logout').mockResolvedValue({
      logged_out: true,
      global_logout: false,
      revoked_app_sessions: 0
    });
    const onSwitched = vi.fn();

    render(
      <PortalActiveSession
        txContext={baseContext}
        appName="Ferrum App"
        switchLabel="Create a different account"
        onSwitched={onSwitched}
      />
    );

    expect(screen.getByRole('heading', { name: 'Already signed in' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue as Ada Lovelace' }));
    await waitFor(() =>
      expect(consentSpy).toHaveBeenCalledWith('tx_123', { csrf_token: 'csrf_abc', approved: true })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Create a different account' }));
    await waitFor(() => expect(logoutSpy).toHaveBeenCalledWith({ global: false }));
    expect(onSwitched).toHaveBeenCalledTimes(1);
  });
});
