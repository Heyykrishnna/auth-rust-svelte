'use client';

import { Button } from '$lib/components/Button';
import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { OtpInput, type OtpInputHandle } from '$lib/components/OtpInput';
import { AuthSplitShell } from '$lib/components/AuthSplitShell';
import { PortalActiveSession } from '$lib/components/PortalActiveSession';
import { portalApi, type PortalTransactionContext } from '$lib/api/portal';
import { isGlobalEmailCollisionError, resolvePortalBrandTheme } from '$lib/portal/state';

function PortalSignUpContent() {
  const searchParams = useSearchParams();
  const txId = searchParams.get('tx') ?? '';

  const [txContext, setTxContext] = useState<PortalTransactionContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [errorMessage, setErrorMessage] = useState('');
  const [emailCollision, setEmailCollision] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const otpInputRef = useRef<OtpInputHandle | null>(null);

  const brand = txContext
    ? resolvePortalBrandTheme(txContext.branding, txContext.application_name)
    : resolvePortalBrandTheme(null, 'Signet');

  useEffect(() => {
    document.title = `Create Account — ${brand.appName}`;
  }, [brand.appName]);

  useEffect(() => {
    let active = true;

    async function loadTransaction() {
      setTxContext(null);
      if (!txId) {
        if (!active) return;
        setErrorMessage('Open the connected application and start sign-in there.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setErrorMessage('');
      try {
        const ctx = await portalApi.getTransaction(txId);
        if (active) setTxContext(ctx);
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to load registration session.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTransaction();
    return () => {
      active = false;
    };
  }, [txId]);

  async function handleSignUp(e: FormEvent) {
    e.preventDefault();
    if (!txContext || submitting) return;
    setErrorMessage('');
    setEmailCollision(false);
    setSubmitting(true);
    try {
      await portalApi.signUp(txContext.tx_id, {
        csrf_token: txContext.csrf_token,
        display_name: displayName,
        email,
        password
      });
      setOtpCode('');
      setStep('otp');
      requestAnimationFrame(() => otpInputRef.current?.focus());
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      setErrorMessage(msg);
      setEmailCollision(isGlobalEmailCollisionError(msg));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    if (!txContext || submitting) return;
    setErrorMessage('');
    setSubmitting(true);
    try {
      const res = await portalApi.verifySignUp(txContext.tx_id, {
        csrf_token: txContext.csrf_token,
        email,
        code: otpCode
      });
      if (res.redirect_url) {
        window.location.href = res.redirect_url;
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitShell
      brandName={brand.appName}
      logoUrl={brand.logoUrl}
      footerText="Central Identity Provider · OIDC + PKCE"
      topActionLabel={
        txContext && !(txContext.active_user && !switchingAccount) ? 'Sign in' : undefined
      }
      topActionHref={
        txContext && !(txContext.active_user && !switchingAccount)
          ? `/portal/login?tx=${encodeURIComponent(txContext.tx_id)}`
          : undefined
      }
    >
      {loading ? (
        <p className="editorial-subtitle">Loading registration session...</p>
      ) : !txContext ? (
        <>
          <h1 className="editorial-title">Signup link required</h1>
          <div className="editorial-alert" role="alert">
            {errorMessage || 'Invalid registration link.'}
          </div>
        </>
      ) : txContext.active_user && !switchingAccount ? (
        <PortalActiveSession
          txContext={txContext}
          appName={brand.appName}
          switchLabel="Create a different account"
          onSwitched={() => setSwitchingAccount(true)}
        />
      ) : (
        <>
          <h1 className="editorial-title">{step === 'form' ? 'Create Account' : 'Verify Email'}</h1>
          <p className="editorial-subtitle">
            {step === 'form'
              ? `Register once to access ${brand.appName} and connected applications.`
              : `Enter the 6-digit verification code sent to ${email}.`}
          </p>

          {errorMessage && (
            <div className="editorial-alert" role="alert">
              <div>{errorMessage}</div>
              {emailCollision && (
                <Link
                  className="mt-2 inline-block text-white underline"
                  href={`/portal/login?tx=${encodeURIComponent(txContext.tx_id)}&email=${encodeURIComponent(email)}`}
                >
                  Sign in with your existing account
                </Link>
              )}
            </div>
          )}

          {step === 'form' ? (
            <form className="editorial-stack" onSubmit={(e) => void handleSignUp(e)}>
              <div className="editorial-field">
                <label className="editorial-label" htmlFor="ps-name">
                  Full name *
                </label>
                <input
                  id="ps-name"
                  type="text"
                  className="editorial-input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.currentTarget.value)}
                  required
                  placeholder="Alice Carter"
                />
              </div>

              <div className="editorial-field">
                <label className="editorial-label" htmlFor="ps-email">
                  Email address *
                </label>
                <input
                  id="ps-email"
                  type="email"
                  className="editorial-input"
                  value={email}
                  onChange={(e) => setEmail(e.currentTarget.value)}
                  required
                  autoComplete="email"
                  placeholder="e.g. alice@company.com"
                />
              </div>

              <div className="editorial-field">
                <label className="editorial-label" htmlFor="ps-password">
                  Password *
                </label>
                <input
                  id="ps-password"
                  type="password"
                  className="editorial-input"
                  value={password}
                  onChange={(e) => setPassword(e.currentTarget.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="••••••••••••"
                />
              </div>

              <p className="m-0 -mt-1 text-xs text-brand-text-muted">
                Password must be at least 8 characters, including a number and a special character.
              </p>

              <div className="editorial-actions-footer">
                <Button type="submit" full loading={submitting}>
                  Create account
                </Button>

                <div className="text-center text-sm text-zinc-400">
                  Already have an account?{' '}
                  <Link
                    href={`/portal/login?tx=${encodeURIComponent(txContext.tx_id)}`}
                    className="font-medium text-white hover:underline"
                  >
                    Sign In
                  </Link>
                </div>

                <p className="m-0 text-center text-xs text-brand-text-muted">
                  By creating an account, you agree to our Terms of Service and Privacy Policy.
                </p>
              </div>
            </form>
          ) : (
            <form className="editorial-stack" onSubmit={(e) => void handleVerifyOtp(e)}>
              <OtpInput
                ref={otpInputRef}
                value={otpCode}
                onChange={setOtpCode}
                disabled={submitting}
                invalid={Boolean(errorMessage)}
              />

              <div className="editorial-actions-footer">
                <button
                  type="button"
                  className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                  onClick={() => {
                    setStep('form');
                    setErrorMessage('');
                  }}
                >
                  Back to details
                </button>
                <Button type="submit" loading={submitting}>
                  Verify
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </AuthSplitShell>
  );
}

export default function PortalSignUpPage() {
  return (
    <Suspense
      fallback={
        <AuthSplitShell brandName="Signet" footerText="Central Identity Provider · OIDC + PKCE">
          <p className="editorial-subtitle">Loading registration session...</p>
        </AuthSplitShell>
      }
    >
      <PortalSignUpContent />
    </Suspense>
  );
}
