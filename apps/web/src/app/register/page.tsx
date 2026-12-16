'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AuthSplitShell } from '$lib/components/AuthSplitShell';
import { OtpInput, type OtpInputHandle } from '$lib/components/OtpInput';
import { authApi } from '$lib/api/auth';
import { setAuth, useResolvedAuth } from '$lib/stores/auth';
import { addToast } from '$lib/components/Toast';
import { ApiError } from '$lib/api/client';

export default function RegisterPage() {
  const router = useRouter();
  const authState = useResolvedAuth();

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [otpCode, setOtpCode] = useState('');
  const otpInputRef = useRef<OtpInputHandle | null>(null);
  const [resendCooldown, setResendCooldown] = useState(60);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    document.title = `${step === 'form' ? 'Create Account' : 'Verify Email'} — Signet`;
  }, [step]);

  useEffect(() => {
    if (authState.initialized && authState.isAuthenticated) {
      router.replace('/dashboard');
    }
  }, [authState.initialized, authState.isAuthenticated, router]);

  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, []);

  function startResendTimer() {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    setResendCooldown(60);
    timerIntervalRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          if (timerIntervalRef.current) {
            clearInterval(timerIntervalRef.current);
            timerIntervalRef.current = null;
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  function focusOtpSoon() {
    requestAnimationFrame(() => otpInputRef.current?.focus());
  }

  function validate(): boolean {
    const nextErrors: Record<string, string> = {};
    if (!displayName.trim()) nextErrors.displayName = 'Display name is required';
    else if (displayName.trim().length < 2) nextErrors.displayName = 'Minimum 2 characters';

    if (!email.trim()) nextErrors.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = 'Invalid email address';

    if (!password) nextErrors.password = 'Password is required';
    else if (password.length < 8) nextErrors.password = 'Minimum 8 characters';
    else if (!/[A-Z]/.test(password)) nextErrors.password = 'Include at least one uppercase letter';
    else if (!/[0-9]/.test(password)) nextErrors.password = 'Include at least one number';

    if (password !== confirmPassword) nextErrors.confirmPassword = 'Passwords do not match';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleInitiateRegister(e: FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setErrors({});
    try {
      await authApi.register({
        email: email.trim().toLowerCase(),
        password,
        display_name: displayName.trim()
      });
      setOtpCode('');
      setStep('otp');
      startResendTimer();
      focusOtpSoon();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setErrors({ email: 'An account with this email already exists' });
        } else {
          setErrors({ form: err.message });
        }
      } else {
        setErrors({ form: 'An unexpected error occurred. Please try again.' });
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(code = otpCode) {
    if (verifyLoading || resending) return;
    if (code.length !== 6) {
      setErrors({ otp: 'Enter all 6 verification digits' });
      return;
    }

    setVerifyLoading(true);
    setErrors({});
    let hadError = false;
    try {
      const session = await authApi.verifyRegisterOtp({
        email: email.trim().toLowerCase(),
        code
      });
      setAuth(session.user);
      addToast('Account verified and created', 'success');
      router.push('/dashboard');
    } catch (err) {
      hadError = true;
      setErrors({
        otp: err instanceof ApiError ? err.message : 'Verification failed'
      });
    } finally {
      setVerifyLoading(false);
      if (hadError) focusOtpSoon();
    }
  }

  async function handleResendOtp() {
    if (resendCooldown > 0 || resending || verifyLoading) return;
    setResending(true);
    setErrors({});
    try {
      await authApi.resendRegisterOtp({ email: email.trim().toLowerCase() });
      addToast('Verification code resent', 'info');
      setOtpCode('');
      startResendTimer();
    } catch (err) {
      setErrors({
        otp: err instanceof ApiError ? err.message : 'Failed to resend code'
      });
    } finally {
      setResending(false);
      focusOtpSoon();
    }
  }

  return (
    <AuthSplitShell brandName="Signet" topActionLabel="Sign in" topActionHref="/login">
      {step === 'form' ? (
        <>
          <h1 className="editorial-title">Create your account</h1>
          <p className="editorial-subtitle">Register a central identity with email verification.</p>

          {errors.form && (
            <div className="editorial-alert" role="alert">
              {errors.form}
            </div>
          )}

          <form
            className="editorial-stack"
            onSubmit={(e) => void handleInitiateRegister(e)}
            noValidate
          >
            <div className="editorial-field">
              <label className="editorial-label" htmlFor="reg-name">
                Full name *
              </label>
              <input
                id="reg-name"
                type="text"
                className={`editorial-input ${errors.displayName ? 'has-error' : ''}`}
                value={displayName}
                onChange={(e) => setDisplayName(e.currentTarget.value)}
                placeholder="Andrew Thomas"
                autoComplete="name"
                required
              />
              {errors.displayName && (
                <span className="editorial-field-error" role="alert">
                  {errors.displayName}
                </span>
              )}
            </div>

            <div className="editorial-field">
              <label className="editorial-label" htmlFor="reg-email">
                Email address *
              </label>
              <input
                id="reg-email"
                type="email"
                className={`editorial-input ${errors.email ? 'has-error' : ''}`}
                value={email}
                onChange={(e) => setEmail(e.currentTarget.value)}
                placeholder="e.g. andrew@example.com"
                autoComplete="email"
                required
              />
              {errors.email && (
                <span className="editorial-field-error" role="alert">
                  {errors.email}
                </span>
              )}
            </div>

            <div className="editorial-grid-2">
              <div className="editorial-field">
                <label className="editorial-label" htmlFor="reg-password">
                  Password
                </label>
                <div className="editorial-input-wrap">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    className={`editorial-input ${errors.password ? 'has-error' : ''}`}
                    value={password}
                    onChange={(e) => setPassword(e.currentTarget.value)}
                    placeholder="••••••••••••"
                    autoComplete="new-password"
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
                {errors.password && (
                  <span className="editorial-field-error" role="alert">
                    {errors.password}
                  </span>
                )}
              </div>

              <div className="editorial-field">
                <label className="editorial-label" htmlFor="reg-confirm">
                  Confirm password
                </label>
                <div className="editorial-input-wrap">
                  <input
                    id="reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    className={`editorial-input ${errors.confirmPassword ? 'has-error' : ''}`}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.currentTarget.value)}
                    placeholder="••••••••••••"
                    autoComplete="new-password"
                    required
                  />
                </div>
                {errors.confirmPassword && (
                  <span className="editorial-field-error" role="alert">
                    {errors.confirmPassword}
                  </span>
                )}
              </div>
            </div>

            <p className="m-0 -mt-1 text-xs text-zinc-500">
              Password must be at least 8 characters, including a number and a special character.
            </p>

            <div className="editorial-actions-footer">
              <button
                type="submit"
                className="inline-flex min-h-11 w-full shrink-0 action-button cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
                disabled={loading}
              >
                {loading ? '...' : 'Create account'}
              </button>

              <div className="text-center text-sm text-zinc-400">
                Already have an account?{' '}
                <Link href="/login" className="font-medium text-white hover:underline">
                  Sign In
                </Link>
              </div>

              <p className="m-0 text-center text-xs text-zinc-500">
                By creating an account, you agree to our Terms of Service and Privacy Policy.
              </p>
            </div>
          </form>
        </>
      ) : (
        <>
          <h1 className="editorial-title">Verify Email</h1>
          <p className="editorial-subtitle">Enter the 6-digit code sent to {email}</p>

          {errors.otp && (
            <div className="editorial-alert" role="alert">
              {errors.otp}
            </div>
          )}

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleVerifyOtp();
            }}
            noValidate
          >
            <OtpInput
              ref={otpInputRef}
              value={otpCode}
              onChange={setOtpCode}
              disabled={verifyLoading || resending}
              invalid={Boolean(errors.otp)}
              onComplete={(code) => void handleVerifyOtp(code)}
            />

            <div className="editorial-actions-footer">
              <div className="flex flex-col gap-1.5">
                {resendCooldown > 0 ? (
                  <span className="font-mono text-xs text-zinc-400">
                    Resend in 0:{resendCooldown < 10 ? '0' : ''}
                    {resendCooldown}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                    onClick={() => void handleResendOtp()}
                    disabled={resending}
                  >
                    {resending ? 'Sending...' : 'Resend code'}
                  </button>
                )}
                <button
                  type="button"
                  className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                  onClick={() => {
                    setStep('form');
                    setErrors({});
                    setOtpCode('');
                  }}
                >
                  Edit details
                </button>
              </div>

              <button
                type="submit"
                className="inline-flex min-h-10 shrink-0 action-button items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
                disabled={verifyLoading || resending}
              >
                {verifyLoading ? '...' : 'VERIFY'}
              </button>
            </div>
          </form>
        </>
      )}
    </AuthSplitShell>
  );
}
