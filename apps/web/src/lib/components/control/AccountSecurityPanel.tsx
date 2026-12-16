'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { ApiError } from '$lib/api/client';
import {
  controlApi,
  type DeveloperSecurityOverview,
  type DeveloperSession
} from '$lib/api/control';
import { Button } from '$lib/components/Button';
import { Card } from '$lib/components/Card';
import { Modal } from '$lib/components/Modal';
import { addToast } from '$lib/components/Toast';
import { setDeveloper } from '$lib/stores/control';
import { DeveloperAuthenticators } from './DeveloperAuthenticators';
import { DeveloperSignInProtection } from './DeveloperSignInProtection';
import { SectionHeader } from './SectionHeader';

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short'
});

const ACTIVITY_LABELS: Record<string, string> = {
  DEVELOPER_REGISTERED: 'Developer account created',
  DEVELOPER_SIGNED_IN: 'Signed in',
  DEVELOPER_SIGN_IN_FAILED: 'Failed sign-in',
  DEVELOPER_SESSION_REVOKED: 'Session ended',
  DEVELOPER_PASSWORD_CHANGED: 'Password updated',
  DEVELOPER_PASSWORD_RESET: 'Password reset by email',
  DEVELOPER_MFA_ENABLED: 'Authenticator enabled',
  DEVELOPER_MFA_DISABLED: 'Authenticator removed',
  DEVELOPER_BACKUP_CODES_REPLACED: 'Backup codes replaced',
  DEVELOPER_BACKUP_CODE_USED: 'Backup code used',
  DEVELOPER_PASSKEY_ADDED: 'Passkey registered',
  DEVELOPER_PASSKEY_REMOVED: 'Passkey removed',
  DEVELOPER_DEVICE_TRUSTED: 'Browser trusted',
  DEVELOPER_DEVICE_FORGOTTEN: 'Browser forgotten',
  DEVELOPER_NOTIFICATIONS_UPDATED: 'Notification preferences updated',
  DEVELOPER_IDENTITY_VERIFIED: 'Identity verified',
  DEVELOPER_SUSPICIOUS_SIGN_IN: 'Suspicious sign-in',
  DEVELOPER_CREDENTIAL_STUFFING: 'Network sign-in attempts limited'
};

const RISK_LABELS: Record<string, string> = {
  backup_code_used: 'A backup code was used',
  recent_failed_sign_ins: 'Several prior sign-in attempts failed',
  ip_reputation: 'The network has an elevated reputation risk',
  unfamiliar_browser: 'An unfamiliar browser signed in from a different network',
  impossible_travel: 'The reported locations changed faster than local travel would allow',
  possible_account_takeover: 'Multiple indicators suggest possible account takeover'
};

const INPUT_CLASS =
  'min-h-10 w-full min-w-0 rounded-lg border border-brand-border-hover bg-brand-surface-input px-3 py-2 text-sm text-brand-text-primary outline-none focus:border-neutral-300 focus:ring-1 focus:ring-neutral-300';

export function AccountSecurityPanel() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const panelId = useId();

  const [overview, setOverview] = useState<DeveloperSecurityOverview | undefined>(undefined);
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [overviewError, setOverviewError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [selectedSession, setSelectedSession] = useState<DeveloperSession | undefined>(undefined);
  const [revoking, setRevoking] = useState(false);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    const until = overview?.verified_until;
    const remaining = until ? new Date(until).getTime() - Date.now() : 0;
    if (remaining <= 0) {
      const clearTimer = setTimeout(() => setVerified(false), 0);
      return () => clearTimeout(clearTimer);
    }
    const enableTimer = setTimeout(() => setVerified(true), 0);
    const expireTimer = setTimeout(() => setVerified(false), remaining);
    return () => {
      clearTimeout(enableTimer);
      clearTimeout(expireTimer);
    };
  }, [overview?.verified_until]);

  const handleSessionExpiry = useCallback(
    async (error: unknown) => {
      if (
        !(error instanceof ApiError) ||
        error.status !== 401 ||
        error.code === 'INVALID_CREDENTIALS'
      ) {
        return false;
      }
      setDeveloper(null);
      const search = searchParams.toString();
      const returnTo = search ? `${pathname}?${search}` : pathname;
      router.replace(`/control/login?${new URLSearchParams({ returnTo }).toString()}`);
      return true;
    },
    [pathname, router, searchParams]
  );

  const handleSecurityError = useCallback(
    async (error: unknown) => {
      if (error instanceof ApiError && error.code === 'STEP_UP_REQUIRED') {
        setOverview((prev) => (prev ? { ...prev, verified_until: null } : prev));
        addToast('Verify your identity to continue.', 'warning');
        document.getElementById('verify-developer-identity')?.focus();
        return true;
      }
      if (
        error instanceof ApiError &&
        ['INVALID_SECOND_FACTOR', 'SECOND_FACTOR_REQUIRED'].includes(error.code ?? '')
      ) {
        return false;
      }
      return handleSessionExpiry(error);
    },
    [handleSessionExpiry]
  );

  const load = useCallback(async () => {
    setOverviewError('');
    setLoading(true);
    try {
      const data = await controlApi.securityOverview();
      setOverview(data);
    } catch (error) {
      if (!(await handleSessionExpiry(error))) {
        setOverviewError('Security activity could not be loaded. Try again in a moment.');
      }
    } finally {
      setLoading(false);
    }
  }, [handleSessionExpiry]);

  useEffect(() => {
    let active = true;

    async function run() {
      setOverviewError('');
      setLoading(true);
      try {
        const data = await controlApi.securityOverview();
        if (active) setOverview(data);
      } catch (error) {
        if (!active) return;
        if (!(await handleSessionExpiry(error))) {
          setOverviewError('Security activity could not be loaded. Try again in a moment.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [handleSessionExpiry]);

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (changingPassword) return;
    setPasswordError('');
    if (newPassword !== confirmation) {
      setPasswordError('Passwords do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      await controlApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword
      });
      setNewPassword('');
      setConfirmation('');
      addToast('Password updated. Other developer sessions were signed out.', 'success');
      await load();
    } catch (error) {
      if (!(await handleSecurityError(error))) {
        setPasswordError(
          error instanceof Error ? error.message : 'Could not update your password.'
        );
      }
    } finally {
      setCurrentPassword('');
      setChangingPassword(false);
    }
  }

  async function revokeSession() {
    const session = selectedSession;
    if (!session || revoking) return;
    setRevoking(true);
    setSessionError('');
    try {
      if (session.current) {
        await controlApi.signOut();
        setDeveloper(null);
        router.replace('/control/login');
      } else {
        await controlApi.revokeDeveloperSession(session.id);
        setSelectedSession(undefined);
        addToast('Developer session ended.', 'success');
        await load();
      }
    } catch (error) {
      if (!(await handleSecurityError(error))) {
        setSessionError(error instanceof Error ? error.message : 'Could not end this session.');
      }
    } finally {
      setRevoking(false);
    }
  }

  return (
    <div className="workspace-theme mx-auto grid w-full max-w-6xl min-w-0 gap-6">
      <SectionHeader
        title="Account security"
        description="Manage how you sign in, where you’re signed in, and how Signet alerts you about unusual activity."
      />

      {overviewError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-900 p-4">
          <p className="text-sm text-neutral-200" role="alert">
            {overviewError}
          </p>
          <Button size="sm" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      ) : null}

      {overview && !verified ? (
        <p className="text-sm text-brand-text-secondary">
          Verify your identity to enable changes to authenticators, trusted browsers, and
          notifications.
        </p>
      ) : null}

      <section
        className="grid min-w-0 items-start gap-4 lg:grid-cols-2"
        aria-label="Sign-in and sessions"
      >
        <Card
          title="Change password"
          subtitle="Changing your password signs out your other developer sessions."
        >
          <form className="grid gap-4 text-sm" onSubmit={(e) => void changePassword(e)}>
            {passwordError ? (
              <p className="text-sm text-neutral-200" role="alert">
                {passwordError}
              </p>
            ) : null}
            <label className="grid gap-1.5 font-medium">
              Current password
              <input
                className={INPUT_CLASS}
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.currentTarget.value)}
                autoComplete="current-password"
                required
              />
            </label>
            <label className="grid gap-1.5 font-medium">
              New password
              <input
                className={INPUT_CLASS}
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.currentTarget.value)}
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                aria-describedby={`${panelId}-password-length`}
                required
              />
              <span
                id={`${panelId}-password-length`}
                className="text-xs font-normal text-brand-text-secondary"
              >
                12–128 characters
              </span>
            </label>
            <label className="grid gap-1.5 font-medium">
              Confirm new password
              <input
                className={INPUT_CLASS}
                type="password"
                value={confirmation}
                onChange={(e) => setConfirmation(e.currentTarget.value)}
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </label>
            <div className="justify-self-start">
              <Button type="submit" loading={changingPassword}>
                Update password
              </Button>
            </div>
          </form>
        </Card>

        <Card
          title="Sessions and devices"
          subtitle="See where you’re signed in and end any session you no longer use."
        >
          {loading && !overview ? (
            <p role="status" className="text-sm text-brand-text-secondary">
              Loading sessions…
            </p>
          ) : overview?.sessions.length ? (
            <ul className="m-0 list-none divide-y divide-brand-border p-0">
              {overview.sessions.map((session) => (
                <li
                  key={session.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="grid min-w-0 flex-1 basis-44 gap-1">
                    <p className="text-sm font-medium">
                      {session.current ? 'This session' : 'Developer session'}
                      {session.trusted_device ? ` · ${session.trusted_device}` : ''}
                    </p>
                    {session.user_agent ? (
                      <p className="text-xs break-words text-brand-text-secondary">
                        {session.user_agent}
                      </p>
                    ) : null}
                    <p className="text-xs text-brand-text-secondary">
                      {session.ip_address ? `${session.ip_address} · ` : ''}
                      <time dateTime={session.created_at}>
                        {DATE_FORMAT.format(new Date(session.created_at))}
                      </time>
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      setSelectedSession(session);
                      setSessionError('');
                    }}
                  >
                    {session.current ? 'Sign out' : 'End session'}
                  </Button>
                </li>
              ))}
            </ul>
          ) : overview ? (
            <p className="text-sm text-brand-text-secondary">No active sessions.</p>
          ) : (
            <p className="text-sm text-brand-text-secondary">Session activity is unavailable.</p>
          )}
        </Card>
      </section>

      {overview ? (
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
          <DeveloperAuthenticators
            security={overview}
            verified={verified}
            refresh={load}
            handleError={handleSecurityError}
          />
          <DeveloperSignInProtection
            security={overview}
            verified={verified}
            bruteForce={overview.brute_force_protection}
            refresh={load}
            handleError={handleSecurityError}
          />
        </div>
      ) : null}

      <Card
        title="Login history"
        subtitle="Recent sign-ins, password changes, and session activity for your developer account."
      >
        {loading && !overview ? (
          <p role="status" className="text-sm text-brand-text-secondary">
            Loading login history…
          </p>
        ) : overview?.recent_activity.length ? (
          <ul className="m-0 list-none divide-y divide-brand-border p-0">
            {overview.recent_activity.map((activity) => (
              <li key={activity.id} className="grid min-w-0 gap-1 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="text-sm font-medium">
                    {ACTIVITY_LABELS[activity.event] ?? 'Developer account activity'}
                  </p>
                  <time
                    className="text-xs text-brand-text-secondary"
                    dateTime={activity.created_at}
                  >
                    {DATE_FORMAT.format(new Date(activity.created_at))}
                  </time>
                </div>
                {activity.ip_address || activity.user_agent ? (
                  <p className="text-xs break-words text-brand-text-secondary">
                    {[activity.ip_address, activity.user_agent].filter(Boolean).join(' · ')}
                  </p>
                ) : null}
                {activity.flags.length ? (
                  <ul className="grid list-none gap-1 p-0">
                    {activity.flags.map((flag) =>
                      RISK_LABELS[flag] ? (
                        <li key={flag} className="text-xs text-brand-text-secondary">
                          {RISK_LABELS[flag]}
                        </li>
                      ) : null
                    )}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        ) : overview ? (
          <p className="text-sm text-brand-text-secondary">No recent developer activity.</p>
        ) : (
          <p className="text-sm text-brand-text-secondary">Login history is unavailable.</p>
        )}
      </Card>

      <Modal
        open={selectedSession !== undefined}
        title={selectedSession?.current ? 'Sign out?' : 'End this session?'}
        description={
          selectedSession?.current
            ? 'You’ll need to sign in again to use the Developer Console.'
            : 'The device will need to sign in again to access the Developer Console.'
        }
        confirmText={selectedSession?.current ? 'Sign out' : 'End session'}
        variant="danger"
        loading={revoking}
        onConfirm={() => void revokeSession()}
        onCancel={() => setSelectedSession(undefined)}
      >
        {sessionError ? (
          <p className="text-sm text-neutral-200" role="alert">
            {sessionError}
          </p>
        ) : null}
      </Modal>
    </div>
  );
}
