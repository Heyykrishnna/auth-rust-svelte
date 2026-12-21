'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AccessRequest } from '$lib/components/AccessRequest';
import { AuthSplitShell } from '$lib/components/AuthSplitShell';
import { portalApi, type PortalTransactionContext } from '$lib/api/portal';
import { describeOidcScopes, resolvePortalBrandTheme } from '$lib/portal/state';

function PortalConsentContent() {
  const searchParams = useSearchParams();
  const txId = searchParams.get('tx') ?? '';

  const [txContext, setTxContext] = useState<PortalTransactionContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const brand = txContext
    ? resolvePortalBrandTheme(txContext.branding, txContext.application_name)
    : resolvePortalBrandTheme(null, 'Application');
  const scopeDescriptions = txContext ? describeOidcScopes(txContext.scopes) : [];

  useEffect(() => {
    document.title = `Authorize ${brand.appName}`;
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
          setErrorMessage(err instanceof Error ? err.message : 'Unable to load consent request.');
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

  async function decide(approved: boolean) {
    if (!txContext || submitting) return;
    setErrorMessage('');
    setSubmitting(true);
    try {
      const res = await portalApi.submitConsent(txContext.tx_id, {
        csrf_token: txContext.csrf_token,
        approved
      });
      if (res.redirect_url) {
        window.location.href = res.redirect_url;
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to complete consent.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitShell
      brandName={brand.appName}
      logoUrl={brand.logoUrl}
      footerText="Central Identity Provider · Application Authorization"
      topActionLabel={txContext ? 'Switch account' : undefined}
      topActionHref={
        txContext ? `/portal/login?tx=${encodeURIComponent(txContext.tx_id)}` : undefined
      }
    >
      {loading ? (
        <p className="editorial-subtitle">Loading requested permissions...</p>
      ) : !txContext ? (
        <>
          <h1 className="editorial-title">Authorize</h1>
          <div className="editorial-alert" role="alert">
            {errorMessage || 'Invalid consent link.'}
          </div>
        </>
      ) : (
        <>
          <h1 className="editorial-title">Review access</h1>
          <p className="editorial-subtitle">
            Review what this application can access before continuing.
          </p>

          {errorMessage && (
            <div className="editorial-alert" role="alert">
              {errorMessage}
            </div>
          )}

          <AccessRequest
            application={brand.appName}
            account={txContext.active_user?.email}
            scopes={scopeDescriptions}
            pending={submitting}
            onDecision={(approved) => void decide(approved)}
          />
        </>
      )}
    </AuthSplitShell>
  );
}

export default function PortalConsentPage() {
  return (
    <Suspense
      fallback={
        <AuthSplitShell
          brandName="Application"
          footerText="Central Identity Provider · Application Authorization"
        >
          <p className="editorial-subtitle">Loading requested permissions...</p>
        </AuthSplitShell>
      }
    >
      <PortalConsentContent />
    </Suspense>
  );
}
