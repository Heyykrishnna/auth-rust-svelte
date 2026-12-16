'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Card } from '$lib/components/Card';
import { Button } from '$lib/components/Button';
import { Input } from '$lib/components/Input';
import { Badge } from '$lib/components/Badge';
import { TwoFactorAuth } from '$lib/components/security/TwoFactorAuth';
import { PasskeyManager } from '$lib/components/security/PasskeyManager';
import { BackupCodes } from '$lib/components/security/BackupCodes';
import { ActiveSessions } from '$lib/components/security/ActiveSessions';
import { DeviceManagement } from '$lib/components/security/DeviceManagement';
import { ThreatIntelligence } from '$lib/components/security/ThreatIntelligence';
import { SecurityNotifications } from '$lib/components/security/SecurityNotifications';
import { AccountRecovery } from '$lib/components/security/AccountRecovery';
import { LoginHistory } from '$lib/components/security/LoginHistory';
import { setAuth, useResolvedAuth } from '$lib/stores/auth';
import { addToast } from '$lib/components/Toast';
import { usersApi } from '$lib/api/users';
import { authApi } from '$lib/api/auth';
import { securityApi } from '$lib/api/security';
import type { SecuritySummaryResponse } from '$lib/api/types';
import { ApiError } from '$lib/api/client';

type SecurityTab = 'overview' | 'credentials' | 'sessions' | 'recovery' | 'history';

export default function SettingsPage() {
  const authState = useResolvedAuth();
  const [editedDisplayName, setEditedDisplayName] = useState<string | null>(null);
  const displayName = editedDisplayName ?? authState.user?.display_name ?? '';
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [sendingReset, setSendingReset] = useState(false);
  const [activeTab, setActiveTab] = useState<SecurityTab>('overview');
  const [summary, setSummary] = useState<SecuritySummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  useEffect(() => {
    document.title = 'Account Security & Settings — Signet';
  }, []);

  const loadSecuritySummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const next = await securityApi.getSummary();
      setSummary(next);
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      }
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function run() {
      setSummaryLoading(true);
      try {
        const next = await securityApi.getSummary();
        if (active) setSummary(next);
      } catch (err) {
        if (active && err instanceof ApiError) {
          addToast(err.message, 'error');
        }
      } finally {
        if (active) setSummaryLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, []);

  async function handleUpdateProfile(e: FormEvent) {
    e.preventDefault();
    if (!displayName.trim() || displayName.trim().length < 2) {
      setProfileError('Display name must be at least 2 characters');
      return;
    }

    setProfileError('');
    setProfileLoading(true);
    try {
      const updated = await usersApi.updateProfile({
        display_name: displayName.trim()
      });
      setAuth(updated);
      setEditedDisplayName(updated.display_name);
      addToast('Profile updated successfully', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        setProfileError(err.message);
      } else {
        setProfileError('Failed to update profile');
      }
    } finally {
      setProfileLoading(false);
    }
  }

  async function handleSendPasswordReset() {
    if (!authState.user?.email) return;
    setSendingReset(true);
    try {
      await authApi.forgotPassword({ email: authState.user.email });
      addToast('Password reset link sent to your email', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to request password reset', 'error');
      }
    } finally {
      setSendingReset(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-20 sm:px-6">
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="mb-1 font-heading text-3xl font-bold tracking-tight text-brand-text-primary">
            Account Settings &amp; Security
          </h1>
          <p className="m-0 text-sm text-brand-text-secondary">
            Manage your profile identity, cryptographic credentials, connected sessions, and
            automated threat defenses.
          </p>
        </div>

        {summaryLoading ? (
          <div className="flex shrink-0 items-center gap-2 rounded-lg border border-brand-border bg-brand-surface-card p-2 px-3 text-xs text-brand-text-muted">
            Syncing security state...
          </div>
        ) : (
          summary && (
            <div className="flex shrink-0 items-center gap-2 rounded-lg border border-brand-border bg-brand-surface-card p-2 px-3">
              <span className="text-xs text-brand-text-secondary">Security Health:</span>
              <Badge
                variant={
                  summary.threat_report.ato_risk_level === 'low'
                    ? 'success'
                    : summary.threat_report.ato_risk_level === 'guarded'
                      ? 'neutral'
                      : 'danger'
                }
                size="sm"
                dot
              >
                {summary.threat_report.ato_risk_level.toUpperCase()} RISK
              </Badge>
            </div>
          )
        )}
      </div>

      <div className="flex flex-col gap-8">
        <Card
          title="Profile Information"
          subtitle="Public display credentials and account identification"
        >
          <form onSubmit={(e) => void handleUpdateProfile(e)} className="flex flex-col gap-5">
            {profileError && (
              <div
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-300"
                role="alert"
              >
                {profileError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-brand-text-muted" htmlFor="email">
                  Account Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={authState.user?.email || ''}
                  disabled
                  className="w-full cursor-not-allowed rounded-md border border-brand-border bg-brand-surface-card px-3.5 py-2.5 font-sans text-sm text-brand-text-secondary opacity-60 outline-none"
                />
                <span className="text-xs text-brand-text-subtle">
                  Primary email address bound to your Signet identity.
                </span>
              </div>

              <Input
                id="displayName"
                label="Display Name"
                value={displayName}
                onChange={setEditedDisplayName}
                required
                placeholder="Jane Doe"
                hint="This name appears across sessions, devices, and team spaces."
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2">
                {authState.user?.email_verified ? (
                  <Badge variant="success" size="sm" dot>
                    Email Verified
                  </Badge>
                ) : (
                  <Badge variant="warning" size="sm">
                    Verification Pending
                  </Badge>
                )}
                <Badge variant="neutral" size="sm">
                  HttpOnly Cookies
                </Badge>
              </div>
              <Button type="submit" size="sm" loading={profileLoading}>
                Save Profile
              </Button>
            </div>
          </form>
        </Card>

        <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-brand-border bg-brand-surface-raised p-1">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`cursor-pointer rounded-lg border-0 px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'overview'
                ? 'bg-brand-surface-card text-brand-lime shadow-sm'
                : 'bg-transparent text-brand-text-muted hover:text-brand-text-secondary'
            }`}
          >
            Threat Intel &amp; Alerts
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('credentials')}
            className={`cursor-pointer rounded-lg border-0 px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'credentials'
                ? 'bg-brand-surface-card text-brand-lime shadow-sm'
                : 'bg-transparent text-brand-text-muted hover:text-brand-text-secondary'
            }`}
          >
            2FA, Passkeys &amp; Backup
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sessions')}
            className={`cursor-pointer rounded-lg border-0 px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'sessions'
                ? 'bg-brand-surface-card text-brand-lime shadow-sm'
                : 'bg-transparent text-brand-text-muted hover:text-brand-text-secondary'
            }`}
          >
            Sessions &amp; Devices
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recovery')}
            className={`cursor-pointer rounded-lg border-0 px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'recovery'
                ? 'bg-brand-surface-card text-brand-lime shadow-sm'
                : 'bg-transparent text-brand-text-muted hover:text-brand-text-secondary'
            }`}
          >
            Account Recovery
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`cursor-pointer rounded-lg border-0 px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'history'
                ? 'bg-brand-surface-card text-brand-lime shadow-sm'
                : 'bg-transparent text-brand-text-muted hover:text-brand-text-secondary'
            }`}
          >
            Login History
          </button>
        </div>

        {activeTab === 'overview' ? (
          <div className="flex flex-col gap-8">
            <ThreatIntelligence />
            <SecurityNotifications
              settings={summary?.settings}
              onSettingsUpdated={() => void loadSecuritySummary()}
            />
          </div>
        ) : activeTab === 'credentials' ? (
          <div className="flex flex-col gap-8">
            <Card
              title="Account Password"
              subtitle="One-time password recovery and cryptographic reset credentials"
            >
              <div className="flex items-center justify-between py-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold text-brand-text-primary">
                    Password Reset
                  </span>
                  <span className="text-xs text-brand-text-secondary">
                    Request an encrypted time-limited email token to update your login password.
                  </span>
                </div>
                <Button
                  size="sm"
                  onClick={() => void handleSendPasswordReset()}
                  loading={sendingReset}
                >
                  Send Reset Email
                </Button>
              </div>
            </Card>

            <TwoFactorAuth
              mfaEnabled={summary?.settings.mfa_enabled ?? false}
              onStatusChange={() => void loadSecuritySummary()}
            />

            <PasskeyManager
              passkeys={summary?.passkeys ?? []}
              onChanged={() => void loadSecuritySummary()}
            />

            <BackupCodes
              remainingCount={summary?.backup_codes_count ?? 0}
              onUpdated={() => void loadSecuritySummary()}
            />
          </div>
        ) : activeTab === 'sessions' ? (
          <div className="flex flex-col gap-8">
            <ActiveSessions />
            <DeviceManagement />
          </div>
        ) : activeTab === 'recovery' ? (
          <div className="flex flex-col gap-8">
            <AccountRecovery
              settings={summary?.settings}
              onUpdated={() => void loadSecuritySummary()}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            <LoginHistory />
          </div>
        )}
      </div>
    </div>
  );
}
