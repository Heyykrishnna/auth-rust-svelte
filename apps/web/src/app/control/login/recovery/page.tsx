'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { controlApi } from '$lib/api/control';
import { developerSecurityApi } from '$lib/api/developer-security';
import { Button } from '$lib/components/Button';
import { addToast } from '$lib/components/Toast';
import {
  setDeveloper,
  subscribeControlAuthChannel,
  useResolvedDeveloper
} from '$lib/stores/control';
import { enter, field, heading, intro, quiet, Submit, SwitchMode } from '../access';

export default function ControlRecoveryPage() {
  const router = useRouter();
  const developer = useResolvedDeveloper();
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return subscribeControlAuthChannel(() => {});
  }, []);

  useEffect(() => {
    document.title = 'Workspace account recovery — Signet';
    function readResetLink() {
      const nextToken = new URLSearchParams(window.location.hash.slice(1)).get('token');
      if (!nextToken) return;
      window.history.replaceState(window.history.state, '', '/control/login/recovery');
      setToken(nextToken);
      setRequested(false);
      setPassword('');
      setConfirmation('');
      setError('');
    }
    window.addEventListener('hashchange', readResetLink);
    queueMicrotask(readResetLink);
    return () => window.removeEventListener('hashchange', readResetLink);
  }, []);

  async function handleSignOutToRecover() {
    if (signingOut) return;
    setError('');
    setSigningOut(true);
    try {
      await controlApi.signOut();
      setDeveloper(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign out.');
    } finally {
      setSigningOut(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError('');
    if (token && password !== confirmation) {
      setError('Passwords do not match.');
      return;
    }
    setPending(true);
    try {
      if (token) {
        await developerSecurityApi.resetPassword(token, password);
        setDeveloper(null);
        addToast('Password reset. Sign in with your new password.', 'success');
        router.replace('/control/login');
      } else {
        await developerSecurityApi.requestRecovery(email.trim());
        setRequested(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete account recovery.');
    } finally {
      setPending(false);
    }
  }

  if (developer && !token && !requested) {
    return (
      <div className={enter}>
        <h1 className={heading}>Already signed in</h1>
        <p className={intro}>
          Signed in as <span className="font-medium text-zinc-200">{developer.email}</span>. Manage
          your password in workspace security, or sign out to recover a different account.
        </p>
        {error && (
          <p className="mb-3 text-sm text-brand-danger-text" role="alert">
            {error}
          </p>
        )}
        <div className="grid gap-3">
          <Button
            href="/control?view=security"
            full
            className="min-h-11 rounded-lg! border-blue-700! shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_3px_rgba(0,0,0,0.14)]"
          >
            Open account security
          </Button>
          <Button
            type="button"
            variant="secondary"
            full
            loading={signingOut}
            onClick={() => void handleSignOutToRecover()}
            className="min-h-11 rounded-lg!"
          >
            Sign out to recover another account
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={enter}>
      <h1 className={heading}>{token ? 'Choose a new password' : 'Recover your workspace'}</h1>
      {requested ? (
        <p className={intro} role="status">
          If this address has a workspace account, you’ll receive a one-time password reset link.
        </p>
      ) : (
        <>
          <p className={intro}>
            {token
              ? 'Resetting your password signs out your workspace sessions. Your registered authenticators stay active.'
              : 'Use the email address you sign in with.'}
          </p>
          {error && (
            <p className="mb-3 text-sm text-brand-danger-text" role="alert">
              {error}
            </p>
          )}
          <form className="grid gap-4" onSubmit={(e) => void handleSubmit(e)}>
            {token ? (
              <>
                <label className="grid gap-1.5 text-[13px] font-medium text-zinc-200">
                  New password
                  <input
                    className={field}
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.currentTarget.value)}
                    required
                  />
                </label>
                <label className="grid gap-1.5 text-[13px] font-medium text-zinc-200">
                  Confirm new password
                  <input
                    className={field}
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.currentTarget.value)}
                    required
                  />
                </label>
              </>
            ) : (
              <label className="grid gap-1.5 text-[13px] font-medium text-zinc-200">
                Workspace email
                <input
                  className={field}
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.currentTarget.value)}
                  required
                />
              </label>
            )}
            <Submit loading={pending}>{token ? 'Reset password' : 'Send reset link'}</Submit>
          </form>
        </>
      )}
      <SwitchMode>
        <Link scroll={false} href="/control/login" className={quiet}>
          Back to sign in
        </Link>
      </SwitchMode>
    </div>
  );
}
