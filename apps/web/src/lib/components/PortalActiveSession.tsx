'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { portalApi, type PortalTransactionContext } from '$lib/api/portal';
import { Button } from '$lib/components/Button';

interface PortalActiveSessionProps {
  txContext: PortalTransactionContext;
  appName: string;
  switchLabel: string;
  onSwitched: () => void;
}

export function PortalActiveSession({
  txContext,
  appName,
  switchLabel,
  onSwitched
}: PortalActiveSessionProps) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const activeUser = txContext.active_user;

  if (!activeUser) return null;

  const accountLabel = activeUser.display_name || activeUser.email;

  async function handleContinue() {
    if (submitting) return;
    if (txContext.requires_consent) {
      router.push(`/portal/consent?tx=${encodeURIComponent(txContext.tx_id)}`);
      return;
    }
    setErrorMessage('');
    setSubmitting(true);
    try {
      const res = await portalApi.submitConsent(txContext.tx_id, {
        csrf_token: txContext.csrf_token,
        approved: true
      });
      if (res.redirect_url) {
        window.location.href = res.redirect_url;
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to continue session.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSwitch() {
    if (submitting) return;
    setErrorMessage('');
    setSubmitting(true);
    try {
      await portalApi.logout({ global: false });
      onSwitched();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to switch accounts.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1 className="editorial-title">Already signed in</h1>
      <p className="editorial-subtitle">
        Continue to {appName} as <span className="font-medium text-white">{accountLabel}</span> (
        {activeUser.email}).
      </p>

      {errorMessage && (
        <div className="editorial-alert" role="alert">
          {errorMessage}
        </div>
      )}

      <div className="editorial-stack">
        <Button type="button" full loading={submitting} onClick={() => void handleContinue()}>
          Continue as {accountLabel}
        </Button>
        <Button
          type="button"
          variant="secondary"
          full
          disabled={submitting}
          onClick={() => void handleSwitch()}
        >
          {switchLabel}
        </Button>
      </div>
    </>
  );
}
