'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '$lib/api/client';
import { securityApi } from '$lib/api/security';
import type { SecurityAlertInfo, UserSecuritySettings } from '$lib/api/types';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { Card } from '$lib/components/Card';
import { RefreshButton } from '$lib/components/RefreshButton';
import { addToast } from '$lib/components/Toast';

interface SecurityNotificationsProps {
  settings?: UserSecuritySettings | null;
  onSettingsUpdated?: () => void;
}

function getSeverityVariant(sev: string): 'danger' | 'warning' | 'neutral' | 'primary' {
  switch (sev) {
    case 'critical':
    case 'high':
      return 'danger';
    case 'medium':
      return 'warning';
    default:
      return 'neutral';
  }
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: 'short',
      timeStyle: 'short'
    });
  } catch {
    return iso;
  }
}

export function SecurityNotifications({
  settings = null,
  onSettingsUpdated
}: SecurityNotificationsProps) {
  const [alerts, setAlerts] = useState<SecurityAlertInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [draftNewLogin, setDraftNewLogin] = useState<boolean | undefined>(undefined);
  const [draftSuspicious, setDraftSuspicious] = useState<boolean | undefined>(undefined);
  const [draftSecurityChanges, setDraftSecurityChanges] = useState<boolean | undefined>(undefined);

  const notifyNewLogin = draftNewLogin ?? settings?.notify_new_login ?? true;
  const notifySuspicious = draftSuspicious ?? settings?.notify_suspicious_activity ?? true;
  const notifySecurityChanges = draftSecurityChanges ?? settings?.notify_security_changes ?? true;

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await securityApi.listAlerts();
      setAlerts(data);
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
        const data = await securityApi.listAlerts();
        if (active) setAlerts(data);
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

  async function handleSavePreferences() {
    setSavingPrefs(true);
    try {
      await securityApi.updateSettings({
        notify_new_login: notifyNewLogin,
        notify_suspicious_activity: notifySuspicious,
        notify_security_changes: notifySecurityChanges
      });
      setDraftNewLogin(undefined);
      setDraftSuspicious(undefined);
      setDraftSecurityChanges(undefined);
      addToast('Notification preferences updated', 'success');
      onSettingsUpdated?.();
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to save preferences', 'error');
      }
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleResolveAlert(alertId: string) {
    try {
      await securityApi.resolveAlert(alertId);
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, resolved: true } : a)));
      addToast('Alert marked as resolved', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to resolve alert', 'error');
      }
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card
        title="Security Notifications"
        subtitle="Choose which security events trigger immediate email dispatches"
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-col divide-y divide-white/5">
            <label className="flex cursor-pointer items-center justify-between py-3.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-brand-text-primary">
                  New Device Sign-In
                </span>
                <span className="text-xs text-brand-text-secondary">
                  Email alert whenever a session is created from an unrecognized device or browser.
                </span>
              </div>
              <input
                type="checkbox"
                checked={notifyNewLogin}
                onChange={(e) => setDraftNewLogin(e.currentTarget.checked)}
                className="size-4 cursor-pointer rounded accent-brand-lime"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between py-3.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-brand-text-primary">
                  Suspicious Activity &amp; ATO Flags
                </span>
                <span className="text-xs text-brand-text-secondary">
                  Immediate alert for impossible travel anomalies, high-risk IPs, or brute-force
                  locks.
                </span>
              </div>
              <input
                type="checkbox"
                checked={notifySuspicious}
                onChange={(e) => setDraftSuspicious(e.currentTarget.checked)}
                className="size-4 cursor-pointer rounded accent-brand-lime"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between py-3.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-brand-text-primary">
                  Security Credential Changes
                </span>
                <span className="text-xs text-brand-text-secondary">
                  Notifications when passwords, two-factor credentials, or recovery keys are
                  modified.
                </span>
              </div>
              <input
                type="checkbox"
                checked={notifySecurityChanges}
                onChange={(e) => setDraftSecurityChanges(e.currentTarget.checked)}
                className="size-4 cursor-pointer rounded accent-brand-lime"
              />
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <Button size="sm" onClick={() => void handleSavePreferences()} loading={savingPrefs}>
              Save Preferences
            </Button>
          </div>
        </div>
      </Card>

      <Card
        title="Suspicious Login Alerts & Incidents"
        subtitle="Security notifications generated by automated behavioral analysis and threat rules"
        headerActions={
          <RefreshButton
            onClick={() => void loadAlerts()}
            loading={loading}
            label="Refresh incident log"
          />
        }
      >
        {loading && alerts.length === 0 ? (
          <div className="py-8 text-center text-sm text-brand-text-muted">
            Loading incident alerts...
          </div>
        ) : alerts.length === 0 ? (
          <div className="py-8 text-center text-sm text-brand-text-muted">
            No security alerts or incidents reported.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className={`flex flex-col justify-between gap-4 rounded-xl border p-4 sm:flex-row sm:items-center ${
                  alert.resolved
                    ? 'border-brand-border bg-brand-surface-card opacity-60'
                    : 'border-rose-500/30 bg-rose-950/10'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                  <div
                    className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${
                      alert.resolved
                        ? 'bg-white/5 text-brand-text-muted'
                        : 'border border-rose-500/20 bg-rose-500/10 text-rose-400'
                    }`}
                  >
                    <svg
                      className="size-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                  </div>

                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-brand-text-primary">
                        {alert.title}
                      </span>
                      <Badge variant={getSeverityVariant(alert.severity)} size="sm">
                        {alert.severity.toUpperCase()}
                      </Badge>
                      {alert.resolved ? (
                        <Badge variant="neutral" size="sm">
                          Resolved
                        </Badge>
                      ) : null}
                    </div>
                    <p className="m-0 text-xs text-brand-text-secondary">{alert.description}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-brand-text-muted">
                      {alert.ip_address ? (
                        <>
                          <span>IP: {alert.ip_address}</span>
                          <span>•</span>
                        </>
                      ) : null}
                      {alert.location ? (
                        <>
                          <span>{alert.location}</span>
                          <span>•</span>
                        </>
                      ) : null}
                      <span>{formatTime(alert.created_at)}</span>
                    </div>
                  </div>
                </div>

                {!alert.resolved ? (
                  <div className="self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => void handleResolveAlert(alert.id)}
                      className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-brand-text-secondary transition-colors hover:bg-white/10 hover:text-brand-text-primary"
                    >
                      Mark Resolved
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
