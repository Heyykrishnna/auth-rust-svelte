'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { enter, field, heading, intro, quiet, Submit, SwitchMode } from './access';
import { addToast } from '$lib/components/Toast';
import { ApiError } from '$lib/api/client';
import { OtpInput } from '$lib/components/OtpInput';
import { controlApi } from '$lib/api/control';
import { workspaceAuthHref, workspaceReturnTo } from '$lib/control/navigation';
import {
  setDeveloper,
  subscribeControlAuthChannel,
  useResolvedDeveloper
} from '$lib/stores/control';

function ControlLoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const mode = params.get('mode') === 'signup' ? 'signup' : 'signin';
  const returnTo = workspaceReturnTo(params.get('returnTo'));
  const developer = useResolvedDeveloper();

  useEffect(() => {
    return subscribeControlAuthChannel(() => {});
  }, []);

  useEffect(() => {
    if (developer) {
      router.replace(returnTo);
    }
  }, [developer, returnTo, router]);

  if (developer) {
    return (
      <div className="grid min-h-80 place-items-center text-sm text-zinc-300" role="status">
        Redirecting to your workspace…
      </div>
    );
  }

  return <WorkspaceForm key={mode} mode={mode} returnTo={returnTo} />;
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
      const auth =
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

      setDeveloper(auth.developer);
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
    <div className={enter}>
      <h1 className={heading}>{mode === 'signin' ? 'Workspace sign in' : 'Create workspace'}</h1>
      <p className={intro}>
        {mode === 'signin' ? 'Manage your applications and team.' : 'Get started with your team.'}
      </p>

      {errorMessage && (
        <div
          className="mb-4 rounded-lg border border-red-400/25 bg-red-400/10 px-3 py-2 text-sm text-red-200"
          role="alert"
        >
          {errorMessage}
        </div>
      )}

      <form
        className="grid gap-4 [@media(max-height:740px)]:gap-2"
        onSubmit={(e) => void handleSubmit(e)}
      >
        {mode === 'signup' && (
          <>
            <div className="grid gap-1.5">
              <label className="text-[13px] font-medium text-zinc-200" htmlFor="dev-display-name">
                Your name
              </label>
              <input
                id="dev-display-name"
                autoComplete="name"
                type="text"
                className={field}
                value={displayName}
                onChange={(e) => setDisplayName(e.currentTarget.value)}
                placeholder="Ada Lovelace"
                required
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-[13px] font-medium text-zinc-200" htmlFor="dev-workspace-name">
                Workspace name (optional)
              </label>
              <input
                id="dev-workspace-name"
                autoComplete="organization"
                type="text"
                className={field}
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.currentTarget.value)}
                placeholder="Acme Engineering"
              />
            </div>
          </>
        )}

        <div className="grid gap-1.5">
          <label className="text-[13px] font-medium text-zinc-200" htmlFor="dev-email">
            Email address
          </label>
          <input
            id="dev-email"
            type="email"
            className={field}
            value={email}
            onChange={(e) => setEmail(e.currentTarget.value)}
            placeholder="you@company.com"
            autoComplete="email"
            required
          />
        </div>

        <div className="grid gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <label className="text-[13px] font-medium text-zinc-200" htmlFor="dev-password">
              Password
            </label>
            {mode === 'signin' && (
              <Link scroll={false} href="/control/login/recovery" className={quiet}>
                Forgot password?
              </Link>
            )}
          </div>
          <div className="relative">
            <input
              id="dev-password"
              minLength={mode === 'signup' ? 8 : undefined}
              type={showPassword ? 'text' : 'password'}
              className={`${field} pr-11`}
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
              placeholder={mode === 'signin' ? 'Enter your password' : 'Create a password'}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              required
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 grid size-11 cursor-pointer place-items-center rounded-lg text-zinc-400 transition-colors hover:text-white"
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
                {showPassword && <path d="M3 3l18 18" />}
              </svg>
            </button>
          </div>
        </div>

        {mode === 'signin' && factorRequired && (
          <div className="grid gap-2">
            {usingBackup ? (
              <label className="grid gap-1.5 text-sm font-medium">
                Backup code
                <input
                  className={field}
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
              className={`${quiet} min-h-11 cursor-pointer justify-self-start`}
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
        <Submit loading={submitting}>{mode === 'signin' ? 'Sign in' : 'Create workspace'}</Submit>
      </form>
      <SwitchMode>
        {mode === 'signin' ? 'New to Signet? ' : 'Already have a workspace? '}
        <Link
          className={quiet}
          scroll={false}
          href={workspaceAuthHref(mode === 'signin' ? 'signup' : 'signin', returnTo)}
        >
          {mode === 'signin' ? 'Create a workspace' : 'Sign in'}
        </Link>
      </SwitchMode>
    </div>
  );
}

export default function ControlLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-80 place-items-center text-sm text-zinc-300" role="status">
          Loading workspace…
        </div>
      }
    >
      <ControlLoginContent />
    </Suspense>
  );
}
