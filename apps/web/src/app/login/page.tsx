'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SelectionRow } from '$lib/components/SelectionRow';
import { AuthSplitShell } from '$lib/components/AuthSplitShell';
import { OtpInput } from '$lib/components/OtpInput';
import { authApi } from '$lib/api/auth';
import { setAuth, useResolvedAuth } from '$lib/stores/auth';
import { addToast } from '$lib/components/Toast';
import { ApiError } from '$lib/api/client';

export default function LoginPage() {
  const router = useRouter();
  const authState = useResolvedAuth();

  useEffect(() => {
    document.title = 'Sign In — Signet';
  }, []);

  useEffect(() => {
    if (authState.initialized && authState.isAuthenticated) {
      router.replace('/dashboard');
    }
  }, [authState.initialized, authState.isAuthenticated, router]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [factorRequired, setFactorRequired] = useState(false);
  const [usingBackup, setUsingBackup] = useState(false);
  const [factorCode, setFactorCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  function validate(): boolean {
    const nextErrors: { email?: string; password?: string; form?: string } = {};
    if (!email.trim()) nextErrors.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = 'Invalid email address';
    if (!password) nextErrors.password = 'Password is required';
    else if (password.length < 8) nextErrors.password = 'Minimum 8 characters';
    if (factorRequired && !factorCode.trim()) {
      nextErrors.form = 'Enter your authenticator or backup code to continue';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const session = await authApi.login({
        email: email.trim(),
        password,
        ...(factorRequired ? { second_factor_code: factorCode.trim() } : {})
      });
      setAuth(session.user);
      addToast('Signed in successfully', 'success');
      router.push('/dashboard');
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === 'SECOND_FACTOR_REQUIRED' || err.code === 'INVALID_SECOND_FACTOR')
      ) {
        setFactorRequired(true);
        setFactorCode('');
        if (err.code === 'INVALID_SECOND_FACTOR') {
          setErrors({ form: err.message });
        }
      } else if (err instanceof ApiError) {
        setErrors({
          form: err.status === 401 ? 'Invalid email or password' : err.message
        });
      } else {
        setErrors({ form: 'An unexpected error occurred. Please try again.' });
      }
    } finally {
      setLoading(false);
    }
  }

  async function loginWithOidc(provider: 'google' | 'github') {
    try {
      const { authorization_url } = await authApi.getOidcUrl(provider);
      window.location.href = authorization_url;
    } catch {
      addToast('Failed to initiate OAuth sign-in', 'error');
    }
  }

  return (
    <AuthSplitShell brandName="Signet" topActionLabel="Create an account" topActionHref="/register">
      <h1 className="editorial-title">Login</h1>
      <p className="editorial-subtitle">
        Authenticate with your credentials or connected provider.
      </p>

      {errors.form && (
        <div className="editorial-alert" role="alert">
          {errors.form}
        </div>
      )}

      <form className="editorial-stack" onSubmit={(e) => void handleLogin(e)} noValidate>
        <div className="editorial-field">
          <label className="editorial-label" htmlFor="login-email">
            Email address *
          </label>
          <div className="editorial-input-wrap">
            <input
              id="login-email"
              type="email"
              className={`editorial-input ${errors.email ? 'has-error' : ''}`}
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
              placeholder="e.g. andrew@example.com"
              autoComplete="email"
              required
            />
          </div>
          {errors.email && (
            <span className="editorial-field-error" role="alert">
              {errors.email}
            </span>
          )}
        </div>

        <div className="editorial-field">
          <label className="editorial-label" htmlFor="login-password">
            Password *
          </label>
          <div className="editorial-input-wrap">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              className={`editorial-input ${errors.password ? 'has-error' : ''}`}
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
              placeholder="••••••••••••"
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="absolute top-1/2 right-1.5 inline-grid size-8 shrink-0 -translate-y-1/2 action-button place-items-center rounded-md"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden="true"
                >
                  <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20C7 20 2.73 16.11 1 12c.74-1.76 1.94-3.36 3.47-4.66" />
                  <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c5 0 9.27 3.89 11 8a11.05 11.05 0 0 1-2.16 3.19" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              ) : (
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
              )}
            </button>
          </div>
          {errors.password && (
            <span className="editorial-field-error" role="alert">
              {errors.password}
            </span>
          )}
        </div>

        {factorRequired && (
          <div className="editorial-field">
            <label className="editorial-label" htmlFor="login-mfa">
              {usingBackup ? 'Backup recovery code *' : 'Authenticator code *'}
            </label>
            {usingBackup ? (
              <input
                id="login-mfa"
                type="text"
                className="editorial-input font-mono"
                value={factorCode}
                onChange={(e) => setFactorCode(e.currentTarget.value)}
                placeholder="XXXX-XXXX"
                autoComplete="one-time-code"
                required
              />
            ) : (
              <OtpInput
                value={factorCode}
                onChange={setFactorCode}
                disabled={loading}
                onComplete={setFactorCode}
              />
            )}
            <button
              type="button"
              className="cursor-pointer border-0 bg-transparent p-0 text-left text-xs text-zinc-400 hover:text-white"
              onClick={() => {
                setUsingBackup(!usingBackup);
                setFactorCode('');
              }}
            >
              {usingBackup
                ? 'Use 6-digit authenticator code instead'
                : 'Use a single-use backup code instead'}
            </button>
          </div>
        )}

        <div className="editorial-meta-row">
          <SelectionRow label="Remember me" checked={rememberMe} onChange={setRememberMe} />
          <Link href="/control/login" className="editorial-quiet-link">
            Developer Console
          </Link>
        </div>

        <div className="editorial-actions-footer">
          <button
            type="submit"
            className="inline-flex min-h-11 w-full shrink-0 action-button cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
            disabled={loading}
          >
            {loading ? '...' : 'Sign in'}
          </button>

          <div className="editorial-oauth-group flex w-full items-center gap-2">
            <button
              type="button"
              className="inline-flex min-h-9 flex-1 shrink-0 action-button items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold"
              onClick={() => void loginWithOidc('google')}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.49a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.5zM12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10.21 10.21 0 0 0 12 22zM6.28 13.74A6.13 6.13 0 0 1 5.96 12c0-.6.11-1.19.32-1.74V7.62H2.87A10.21 10.21 0 0 0 1.8 12c0 1.65.4 3.21 1.07 4.38l3.41-2.64zM12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.75 2 12 2A10.21 10.21 0 0 0 2.87 7.62l3.41 2.64c.81-2.41 3.06-4.21 5.72-4.21z" />
              </svg>
              Google
            </button>
            <button
              type="button"
              className="inline-flex min-h-9 flex-1 shrink-0 action-button items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold"
              onClick={() => void loginWithOidc('github')}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M12 2C6.48 2 2 6.48 2 12.02c0 4.42 2.87 8.18 6.84 9.5.5.09.68-.22.68-.48 0-.24-.01-.87-.01-1.7-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03a9.56 9.56 0 0 1 5 0c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.7-4.57 4.94.36.31.68.92.68 1.86 0 1.34-.01 2.42-.01 2.75 0 .27.18.58.69.48A10.02 10.02 0 0 0 22 12.02C22 6.48 17.52 2 12 2z" />
              </svg>
              GitHub
            </button>
          </div>

          <div className="text-center text-sm text-zinc-400">
            Don&apos;t have an account?{' '}
            <Link href="/register" className="font-medium text-white hover:underline">
              Sign Up
            </Link>
          </div>

          <p className="m-0 text-center text-xs text-zinc-500">
            By signing in, you agree to our Terms of Service and Privacy Policy.
          </p>
        </div>
      </form>
    </AuthSplitShell>
  );
}
