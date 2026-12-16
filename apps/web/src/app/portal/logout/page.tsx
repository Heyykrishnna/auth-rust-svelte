'use client';

import { useCallback, useEffect, useState } from 'react';
import { AuthSplitShell } from '$lib/components/AuthSplitShell';
import { DeleteButton } from '$lib/components/DeleteButton';
import { portalApi, type PortalAccountView } from '$lib/api/portal';

export default function PortalLogoutPage() {
  const [account, setAccount] = useState<PortalAccountView | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    document.title = 'SSO Account — Signet';
  }, []);

  const loadAccount = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const next = await portalApi.getAccount();
      setAccount(next);
    } catch (err) {
      setAccount(null);
      setErrorMessage(err instanceof Error ? err.message : 'Not signed in to Central IdP.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      setErrorMessage('');
      try {
        const next = await portalApi.getAccount();
        if (active) setAccount(next);
      } catch (err) {
        if (!active) return;
        setAccount(null);
        setErrorMessage(err instanceof Error ? err.message : 'Not signed in to Central IdP.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, []);

  async function handleSignOut(global: boolean) {
    setBusy(true);
    setErrorMessage('');
    try {
      const res = await portalApi.logout({ global });
      setMessage(
        res.global_logout
          ? `Signed out everywhere (${res.revoked_app_sessions} app sessions revoked).`
          : 'Local sign-out completed.'
      );
      if (res.global_logout) setAccount(null);
      else await loadAccount();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sign-out failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeSso(ssoId: string) {
    setBusy(true);
    setErrorMessage('');
    try {
      await portalApi.revokeSsoSession(ssoId);
      await loadAccount();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to revoke SSO session.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthSplitShell
      brandName="Signet"
      footerText="Signet Central Identity Provider · Session Control"
      topActionLabel="Control Plane"
      topActionHref="/control"
    >
      <h1 className="editorial-title">SSO Sessions</h1>
      <p className="editorial-subtitle">
        Inspect connected applications and revoke active sessions.
      </p>

      {message && (
        <div
          className="mb-5 rounded-md border border-emerald-900/50 bg-emerald-950/20 p-3.5 text-xs text-emerald-400"
          role="status"
        >
          {message}
        </div>
      )}
      {errorMessage && (
        <div className="editorial-alert" role="alert">
          {errorMessage}
        </div>
      )}

      {loading ? (
        <p className="editorial-subtitle">Checking active SSO session...</p>
      ) : (
        account && (
          <>
            <div className="mb-5 flex flex-col border-b border-[#23262e] pb-4">
              <strong className="text-sm font-semibold text-white">
                {account.user.display_name}
              </strong>
              <span className="text-xs text-zinc-400">{account.user.email}</span>
            </div>

            <div className="mb-5">
              <h2 className="mb-2 text-xs font-medium tracking-wider text-zinc-400 uppercase">
                Connected Applications ({account.connected_apps.length})
              </h2>
              {account.connected_apps.length === 0 ? (
                <p className="m-0 text-xs text-zinc-400">No connected applications.</p>
              ) : (
                <ul className="m-0 list-none border-t border-[#23262e] p-0">
                  {account.connected_apps.map((app) => (
                    <li
                      key={app.environment_id}
                      className="flex items-center justify-between border-b border-[#23262e] py-2.5"
                    >
                      <div className="flex flex-col">
                        <strong className="text-sm font-medium text-zinc-100">
                          {app.application_name}
                        </strong>
                        <span className="text-xs text-zinc-400">{app.environment_kind}</span>
                      </div>
                      <span className="rounded border border-[#2e2e34] px-2 py-0.5 text-xs text-zinc-300">
                        {app.active_sessions} active
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mb-5">
              <h2 className="mb-2 text-xs font-medium tracking-wider text-zinc-400 uppercase">
                Active SSO Sessions ({account.sso_sessions.length})
              </h2>
              <ul className="m-0 list-none border-t border-[#23262e] p-0">
                {account.sso_sessions.map((sess) => (
                  <li
                    key={sess.id}
                    className="flex items-center justify-between border-b border-[#23262e] py-2.5"
                  >
                    <div className="flex flex-col">
                      <strong className="text-sm font-medium text-zinc-100">
                        {sess.is_current ? 'Current browser' : 'Other device'}
                      </strong>
                      <span className="text-xs text-zinc-400">
                        {sess.ip_address ?? 'Unknown IP'}
                      </span>
                    </div>
                    <DeleteButton
                      label="Revoke session"
                      disabled={busy}
                      onClick={() => void handleRevokeSso(sess.id)}
                    />
                  </li>
                ))}
              </ul>
            </div>

            <div className="editorial-actions-footer">
              <span className="text-xs text-zinc-400">
                Global sign-out revokes all app sessions
              </span>
              <button
                type="button"
                className="inline-flex min-h-10 shrink-0 danger-button items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
                disabled={busy}
                onClick={() => void handleSignOut(true)}
              >
                {busy ? '...' : 'SIGN OUT'}
              </button>
            </div>
          </>
        )
      )}
    </AuthSplitShell>
  );
}
