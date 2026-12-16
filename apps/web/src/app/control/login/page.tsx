'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { SelectionRow } from '$lib/components/SelectionRow';
import { AuthSplitShell } from '$lib/components/AuthSplitShell';
import { addToast } from '$lib/components/Toast';
import { ApiError } from '$lib/api/client';
import { OtpInput } from '$lib/components/OtpInput';
import { controlApi } from '$lib/api/control';
import { setDeveloper, setWorkspaces } from '$lib/stores/control';

function ControlLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [factorRequired, setFactorRequired] = useState(false);
  const [usingBackup, setUsingBackup] = useState(false);
  const [factorCode, setFactorCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    document.title = `${mode === 'signin' ? 'Developer Login' : 'Create Developer Account'} — Signet`;
  }, [mode]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage('');
    setSubmitting(true);
    try {
      const res =
        mode === 'signup'
          ? await controlApi.signUp({
              email: email.trim(),
              password,
              display_name: displayName.trim(),
              workspace_name: workspaceName.trim() || undefined
            })
          : await controlApi.signIn({
              email: email.trim(),
              password,
              second_factor_code: factorRequired ? factorCode.trim() : undefined
            });

      setDeveloper(res.developer);
      const workspaces = await controlApi.listWorkspaces();
      setWorkspaces(workspaces);
      addToast(
        mode === 'signup' ? 'Developer workspace created' : 'Signed in to Control Plane',
        'success'
      );
      const next = searchParams.get('returnTo');
      router.push(next?.startsWith('/control?') ? next : '/control');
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
    } finally {
      setSubmitting(false);
    }
  }

  function switchMode() {
    setMode((prev) => (prev === 'signin' ? 'signup' : 'signin'));
    setFactorRequired(false);
    setFactorCode('');
    setUsingBackup(false);
    setErrorMessage('');
  }

  return (
    <AuthSplitShell
      brandName="Signet"
      footerText="Signet Control Plane · Multi-Tenant Identity Infrastructure"
      topActionLabel={mode === 'signin' ? 'Create an account' : 'Sign in'}
      onTopAction={switchMode}
    >
      <h1 className="editorial-title">{mode === 'signin' ? 'Login' : 'Create Account'}</h1>
      <p className="editorial-subtitle">
        {mode === 'signin'
          ? 'Access your developer workspaces, applications, keys, and webhooks.'
          : 'Provision a new developer workspace with isolated dev and prod environments.'}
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
                Display Name *
              </label>
              <input
                id="dev-display-name"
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
                Workspace Name
              </label>
              <input
                id="dev-workspace-name"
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
            placeholder="e.g. dev@company.com"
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
              className="absolute top-1/2 right-1.5 inline-grid size-8 shrink-0 -translate-y-1/2 action-button place-items-center rounded-md"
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
              <SelectionRow label="Remember me" checked={rememberMe} onChange={setRememberMe} />
              <Link href="/login" className="editorial-quiet-link">
                End-user sign in
              </Link>
            </div>
          </>
        )}

        <div className="editorial-actions-footer">
          <button
            type="submit"
            className="inline-flex min-h-11 w-full shrink-0 action-button cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
            disabled={submitting}
          >
            {submitting ? '...' : mode === 'signin' ? 'Sign in' : 'Create workspace'}
          </button>

          <div className="text-center text-sm text-zinc-400">
            <button
              type="button"
              className="cursor-pointer border-0 bg-transparent p-0 text-sm font-medium text-white hover:underline"
              onClick={switchMode}
            >
              {mode === 'signin'
                ? 'Need a developer workspace? Sign up'
                : 'Already registered? Sign in'}
            </button>
          </div>

          <p className="m-0 text-center text-xs text-zinc-500">
            By continuing, you agree to our Terms of Service and Privacy Policy.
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
        <AuthSplitShell
          brandName="Signet"
          footerText="Signet Control Plane · Multi-Tenant Identity Infrastructure"
        >
          <p className="editorial-subtitle">Loading Signet Control Plane...</p>
        </AuthSplitShell>
      }
    >
      <ControlLoginContent />
    </Suspense>
  );
}
