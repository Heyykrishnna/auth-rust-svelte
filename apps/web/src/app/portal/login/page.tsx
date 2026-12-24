'use client';

import { Button } from '$lib/components/Button';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthSplitShell } from '$lib/components/AuthSplitShell';
import { OtpInput } from '$lib/components/OtpInput';
import { PortalActiveSession } from '$lib/components/PortalActiveSession';
import { ApiError } from '$lib/api/client';
import { portalApi, type PortalTransactionContext } from '$lib/api/portal';
import { resolvePortalBrandTheme } from '$lib/portal/state';

function PortalLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const txId = searchParams.get('tx') ?? '';
  const prefillEmail = searchParams.get('email') ?? '';

  const [txContext, setTxContext] = useState<PortalTransactionContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [factorRequired, setFactorRequired] = useState(false);
  const [factorCode, setFactorCode] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [email, setEmail] = useState(prefillEmail);
  const [password, setPassword] = useState('');
  const [switchingAccount, setSwitchingAccount] = useState(false);

  const brand = txContext
    ? resolvePortalBrandTheme(txContext.branding, txContext.application_name)
    : resolvePortalBrandTheme(null, 'Signet');

  useEffect(() => {
    document.title = `Sign in — ${brand.appName}`;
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
        if (!active) return;
        setTxContext(ctx);
        if (prefillEmail) setEmail(prefillEmail);
      } catch (err) {
        if (!active) return;
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load sign-in session.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTransaction();
    return () => {
      active = false;
    };
  }, [txId, prefillEmail]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    if (!txContext) return;
    setErrorMessage('');
    setSubmitting(true);
    try {
      const res = await portalApi.login(txContext.tx_id, {
        csrf_token: txContext.csrf_token,
        email,
        password,
        ...(factorRequired ? { second_factor_code: factorCode.trim() } : {})
      });
      if (res.action === 'consent') {
        router.push(`/portal/consent?tx=${encodeURIComponent(txContext.tx_id)}`);
      } else if (res.redirect_url) {
        window.location.href = res.redirect_url;
      }
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === 'SECOND_FACTOR_REQUIRED' || err.code === 'INVALID_SECOND_FACTOR')
      ) {
        setFactorRequired(true);
        setFactorCode('');
        if (err.code === 'INVALID_SECOND_FACTOR') {
          setErrorMessage(err.message);
        }
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Sign-in failed.');
      }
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
        txContext && !(txContext.active_user && !switchingAccount) ? 'Create an account' : undefined
      }
      topActionHref={
        txContext && !(txContext.active_user && !switchingAccount)
          ? `/portal/sign-up?tx=${encodeURIComponent(txContext.tx_id)}`
          : undefined
      }
    >
      {loading ? (
        <p className="editorial-subtitle">Loading sign-in request...</p>
      ) : !txContext ? (
        <>
          <h1 className="editorial-title">Sign-in link required</h1>
          <div className="editorial-alert" role="alert">
            {errorMessage || 'Invalid sign-in link.'}
          </div>
        </>
      ) : txContext.active_user && !switchingAccount ? (
        <PortalActiveSession
          txContext={txContext}
          appName={brand.appName}
          switchLabel="Use a different account"
          onSwitched={() => setSwitchingAccount(true)}
        />
      ) : (
        <>
          <h1 className="editorial-title">Sign in</h1>
          <p className="editorial-subtitle">Continue to {brand.appName}.</p>

          {errorMessage && (
            <div className="editorial-alert" role="alert">
              {errorMessage}
            </div>
          )}

          <form className="editorial-stack" onSubmit={(e) => void handleLogin(e)}>
            <div className="editorial-field">
              <label className="editorial-label" htmlFor="portal-email">
                Email address *
              </label>
              <input
                id="portal-email"
                type="email"
                className="editorial-input"
                value={email}
                onChange={(e) => setEmail(e.currentTarget.value)}
                required
                autoComplete="email"
                placeholder="e.g. name@company.com"
              />
            </div>

            <div className="editorial-field">
              <label className="editorial-label" htmlFor="portal-password">
                Password *
              </label>
              <div className="editorial-input-wrap">
                <input
                  id="portal-password"
                  type={showPassword ? 'text' : 'password'}
                  className="editorial-input"
                  value={password}
                  onChange={(e) => setPassword(e.currentTarget.value)}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••••••"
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

            {factorRequired && (
              <div className="editorial-field">
                <label className="editorial-label" htmlFor="portal-mfa">
                  Authenticator or backup code *
                </label>
                <OtpInput
                  value={factorCode}
                  onChange={setFactorCode}
                  disabled={submitting}
                  onComplete={setFactorCode}
                />
              </div>
            )}

            <div className="editorial-meta-row">
              <Link href="/portal/logout" className="editorial-quiet-link">
                Manage SSO sessions
              </Link>
              {txContext.social_providers.length > 0 && (
                <span className="editorial-quiet-link">
                  Providers: {txContext.social_providers.join(', ')}
                </span>
              )}
            </div>

            <div className="editorial-actions-footer">
              <Button type="submit" full loading={submitting}>
                Sign in
              </Button>

              <div className="text-center text-sm text-zinc-400">
                Don&apos;t have an account?{' '}
                <Link
                  href={`/portal/sign-up?tx=${encodeURIComponent(txContext.tx_id)}`}
                  className="font-medium text-white hover:underline"
                >
                  Create one
                </Link>
              </div>

              <p className="m-0 text-center text-xs text-brand-text-muted">
                By signing in, you agree to our Terms of Service and Privacy Policy.
              </p>
            </div>
          </form>
        </>
      )}
    </AuthSplitShell>
  );
}

export default function PortalLoginPage() {
  return (
    <Suspense
      fallback={
        <AuthSplitShell brandName="Signet" footerText="Central Identity Provider · OIDC + PKCE">
          <p className="editorial-subtitle">Loading sign-in request...</p>
        </AuthSplitShell>
      }
    >
      <PortalLoginContent />
    </Suspense>
  );
}
