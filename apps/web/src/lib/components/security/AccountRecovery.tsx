'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '$lib/api/client';
import { securityApi } from '$lib/api/security';
import type { AccountRecoveryStatus, UserSecuritySettings } from '$lib/api/types';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { Card } from '$lib/components/Card';
import { Input } from '$lib/components/Input';
import { RefreshButton } from '$lib/components/RefreshButton';
import { addToast } from '$lib/components/Toast';

interface AccountRecoveryProps {
  settings?: UserSecuritySettings | null;
  onUpdated?: () => void;
}

export function AccountRecovery({ settings = null, onUpdated }: AccountRecoveryProps) {
  const [recoveryStatus, setRecoveryStatus] = useState<AccountRecoveryStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [draftEmail, setDraftEmail] = useState<string | undefined>(undefined);
  const [draftPhone, setDraftPhone] = useState<string | undefined>(undefined);

  const recoveryEmail =
    draftEmail ?? recoveryStatus?.recovery_email ?? settings?.recovery_email ?? '';
  const recoveryPhone =
    draftPhone ?? recoveryStatus?.recovery_phone ?? settings?.recovery_phone ?? '';

  const loadRecoveryStatus = useCallback(async () => {
    setLoading(true);
    try {
      const data = await securityApi.getRecoveryStatus();
      setRecoveryStatus(data);
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      try {
        const data = await securityApi.getRecoveryStatus();
        if (active) setRecoveryStatus(data);
      } catch (err) {
        if (active && err instanceof ApiError) {
          addToast(err.message, 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveRecovery(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await securityApi.updateSettings({
        recovery_email: recoveryEmail.trim() || null,
        recovery_phone: recoveryPhone.trim() || null
      });
      setDraftEmail(undefined);
      setDraftPhone(undefined);
      addToast('Account recovery settings updated', 'success');
      await loadRecoveryStatus();
      onUpdated?.();
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to save recovery configuration', 'error');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      title="Account Recovery & Failover Channels"
      subtitle="Configure emergency recovery contacts and inspect account restoration health"
      headerActions={
        <RefreshButton
          onClick={() => void loadRecoveryStatus()}
          loading={loading}
          label="Refresh recovery status"
        />
      }
    >
      {loading && !recoveryStatus ? (
        <div className="py-8 text-center text-sm text-brand-text-muted">
          Evaluating recovery readiness...
        </div>
      ) : recoveryStatus ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-brand-border bg-brand-surface-card p-5 sm:flex-row sm:items-center">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-brand-text-primary">
                  Recovery Readiness Index
                </span>
                {recoveryStatus.recovery_readiness_score >= 80 ? (
                  <Badge variant="success" size="sm">
                    High Resilience
                  </Badge>
                ) : recoveryStatus.recovery_readiness_score >= 50 ? (
                  <Badge variant="warning" size="sm">
                    Moderate
                  </Badge>
                ) : (
                  <Badge variant="danger" size="sm">
                    At Risk
                  </Badge>
                )}
              </div>
              <span className="text-xs text-brand-text-secondary">
                Multi-channel recovery mechanisms prevent permanent lockout if you lose primary
                credentials.
              </span>
            </div>

            <div className="flex items-baseline gap-1 self-end sm:self-center">
              <span className="font-mono text-3xl font-extrabold text-brand-lime">
                {recoveryStatus.recovery_readiness_score}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-lg border border-brand-border bg-brand-surface-raised p-3.5 text-xs">
              <span className="text-brand-text-secondary">Primary Email</span>
              <Badge variant="success" size="sm">
                Verified
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-brand-border bg-brand-surface-raised p-3.5 text-xs">
              <span className="text-brand-text-secondary">Secondary Recovery Email</span>
              {recoveryStatus.recovery_email ? (
                <Badge variant="success" size="sm">
                  Configured
                </Badge>
              ) : (
                <Badge variant="warning" size="sm">
                  Missing
                </Badge>
              )}
            </div>
            <div className="flex items-center justify-between rounded-lg border border-brand-border bg-brand-surface-raised p-3.5 text-xs">
              <span className="text-brand-text-secondary">Backup Recovery Codes</span>
              {recoveryStatus.backup_codes_remaining > 0 ? (
                <Badge variant="success" size="sm">
                  {recoveryStatus.backup_codes_remaining} Stored
                </Badge>
              ) : (
                <Badge variant="danger" size="sm">
                  0 Remaining
                </Badge>
              )}
            </div>
            <div className="flex items-center justify-between rounded-lg border border-brand-border bg-brand-surface-raised p-3.5 text-xs">
              <span className="text-brand-text-secondary">Passkeys Registered</span>
              {recoveryStatus.passkeys_count > 0 ? (
                <Badge variant="purple" size="sm">
                  {recoveryStatus.passkeys_count} Active
                </Badge>
              ) : (
                <Badge variant="neutral" size="sm">
                  None
                </Badge>
              )}
            </div>
          </div>

          <form onSubmit={(e) => void handleSaveRecovery(e)} className="flex flex-col gap-4 pt-2">
            <Input
              id="recoveryEmail"
              type="email"
              label="Secondary Recovery Email"
              placeholder="recovery@example.com"
              value={recoveryEmail}
              onChange={setDraftEmail}
              hint="Alternative email address to receive password reset links if primary email is compromised."
            />

            <Input
              id="recoveryPhone"
              type="text"
              label="Emergency Contact Phone"
              placeholder="+1 (555) 000-0000"
              value={recoveryPhone}
              onChange={setDraftPhone}
              hint="Phone number for critical emergency security notifications and recovery verification."
            />

            <div className="flex justify-end pt-2">
              <Button type="submit" size="sm" loading={saving} disabled={saving}>
                Save Recovery Options
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </Card>
  );
}
