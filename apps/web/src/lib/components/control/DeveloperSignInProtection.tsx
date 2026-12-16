'use client';

import { useId, useState, type FormEvent } from 'react';
import {
  developerSecurityApi as api,
  type DeveloperProtection,
  type DeveloperTrustedDevice,
  type SecurityNotifications
} from '$lib/api/developer-security';
import { Button } from '$lib/components/Button';
import { Card } from '$lib/components/Card';
import { Modal } from '$lib/components/Modal';
import { SelectionRow } from '$lib/components/SelectionRow';
import { addToast } from '$lib/components/Toast';

interface DeveloperSignInProtectionProps {
  security: DeveloperProtection;
  verified: boolean;
  bruteForce: boolean;
  refresh: () => Promise<void>;
  handleError: (error: unknown) => Promise<boolean>;
}

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export function DeveloperSignInProtection({
  security,
  verified,
  bruteForce,
  refresh,
  handleError
}: DeveloperSignInProtectionProps) {
  const id = useId();
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [remove, setRemove] = useState<DeveloperTrustedDevice | undefined>(undefined);

  const currentBrowserTrusted = security.trusted_devices.some((device) => device.current);

  async function perform(operation: () => Promise<unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await operation();
      addToast(message, 'success');
      await refresh();
    } catch (err) {
      if (!(await handleError(err))) {
        setError(err instanceof Error ? err.message : 'Could not update sign-in protection.');
      }
    } finally {
      setBusy(false);
    }
  }

  function trustBrowser(event: FormEvent) {
    event.preventDefault();
    void perform(async () => {
      await api.trustBrowser(label.trim());
      setLabel('');
    }, 'Browser trusted.');
  }

  function forgetBrowser() {
    const device = remove;
    if (!device) return;
    void perform(async () => {
      await api.forgetBrowser(device.id);
      setRemove(undefined);
    }, 'Browser removed and its other sessions ended.');
  }

  function changePreference(name: keyof SecurityNotifications, enabled: boolean) {
    return perform(
      () => api.setNotifications({ ...security.notifications, [name]: enabled }),
      'Notification preferences saved.'
    );
  }

  return (
    <>
      <section className="grid min-w-0 gap-4" aria-label="Sign-in protection and recovery">
        <Card
          title="Trusted browsers"
          subtitle="Recognize your browsers in sign-in activity. Trusted browsers still require 2FA when it’s enabled."
        >
          {security.trusted_devices.length > 0 ? (
            <ul className="mb-3 list-none divide-y divide-brand-border p-0">
              {security.trusted_devices.map((device) => (
                <li
                  key={device.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2"
                >
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-sm font-medium wrap-break-word">
                      {device.label}
                      {device.current ? ' · This browser' : ''}
                    </p>
                    <p className="mt-1 text-xs text-brand-text-secondary">
                      Last seen {DATE_FORMAT.format(new Date(device.last_seen_at))} · Trust expires{' '}
                      {DATE_FORMAT.format(new Date(device.expires_at))}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={busy || !verified}
                    onClick={() => {
                      setError('');
                      setRemove(device);
                    }}
                  >
                    Forget
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-3 text-sm text-brand-text-secondary">No trusted browsers.</p>
          )}

          {!currentBrowserTrusted ? (
            <form className="grid gap-2" onSubmit={trustBrowser}>
              <label className="text-sm font-medium" htmlFor={`${id}-browser-name`}>
                Name this browser
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id={`${id}-browser-name`}
                  className="min-h-10 w-full min-w-0 rounded-lg border border-brand-border-hover bg-brand-surface-input px-3 py-2 text-sm outline-none focus:border-action focus:ring-1 focus:ring-action"
                  value={label}
                  onChange={(e) => setLabel(e.currentTarget.value)}
                  maxLength={80}
                  required
                />
                <Button size="sm" type="submit" disabled={busy || !verified || !label.trim()}>
                  Trust this browser
                </Button>
              </div>
            </form>
          ) : null}

          {error && !remove ? (
            <p role="alert" className="mt-3 text-sm text-brand-danger-text">
              {error}
            </p>
          ) : null}
        </Card>

        <Card
          title="Security notifications"
          subtitle="Suspicious sign-ins appear in Login history. Choose which events also send email."
        >
          <div className="grid gap-2">
            <SelectionRow
              label="Successful sign-ins"
              checked={security.notifications.notify_new_sign_in}
              disabled={busy || !verified}
              onChange={(enabled) => void changePreference('notify_new_sign_in', enabled)}
            />
            <SelectionRow
              label="Suspicious sign-ins"
              checked={security.notifications.notify_suspicious_sign_in}
              disabled={busy || !verified}
              onChange={(enabled) => void changePreference('notify_suspicious_sign_in', enabled)}
            />
          </div>
          {!security.delivery.email_configured ? (
            <p className="mt-3 text-sm text-brand-text-secondary">
              Email delivery requires SMTP configuration.
            </p>
          ) : null}
        </Card>

        <Card
          title="Sign-in protection"
          subtitle="Signet checks for repeated failures, unusual networks, and changes in sign-in patterns."
        >
          <ul className="m-0 list-none divide-y divide-brand-border p-0 text-sm">
            <li className="grid gap-1 py-2 first:pt-0">
              <span className="font-medium">Brute force protection</span>
              <span className="text-xs text-brand-text-secondary">
                {bruteForce
                  ? 'Repeated failures temporarily limit password attempts.'
                  : 'Password attempt limits are unavailable.'}
              </span>
            </li>
            <li className="grid gap-1 py-2">
              <span className="font-medium">Credential stuffing detection</span>
              <span className="text-xs text-brand-text-secondary">
                {security.credential_stuffing_protection
                  ? 'Networks that fail sign-in across many accounts are temporarily limited.'
                  : 'Network attempt limits are unavailable.'}
              </span>
            </li>
            <li className="grid gap-1 py-2">
              <span className="font-medium">IP reputation and impossible travel</span>
              <span className="text-xs text-brand-text-secondary">
                {security.risk_coverage.ip_reputation_configured
                  ? 'IP reputation data is configured. '
                  : 'IP reputation needs a network reputation feed. '}
                {security.risk_coverage.location_data_configured
                  ? 'Location data is configured for travel checks.'
                  : 'Travel checks need IP location data.'}
              </span>
            </li>
            <li className="grid gap-1 py-2 last:pb-0">
              <span className="font-medium">Account takeover detection</span>
              <span className="text-xs text-brand-text-secondary">
                Multiple risk signals in a sign-in are flagged together in Login history.
              </span>
            </li>
          </ul>
        </Card>

        <Card
          title="Account recovery"
          subtitle="Reset your developer password using a one-time link sent to your sign-in email."
        >
          {security.delivery.recovery_configured ? (
            <Button size="sm" href="/control/login/recovery">
              Request a reset link
            </Button>
          ) : (
            <p className="text-sm text-brand-text-secondary">
              Password recovery requires SMTP and a configured console origin.
            </p>
          )}
        </Card>
      </section>

      <Modal
        open={remove !== undefined}
        title="Forget this browser?"
        description="This also ends its other developer sessions."
        confirmText="Forget browser"
        variant="danger"
        loading={busy}
        onConfirm={forgetBrowser}
        onCancel={() => setRemove(undefined)}
      >
        {error ? (
          <p role="alert" className="text-sm text-brand-danger-text">
            {error}
          </p>
        ) : null}
      </Modal>
    </>
  );
}
