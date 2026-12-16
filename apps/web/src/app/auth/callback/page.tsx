'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authApi } from '$lib/api/auth';
import { setAuth } from '$lib/stores/auth';
import { addToast } from '$lib/components/Toast';

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    document.title = 'Completing Sign In — Signet';
  }, []);

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');
    const provider = (searchParams.get('provider') ?? 'google') as 'google' | 'github';

    let redirectTimer: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    async function completeCallback() {
      if (error) {
        if (!active) return;
        setStatus('error');
        setErrorMessage(
          error === 'access_denied'
            ? 'You denied access to your account.'
            : `Authentication error: ${error}`
        );
        return;
      }

      if (!code || !state) {
        if (!active) return;
        setStatus('error');
        setErrorMessage('Invalid callback parameters.');
        return;
      }

      try {
        const session = await authApi.oidcCallback(provider, code, state);
        if (!active) return;
        setAuth(session.user);
        setStatus('success');
        addToast('Successfully signed in!', 'success');
        redirectTimer = setTimeout(() => router.push('/dashboard'), 1000);
      } catch {
        if (!active) return;
        setStatus('error');
        setErrorMessage('Failed to complete sign-in. Please try again.');
      }
    }

    void completeCallback();

    return () => {
      active = false;
      if (redirectTimer) clearTimeout(redirectTimer);
    };
  }, [router, searchParams]);

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-brand-border bg-brand-surface-card p-8 text-center shadow-2xl">
        {status === 'loading' ? (
          <>
            <div
              className="mx-auto mb-6 size-12 animate-spin rounded-full border-4 border-brand-lime border-r-transparent"
              aria-hidden="true"
            />
            <h2 className="mb-2 font-heading text-xl font-bold text-brand-text-primary">
              Completing sign in…
            </h2>
            <p className="m-0 text-sm text-brand-text-secondary">
              Please wait while we authenticate you.
            </p>
          </>
        ) : status === 'success' ? (
          <>
            <div className="mx-auto mb-6 flex size-16 items-center justify-center rounded-full border-2 border-emerald-500/30 bg-emerald-500/15 text-2xl font-bold text-emerald-300">
              ✓
            </div>
            <h2 className="mb-2 font-heading text-xl font-bold text-brand-text-primary">
              Successfully signed in!
            </h2>
            <p className="m-0 text-sm text-brand-text-secondary">Redirecting to your dashboard…</p>
          </>
        ) : (
          <>
            <div className="mx-auto mb-6 flex size-16 items-center justify-center rounded-full border-2 border-rose-500/30 bg-rose-500/15 text-2xl font-bold text-rose-300">
              ✕
            </div>
            <h2 className="mb-2 font-heading text-xl font-bold text-brand-text-primary">
              Authentication failed
            </h2>
            <p className="mb-6 text-sm text-brand-text-secondary">{errorMessage}</p>
            <Link
              href="/login"
              className="inline-flex min-h-10 shrink-0 action-button items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold no-underline"
            >
              Try Again
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[70vh] items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl border border-brand-border bg-brand-surface-card p-8 text-center shadow-2xl">
            <div
              className="mx-auto mb-6 size-12 animate-spin rounded-full border-4 border-brand-lime border-r-transparent"
              aria-hidden="true"
            />
            <h2 className="mb-2 font-heading text-xl font-bold text-brand-text-primary">
              Completing sign in…
            </h2>
          </div>
        </div>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
