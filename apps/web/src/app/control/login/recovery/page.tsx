'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { developerSecurityApi } from '$lib/api/developer-security';
import { AuthSplitShell } from '$lib/components/AuthSplitShell';
import { Button } from '$lib/components/Button';
import { addToast } from '$lib/components/Toast';
import { setDeveloper } from '$lib/stores/control';

const field =
  'min-h-10 w-full min-w-0 rounded-lg border border-brand-border-hover bg-brand-surface-input px-3 py-2 text-sm text-brand-text-primary outline-none focus:border-action focus:ring-1 focus:ring-action';

export default function ControlRecoveryPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState('');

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

  return (
    <AuthSplitShell topActionLabel="Back to sign in" topActionHref="/control/login">
      <h1 className="font-display text-2xl font-bold tracking-tight text-brand-text-primary">
        {token ? 'Choose a new password' : 'Recover your developer account'}
      </h1>
      {requested ? (
        <p className="mt-3 text-sm text-brand-text-secondary" role="status">
          If this address has a developer account, you’ll receive a one-time password reset link.
        </p>
      ) : (
        <>
          <p className="mt-2 mb-5 text-sm text-brand-text-secondary">
            {token
              ? 'Resetting your password signs out your developer sessions. Your registered authenticators stay active.'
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
                <label className="grid gap-1.5 text-sm font-medium">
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
                <label className="grid gap-1.5 text-sm font-medium">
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
              <label className="grid gap-1.5 text-sm font-medium">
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
            <Button type="submit" loading={pending} full>
              {token ? 'Reset password' : 'Send reset link'}
            </Button>
          </form>
        </>
      )}
    </AuthSplitShell>
  );
}
