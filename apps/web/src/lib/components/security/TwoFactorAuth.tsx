'use client';

import { useState, type FormEvent } from 'react';
import { ApiError } from '$lib/api/client';
import { securityApi } from '$lib/api/security';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { Card } from '$lib/components/Card';
import { CopyButton } from '$lib/components/CopyButton';
import { OtpInput } from '$lib/components/OtpInput';
import { addToast } from '$lib/components/Toast';
import { StepUpModal } from './StepUpModal';

interface TwoFactorAuthProps {
  mfaEnabled: boolean;
  onStatusChange?: (enabled: boolean) => void;
}

function formatSecret(secret: string): string {
  return secret.match(/.{1,4}/g)?.join(' ') || secret;
}

export function TwoFactorAuth({ mfaEnabled = false, onStatusChange }: TwoFactorAuthProps) {
  const [enrolling, setEnrolling] = useState(false);
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [enrollSecret, setEnrollSecret] = useState('');
  const [enrollQrUri, setEnrollQrUri] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [enrollError, setEnrollError] = useState('');
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [disabling, setDisabling] = useState(false);

  async function startEnrollment() {
    setEnrollError('');
    setEnrollLoading(true);
    try {
      const res = await securityApi.enrollTotp();
      setEnrollSecret(res.secret);
      setEnrollQrUri(res.qr_uri);
      setVerifyCode('');
      setEnrolling(true);
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to initialize two-factor enrollment', 'error');
      }
    } finally {
      setEnrollLoading(false);
    }
  }

  async function handleConfirmEnrollment(e: FormEvent) {
    e.preventDefault();
    if (verifyCode.length !== 6) {
      setEnrollError('Please enter all 6 digits of your authenticator code.');
      return;
    }

    setEnrollError('');
    setVerifying(true);
    try {
      await securityApi.confirmTotp({ code: verifyCode });
      addToast('Two-Factor Authentication is now active', 'success');
      setEnrolling(false);
      onStatusChange?.(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setEnrollError(err.message);
      } else {
        setEnrollError('Verification failed. Check the code and try again.');
      }
    } finally {
      setVerifying(false);
    }
  }

  async function handleStepUpSuccess(token: string) {
    setStepUpOpen(false);
    setDisabling(true);
    try {
      await securityApi.disableTotp(token);
      addToast('Two-Factor Authentication has been disabled', 'success');
      onStatusChange?.(false);
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to disable Two-Factor Authentication', 'error');
      }
    } finally {
      setDisabling(false);
    }
  }

  return (
    <>
      <Card
        title="Two-Factor Authentication (2FA)"
        subtitle="Protect your account with RFC 6238 time-based one-time passwords (TOTP)"
      >
        <div className="flex flex-col gap-6">
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-brand-border bg-brand-surface-card p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3 sm:items-center">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-brand-lime">
                <svg
                  className="size-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-brand-text-primary">
                    Authenticator App
                  </span>
                  {mfaEnabled ? (
                    <Badge variant="success" size="sm" dot>
                      Enrolled &amp; Active
                    </Badge>
                  ) : (
                    <Badge variant="warning" size="sm">
                      Not Configured
                    </Badge>
                  )}
                </div>
                <span className="text-xs text-brand-text-secondary">
                  Compatible with Google Authenticator, 1Password, Bitwarden, and Apple Keychain.
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {mfaEnabled ? (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setStepUpOpen(true)}
                  loading={disabling}
                  disabled={disabling}
                >
                  Disable 2FA
                </Button>
              ) : !enrolling ? (
                <Button
                  size="sm"
                  onClick={() => void startEnrollment()}
                  loading={enrollLoading}
                  disabled={enrollLoading}
                >
                  Setup Authenticator
                </Button>
              ) : null}
            </div>
          </div>

          {enrolling ? (
            <div className="flex flex-col gap-5 rounded-xl border border-brand-lime/30 bg-brand-surface-raised p-5">
              <div className="flex items-center justify-between">
                <h4 className="m-0 text-sm font-semibold text-brand-text-primary">
                  Setup Authenticator Application
                </h4>
                <button
                  type="button"
                  onClick={() => setEnrolling(false)}
                  className="cursor-pointer border-0 bg-transparent text-xs text-brand-text-muted hover:text-brand-text-primary"
                >
                  Cancel
                </button>
              </div>

              {enrollError ? (
                <div
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"
                  role="alert"
                >
                  {enrollError}
                </div>
              ) : null}

              <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-2">
                <div className="flex flex-col gap-3">
                  <span className="text-xs font-medium text-brand-text-secondary">
                    1. Scan the QR code or enter this manual secret in your authenticator app:
                  </span>
                  <div className="flex items-center gap-2 rounded-lg border border-brand-border bg-brand-surface-input p-3">
                    <span className="flex-1 font-mono text-sm font-bold tracking-wider break-all text-brand-lime select-all">
                      {formatSecret(enrollSecret)}
                    </span>
                    <CopyButton value={enrollSecret} label="Copy secret key" />
                  </div>
                  <a
                    href={enrollQrUri}
                    className="inline-flex items-center gap-1 text-xs text-brand-lime hover:underline"
                  >
                    Open directly in authenticator app →
                  </a>
                </div>

                <form
                  onSubmit={(e) => void handleConfirmEnrollment(e)}
                  className="flex flex-col gap-4"
                >
                  <span className="text-xs font-medium text-brand-text-secondary">
                    2. Enter the 6-digit code shown in your app to activate:
                  </span>
                  <div className="flex justify-center py-2">
                    <OtpInput
                      value={verifyCode}
                      onChange={setVerifyCode}
                      disabled={verifying}
                      onComplete={setVerifyCode}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="submit"
                      size="sm"
                      loading={verifying}
                      disabled={verifyCode.length !== 6 || verifying}
                    >
                      Verify &amp; Activate
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          ) : null}
        </div>
      </Card>

      <StepUpModal
        open={stepUpOpen}
        title="Step-Up: Disable Two-Factor"
        description="To disable two-factor authentication, verify your password or authenticator code."
        onSuccess={(token) => void handleStepUpSuccess(token)}
        onCancel={() => setStepUpOpen(false)}
      />
    </>
  );
}
