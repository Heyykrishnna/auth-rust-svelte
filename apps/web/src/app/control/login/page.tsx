'use client';

import { Button } from '$lib/components/Button';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthSplitShell } from '$lib/components/AuthSplitShell';
import { addToast } from '$lib/components/Toast';
import { ApiError } from '$lib/api/client';
import { OtpInput } from '$lib/components/OtpInput';
import { controlApi } from '$lib/api/control';
import { workspaceAuthHref, workspaceReturnTo } from '$lib/control/navigation';

function ControlLoginContent() {
  const params = useSearchParams();
  const mode = params.get('mode') === 'signup' ? 'signup' : 'signin';
  return (
    <WorkspaceForm key={mode} mode={mode} returnTo={workspaceReturnTo(params.get('returnTo'))} />
  );
}

function WorkspaceForm({ mode, returnTo }: { mode: 'signin' | 'signup'; returnTo: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [factorRequired, setFactorRequired] = useState(false);
  const [usingBackup, setUsingBackup] = useState(false);
  const [factorCode, setFactorCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    document.title = `${mode === 'signin' ? 'Workspace sign in' : 'Create workspace'} — Signet`;
  }, [mode]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (mode === 'signup' && !displayName.trim()) {
      setErrorMessage('Enter your name.');
      return;
    }
    setErrorMessage('');
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await controlApi.signUp({
          email: email.trim(),
          password,
          display_name: displayName.trim(),
          workspace_name: workspaceName.trim() || undefined
        });
      } else {
        await controlApi.signIn({
          email: email.trim(),
          password,
          second_factor_code: factorRequired ? factorCode.trim() : undefined
        });
      }

      addToast(mode === 'signup' ? 'Workspace created' : 'Signed in', 'success');
      router.replace(returnTo);
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === 'SECOND_FACTOR_REQUIRED' || err.code === 'INVALID_SECOND_FACTOR')
      ) {
        setFactorRequired(true);
        setFactorCode('');
        if (err.code === 'INVALID_SECOND_FACTOR') setErrorMessage(err.message);
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Authentication failed');
      }
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitShell
      brandName="Signet"
      footerText="Signet · Workspace access"
      topActionLabel="Back to Signet"
      topActionHref="/"
    >
      <h1 className="editorial-title">
        {mode === 'signin' ? 'Workspace sign in' : 'Create workspace'}
      </h1>
      <p className="editorial-subtitle">
        {mode === 'signin'
          ? 'Sign in to manage your applications and team.'
          : 'Set up a workspace for your applications and team.'}
      </p>

      {errorMessage && (
        <div className="editorial-alert" role="alert">
          {errorMessage}
        </div>
      )}

      <form className="editorial-stack" onSubmit={(e) => void handleSubmit(e)}>
        {mode === 'signup' && (
          <>
            <div className="editorial-field">
              <label className="editorial-label" htmlFor="dev-display-name">
                Your name *
              </label>
              <input
                id="dev-display-name"
                autoComplete="name"
                type="text"
                className="editorial-input"
                value={displayName}
                onChange={(e) => setDisplayName(e.currentTarget.value)}
                placeholder="Ada Lovelace"
                required
              />
            </div>

            <div className="editorial-field">
              <label className="editorial-label" htmlFor="dev-workspace-name">
                Workspace name (optional)
              </label>
              <input
                id="dev-workspace-name"
                autoComplete="organization"
                type="text"
                className="editorial-input"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.currentTarget.value)}
                placeholder="Acme Engineering"
              />
            </div>
          </>
        )}

        <div className="editorial-field">
          <label className="editorial-label" htmlFor="dev-email">
            Email address *
          </label>
          <input
            id="dev-email"
            type="email"
            className="editorial-input"
            value={email}
            onChange={(e) => setEmail(e.currentTarget.value)}
            placeholder="you@company.com"
            autoComplete="email"
            required
          />
        </div>

        <div className="editorial-field">
          <label className="editorial-label" htmlFor="dev-password">
            Password *
          </label>
          <div className="editorial-input-wrap">
            <input
              id="dev-password"
              minLength={mode === 'signup' ? 8 : undefined}
              type={showPassword ? 'text' : 'password'}
              className="editorial-input"
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
              placeholder="••••••••••••"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              required
            />
            <button
              type="button"
              className="absolute top-1/2 right-1.5 inline-grid size-8 shrink-0 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-brand-text-secondary hover:bg-brand-surface-alt hover:text-white"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
          </div>
        </div>

        {mode === 'signin' && (
          <>
            {factorRequired && (
              <div className="grid gap-2">
                {usingBackup ? (
                  <label className="grid gap-1.5 text-sm font-medium">
                    Backup code
                    <input
                      className="editorial-input"
                      autoComplete="one-time-code"
                      maxLength={27}
                      value={factorCode}
                      onChange={(e) => setFactorCode(e.currentTarget.value)}
                      required
                    />
                  </label>
                ) : (
                  <>
                    <p className="text-sm font-medium">Authenticator code</p>
                    <OtpInput value={factorCode} onChange={setFactorCode} disabled={submitting} />
                  </>
                )}
                <button
                  className="editorial-quiet-link justify-self-start"
                  type="button"
                  onClick={() => {
                    setUsingBackup(!usingBackup);
                    setFactorCode('');
                    setErrorMessage('');
                  }}
                >
                  {usingBackup ? 'Use an authenticator code' : 'Use a backup code'}
                </button>
              </div>
            )}
            <div className="editorial-meta-row">
              <Link href="/control/login/recovery" className="editorial-quiet-link">
                Forgot password?
              </Link>
            </div>
          </>
        )}

        <div className="editorial-actions-footer">
          <Button type="submit" full loading={submitting}>
            {mode === 'signin' ? 'Sign in' : 'Create workspace'}
          </Button>

          <p className="text-center text-sm text-brand-text-secondary">
            {mode === 'signin' ? 'New to Signet? ' : 'Already have a workspace? '}
            <Link
              className="rounded font-medium text-brand-text-primary hover:underline"
              href={workspaceAuthHref(mode === 'signin' ? 'signup' : 'signin', returnTo)}
            >
              {mode === 'signin' ? 'Create a workspace' : 'Sign in'}
            </Link>
          </p>
        </div>
      </form>
    </AuthSplitShell>
  );
}

export default function ControlLoginPage() {
  return (
    <Suspense
      fallback={
        <AuthSplitShell brandName="Signet" footerText="Signet · Workspace access">
          <p role="status" className="editorial-subtitle">
            Loading workspace…
          </p>
        </AuthSplitShell>
      }
    >
      <ControlLoginContent />
    </Suspense>
  );
}
