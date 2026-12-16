'use client';

import { useState } from 'react';
import { ApiError } from '$lib/api/client';
import { securityApi } from '$lib/api/security';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { Card } from '$lib/components/Card';
import { addToast } from '$lib/components/Toast';
import { StepUpModal } from './StepUpModal';

interface BackupCodesProps {
  remainingCount: number;
  onUpdated?: () => void;
}

export function BackupCodes({ remainingCount = 0, onUpdated }: BackupCodesProps) {
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [revealedCodes, setRevealedCodes] = useState<string[]>([]);
  const [showCodes, setShowCodes] = useState(false);

  async function handleStepUpSuccess(token: string) {
    setStepUpOpen(false);
    setGenerating(true);
    try {
      const res = await securityApi.generateBackupCodes(token);
      setRevealedCodes(res.codes);
      setShowCodes(true);
      addToast('New backup recovery codes generated', 'success');
      onUpdated?.();
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to generate backup codes', 'error');
      }
    } finally {
      setGenerating(false);
    }
  }

  async function copyAllCodes() {
    if (revealedCodes.length === 0) return;
    const text = `Signet Emergency Backup Codes:\n\n${revealedCodes.join('\n')}\n\nKeep these codes in a safe, offline location. Each code can only be used once.`;
    try {
      await navigator.clipboard.writeText(text);
      addToast('Backup codes copied to clipboard', 'success');
    } catch {
      addToast('Failed to copy codes', 'error');
    }
  }

  function downloadCodes() {
    if (revealedCodes.length === 0) return;
    const text = `Signet Emergency Backup Codes\nGenerated: ${new Date().toISOString()}\n\n${revealedCodes.join('\n')}\n\nEach code can be used once as a two-factor fallback.`;
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'signet-backup-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
    addToast('Downloaded signet-backup-codes.txt', 'success');
  }

  return (
    <>
      <Card
        title="Backup Recovery Codes"
        subtitle="Single-use emergency codes to access your account if your authenticator device is lost"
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
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <line x1="7" y1="8" x2="17" y2="8" />
                  <line x1="7" y1="12" x2="17" y2="12" />
                  <line x1="7" y1="16" x2="13" y2="16" />
                </svg>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-brand-text-primary">
                    Emergency Codes
                  </span>
                  {remainingCount > 3 ? (
                    <Badge variant="success" size="sm">
                      {remainingCount} Active
                    </Badge>
                  ) : remainingCount > 0 ? (
                    <Badge variant="warning" size="sm">
                      {remainingCount} Left
                    </Badge>
                  ) : (
                    <Badge variant="danger" size="sm">
                      Exhausted
                    </Badge>
                  )}
                </div>
                <span className="text-xs text-brand-text-secondary">
                  Store these codes in a password manager or printed safe. Each code can be used
                  once.
                </span>
              </div>
            </div>

            <div>
              <Button
                size="sm"
                onClick={() => setStepUpOpen(true)}
                loading={generating}
                disabled={generating}
              >
                {remainingCount > 0 ? 'Regenerate Codes' : 'Generate Codes'}
              </Button>
            </div>
          </div>

          {showCodes && revealedCodes.length > 0 ? (
            <div className="flex flex-col gap-4 rounded-xl border border-brand-lime/30 bg-brand-surface-raised p-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h4 className="m-0 text-sm font-semibold text-brand-text-primary">
                    Your Single-Use Backup Codes
                  </h4>
                  <span className="text-xs text-amber-300/90">
                    Save these now. Once you leave this page, you cannot view them again without
                    re-authenticating.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyAllCodes()}
                    className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-brand-text-secondary transition-colors hover:bg-white/10 hover:text-brand-text-primary"
                  >
                    Copy All
                  </button>
                  <button
                    type="button"
                    onClick={downloadCodes}
                    className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-brand-text-secondary transition-colors hover:bg-white/10 hover:text-brand-text-primary"
                  >
                    Download .txt
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCodes(false)}
                    className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-brand-text-secondary transition-colors hover:bg-white/10 hover:text-brand-text-primary"
                  >
                    Hide
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-brand-border bg-brand-surface-input p-4 sm:grid-cols-5">
                {revealedCodes.map((code) => (
                  <div
                    key={code}
                    className="rounded border border-white/5 bg-white/5 px-3 py-2 text-center font-mono text-xs font-bold tracking-wider text-brand-lime select-all"
                  >
                    {code}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </Card>

      <StepUpModal
        open={stepUpOpen}
        title="Step-Up: Access Backup Codes"
        description="Generating or viewing backup recovery codes requires confirming your identity with your password or authenticator code."
        onSuccess={(token) => void handleStepUpSuccess(token)}
        onCancel={() => setStepUpOpen(false)}
      />
    </>
  );
}
