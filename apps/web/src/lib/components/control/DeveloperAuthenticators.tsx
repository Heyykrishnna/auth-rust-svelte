'use client';

import { useId, useState, type FormEvent } from 'react';
import {
  developerSecurityApi as api,
  supportsPasskeys,
  type DeveloperProtection
} from '$lib/api/developer-security';
import { Button } from '$lib/components/Button';
import { Card } from '$lib/components/Card';
import { Modal } from '$lib/components/Modal';
import { OtpInput } from '$lib/components/OtpInput';
import { addToast } from '$lib/components/Toast';

interface DeveloperAuthenticatorsProps {
  security: DeveloperProtection;
  verified: boolean;
  refresh: () => Promise<void>;
  handleError: (error: unknown) => Promise<boolean>;
}

const FIELD_CLASS =
  'min-h-10 w-full min-w-0 rounded-lg border border-brand-border-hover bg-brand-surface-input px-3 py-2 text-sm text-brand-text-primary outline-none focus:border-action focus:ring-1 focus:ring-action';

export function DeveloperAuthenticators({
  security,
  verified,
  refresh,
  handleError
}: DeveloperAuthenticatorsProps) {
  const id = useId();
  const [password, setPassword] = useState('');
  const [secondFactor, setSecondFactor] = useState('');
  const [otp, setOtp] = useState('');
  const [label, setLabel] = useState('');
  const [pendingSetup, setPendingSetup] = useState<{ secret: string; uri: string } | undefined>(
    undefined
  );
  const [codes, setCodes] = useState<string[]>([]);
  const [passkeySupported] = useState(() =>
    typeof window !== 'undefined' ? supportsPasskeys() : false
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [action, setAction] = useState<
    { title: string; detail: string; run: () => Promise<unknown> } | undefined
  >(undefined);

  async function run(operation: () => Promise<unknown>, success?: string, reload = true) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await operation();
      if (success) addToast(success, 'success');
      if (reload) await refresh();
    } catch (err) {
      if (!(await handleError(err))) {
        setError(err instanceof Error ? err.message : 'Could not update security settings.');
      }
    } finally {
      setBusy(false);
    }
  }

  function verify(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      try {
        await api.verifyPassword(password, secondFactor.trim() || undefined);
      } finally {
        setPassword('');
        setSecondFactor('');
      }
    }, 'Identity verified.');
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      addToast('Copied to clipboard.', 'success');
    } catch {
      addToast('Copy failed. Select the text and copy it manually.', 'warning');
    }
  }

  function submitOtp(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const res = await api.confirmTotp(otp);
      setCodes(res.codes);
      setPendingSetup(undefined);
      setOtp('');
    }, 'Two-factor authentication enabled.');
  }

  function addPasskey(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await api.registerPasskey(label.trim());
      setLabel('');
    }, 'Passkey registered.');
  }

  function confirmAction() {
    const pending = action;
    if (!pending) return;
    void run(async () => {
      await pending.run();
      setAction(undefined);
    }, 'Security settings updated.');
  }

  return (
    <>
      <section className="grid min-w-0 gap-4" aria-label="Sign-in methods">
        <div id="verify-developer-identity" tabIndex={-1} className="scroll-mt-6">
          <Card
            title="Verify your identity"
            subtitle="Unlock sensitive changes on this session for five minutes."
          >
            {verified ? (
              <p role="status" className="text-sm text-brand-text-primary">
                Identity verified for this session.
              </p>
            ) : (
              <form className="grid gap-3" onSubmit={verify}>
                <label className="grid gap-1.5 text-sm font-medium">
                  Current password
                  <input
                    className={FIELD_CLASS}
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.currentTarget.value)}
                    required
                  />
                </label>
                {security.totp_enabled ? (
                  <label className="grid gap-1.5 text-sm font-medium">
                    Authenticator or backup code
                    <input
                      className={FIELD_CLASS}
                      autoComplete="one-time-code"
                      value={secondFactor}
                      onChange={(e) => setSecondFactor(e.currentTarget.value)}
                      maxLength={27}
                      required
                    />
                  </label>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" size="sm" disabled={busy}>
                    Verify identity
                  </Button>
                  {security.passkeys_configured && passkeySupported && security.passkeys.length ? (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => void run(api.verifyPasskey, 'Identity verified.')}
                    >
                      Use a passkey
                    </Button>
                  ) : null}
                </div>
              </form>
            )}
            {error ? (
              <p role="alert" className="mt-3 text-sm text-brand-danger-text">
                {error}
              </p>
            ) : null}
          </Card>
        </div>

        <Card
          title="Two-factor authentication"
          subtitle="Require an authenticator or a one-time backup code when signing in."
        >
          {security.totp_enabled ? (
            <>
              <p className="mb-3 text-sm text-brand-text-secondary">
                An authenticator app is enrolled.
              </p>
              <Button
                size="sm"
                variant="danger"
                disabled={busy || !verified}
                onClick={() =>
                  setAction({
                    title: 'Disable two-factor authentication?',
                    detail:
                      'This removes your authenticator and backup codes and signs out your other sessions.',
                    run: async () => {
                      await api.removeAuthenticator();
                      setCodes([]);
                    }
                  })
                }
              >
                Disable 2FA
              </Button>
            </>
          ) : pendingSetup ? (
            <form className="grid gap-3" onSubmit={submitOtp}>
              <p className="text-sm text-brand-text-secondary">
                Enter this setup key in your authenticator app, then enter its six-digit code.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="min-w-0 text-sm break-all">{pendingSetup.secret}</code>
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void copy(pendingSetup?.secret ?? '')}
                >
                  Copy setup key
                </Button>
                <Button size="sm" href={pendingSetup.uri}>
                  Open in authenticator
                </Button>
              </div>
              <OtpInput value={otp} onChange={setOtp} disabled={busy || !verified} />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" disabled={!verified || otp.length !== 6 || busy}>
                  Confirm setup
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy}
                  onClick={() => {
                    setPendingSetup(undefined);
                    setOtp('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <Button
              size="sm"
              disabled={busy || !verified}
              onClick={() =>
                void run(
                  async () => {
                    const started = await api.beginTotp();
                    setPendingSetup(started);
                    setOtp('');
                  },
                  undefined,
                  false
                )
              }
            >
              Set up authenticator
            </Button>
          )}
        </Card>

        <Card title="Backup codes" subtitle="Each code can replace your authenticator code once.">
          {security.totp_enabled ? (
            <>
              <p className="mb-3 text-sm text-brand-text-secondary">
                {security.backup_codes_remaining} unused codes
              </p>
              <Button
                size="sm"
                disabled={busy || !verified}
                onClick={() =>
                  setAction({
                    title: 'Replace backup codes?',
                    detail: 'Any unused codes from the previous set will stop working.',
                    run: async () => {
                      const res = await api.rotateBackupCodes();
                      setCodes(res.codes);
                    }
                  })
                }
              >
                Replace backup codes
              </Button>
            </>
          ) : (
            <p className="text-sm text-brand-text-secondary">
              Set up an authenticator to generate backup codes.
            </p>
          )}
        </Card>

        <Card
          title="Passkeys"
          subtitle="Register a passkey to verify your identity for security changes."
        >
          {security.passkeys.length ? (
            <ul className="mb-3 list-none divide-y divide-brand-border p-0">
              {security.passkeys.map((passkey) => (
                <li
                  key={passkey.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span className="min-w-0 text-sm wrap-break-word">{passkey.label}</span>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={busy || !verified}
                    onClick={() =>
                      setAction({
                        title: 'Remove this passkey?',
                        detail: 'This passkey will stop verifying your developer identity.',
                        run: () => api.removePasskey(passkey.id)
                      })
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}

          {!security.passkeys_configured ? (
            <p className="text-sm text-brand-text-secondary">
              Passkeys require a configured secure console origin.
            </p>
          ) : !passkeySupported ? (
            <p className="text-sm text-brand-text-secondary">
              Passkey registration requires a browser with WebAuthn support.
            </p>
          ) : (
            <form className="grid gap-2" onSubmit={addPasskey}>
              <label htmlFor={`${id}-key-name`} className="text-sm font-medium">
                Passkey name
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id={`${id}-key-name`}
                  className={FIELD_CLASS}
                  value={label}
                  onChange={(e) => setLabel(e.currentTarget.value)}
                  maxLength={80}
                  required
                />
                <Button size="sm" type="submit" disabled={busy || !verified || !label.trim()}>
                  Register passkey
                </Button>
              </div>
            </form>
          )}
        </Card>
      </section>

      <Modal
        open={action !== undefined}
        title={action?.title ?? 'Confirm change'}
        description={action?.detail}
        variant="danger"
        loading={busy}
        onConfirm={confirmAction}
        onCancel={() => setAction(undefined)}
      >
        {error ? (
          <p role="alert" className="text-sm text-brand-danger-text">
            {error}
          </p>
        ) : null}
      </Modal>

      <Modal
        open={codes.length > 0 && action === undefined}
        title="Save your backup codes"
        description="Store these somewhere safe. This is the only time the full codes are shown."
        confirmText="Done"
        cancelText="Close"
        onConfirm={() => setCodes([])}
        onCancel={() => setCodes([])}
      >
        <ul className="mb-3 grid list-none gap-2 font-mono text-sm sm:grid-cols-2">
          {codes.map((code) => (
            <li key={code} className="text-xs break-all">
              {code}
            </li>
          ))}
        </ul>
        <Button size="sm" onClick={() => void copy(codes.join('\n'))}>
          Copy codes
        </Button>
      </Modal>
    </>
  );
}
