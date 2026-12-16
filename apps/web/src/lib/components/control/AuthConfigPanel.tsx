'use client';

import { useState, type FormEvent } from 'react';
import { controlApi } from '$lib/api/control';
import type {
  ApplicationEnvironmentDto,
  EnrollmentPolicy,
  EnvironmentKind,
  OAuthProviderConfigDto
} from '$lib/api/types';
import { AuthSplitShell } from '$lib/components/AuthSplitShell';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { CopyButton } from '$lib/components/CopyButton';
import { Dropdown } from '$lib/components/Dropdown';
import { SelectionRow } from '$lib/components/SelectionRow';
import { addToast } from '$lib/components/Toast';
import { SectionHeader } from './SectionHeader';

interface AuthConfigPanelProps {
  appId: string;
  appName: string;
  envKind: EnvironmentKind;
  environment: ApplicationEnvironmentDto;
  providers: OAuthProviderConfigDto[];
  canEditPolicies: boolean;
  canEditProviders: boolean;
  onSaved: () => Promise<void>;
}

interface ProviderDraft {
  enabled: boolean;
  use_platform_credentials: boolean;
  client_id: string;
  client_secret: string;
  scopes: string;
}

const INPUT_CLASS =
  'h-9 w-full rounded-lg border border-brand-border-hover bg-brand-surface-input px-3 text-sm text-brand-text-primary outline-none transition-colors focus:border-[#296ff0] disabled:cursor-not-allowed disabled:opacity-50';

function buildInitialProviderDrafts(
  providers: OAuthProviderConfigDto[]
): Record<string, ProviderDraft> {
  const next: Record<string, ProviderDraft> = {};
  for (const p of providers) {
    next[p.provider] = {
      enabled: p.enabled,
      use_platform_credentials: p.use_platform_credentials,
      client_id: p.client_id ?? '',
      client_secret: '',
      scopes: p.scopes.join(', ')
    };
  }
  return next;
}

function AuthConfigFormInner({
  appId,
  appName,
  envKind,
  environment,
  providers,
  canEditPolicies,
  canEditProviders,
  onSaved
}: AuthConfigPanelProps) {
  const settings = environment.settings ?? {};
  const branding = environment.branding ?? {};

  const [enrollmentPolicy, setEnrollmentPolicy] = useState<EnrollmentPolicy>(
    environment.enrollment_policy
  );
  const [sessionTtlSecs, setSessionTtlSecs] = useState(environment.session_ttl_secs);
  const [accessTokenTtlSecs, setAccessTokenTtlSecs] = useState(environment.access_token_ttl_secs);
  const [requireEmailVerification, setRequireEmailVerification] = useState(
    environment.require_email_verification
  );
  const [requireMfa, setRequireMfa] = useState(environment.require_mfa);
  const [passwordLoginEnabled, setPasswordLoginEnabled] = useState(
    settings['password_login_enabled'] !== false
  );
  const [minPasswordLength, setMinPasswordLength] = useState(
    typeof settings['min_password_length'] === 'number' ? settings['min_password_length'] : 12
  );
  const [requireUppercase, setRequireUppercase] = useState(
    settings['password_require_uppercase'] !== false
  );
  const [requireNumber, setRequireNumber] = useState(settings['password_require_number'] !== false);

  const [brandAppName, setBrandAppName] = useState(
    typeof branding['app_name'] === 'string' && branding['app_name'].trim()
      ? branding['app_name']
      : appName
  );
  const [brandLogoUrl, setBrandLogoUrl] = useState(
    typeof branding['logo_url'] === 'string' ? branding['logo_url'] : ''
  );
  const [brandSupportEmail, setBrandSupportEmail] = useState(
    typeof branding['support_email'] === 'string' ? branding['support_email'] : ''
  );
  const [previewTab, setPreviewTab] = useState<'signin' | 'consent'>('signin');
  const [savingPolicy, setSavingPolicy] = useState(false);

  const [providerDrafts, setProviderDrafts] = useState<Record<string, ProviderDraft>>(() =>
    buildInitialProviderDrafts(providers)
  );
  const [savingProvider, setSavingProvider] = useState<string | null>(null);

  function updateProviderDraft(provider: string, patch: Partial<ProviderDraft>) {
    setProviderDrafts((prev) => ({
      ...prev,
      [provider]: { ...prev[provider], ...patch }
    }));
  }

  async function saveAuthAndBranding(e: FormEvent) {
    e.preventDefault();
    if (!canEditPolicies) return;
    setSavingPolicy(true);
    try {
      await controlApi.updateEnvironment(appId, envKind, {
        enrollment_policy: enrollmentPolicy,
        session_ttl_secs: Number(sessionTtlSecs),
        access_token_ttl_secs: Number(accessTokenTtlSecs),
        require_email_verification: requireEmailVerification,
        require_mfa: requireMfa,
        branding: {
          app_name: brandAppName.trim() || appName,
          logo_url: brandLogoUrl.trim() || null,
          support_email: brandSupportEmail.trim() || null
        },
        settings: {
          password_login_enabled: passwordLoginEnabled,
          min_password_length: Number(minPasswordLength),
          password_require_uppercase: requireUppercase,
          password_require_number: requireNumber
        }
      });
      addToast('Authentication, OIDC, and branding settings saved', 'success');
      await onSaved();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSavingPolicy(false);
    }
  }

  async function saveProvider(providerKey: 'google' | 'github') {
    if (!canEditProviders) return;
    const draft = providerDrafts[providerKey];
    if (!draft) return;
    setSavingProvider(providerKey);
    try {
      await controlApi.upsertOAuthProvider(appId, envKind, providerKey, {
        enabled: draft.enabled,
        use_platform_credentials: draft.use_platform_credentials,
        client_id: draft.use_platform_credentials ? null : draft.client_id.trim() || null,
        client_secret:
          !draft.use_platform_credentials && draft.client_secret.trim()
            ? draft.client_secret.trim()
            : null,
        scopes: draft.scopes
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      });
      addToast(
        `${providerKey === 'google' ? 'Google' : 'GitHub'} OAuth provider updated`,
        'success'
      );
      await onSaved();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to update provider', 'error');
    } finally {
      setSavingProvider(null);
    }
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      addToast(`${label} copied`, 'success');
    } catch {
      addToast('Copy failed', 'warning');
    }
  }

  return (
    <section
      className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6"
      aria-label="Authentication and OIDC configuration"
    >
      <SectionHeader
        title="Authentication & SSO"
        description="Configure sign-in methods, password rules, social OAuth, OIDC policies, and Hosted Portal branding."
      >
        {!canEditPolicies ? (
          <Badge variant="warning" size="sm">
            Admin role required for policy changes
          </Badge>
        ) : null}
      </SectionHeader>

      <form
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
        onSubmit={(e) => void saveAuthAndBranding(e)}
      >
        <div className="flex flex-col gap-4 task-surface p-5">
          <h2 className="m-0 text-base font-semibold text-brand-text-primary">
            Methods &amp; OIDC Policy
          </h2>

          <div className="flex flex-col gap-2">
            <SelectionRow
              label="Email & Password Authentication"
              description="Allow password sign-in and self-service registration"
              checked={passwordLoginEnabled}
              onChange={setPasswordLoginEnabled}
              disabled={!canEditPolicies}
            />
            <SelectionRow
              label="Require Email OTP Verification"
              description="Verify email ownership before issuing active sessions"
              checked={requireEmailVerification}
              onChange={setRequireEmailVerification}
              disabled={!canEditPolicies}
            />
            <SelectionRow
              label="Require Multi-Factor Authentication"
              description="Enforce MFA policy flag for sensitive tenant sessions"
              checked={requireMfa}
              onChange={setRequireMfa}
              disabled={!canEditPolicies}
            />
          </div>

          <div className="grid grid-cols-1 items-start gap-3.5 sm:grid-cols-3">
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="truncate text-xs font-medium text-brand-text-secondary">
                Enrollment Policy
              </span>
              <Dropdown
                label="Enrollment policy"
                value={enrollmentPolicy}
                onChange={setEnrollmentPolicy}
                disabled={!canEditPolicies}
                className="w-full"
                options={[
                  { value: 'consent_required', label: 'Consent required' },
                  { value: 'auto_join', label: 'Auto join' },
                  { value: 'invite_only', label: 'Invite only' }
                ]}
              />
            </div>

            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="truncate text-xs font-medium text-brand-text-secondary">
                Access Token TTL (s)
              </span>
              <input
                type="number"
                className={INPUT_CLASS}
                min={60}
                max={86400}
                value={accessTokenTtlSecs}
                onChange={(e) => setAccessTokenTtlSecs(Number(e.currentTarget.value))}
                disabled={!canEditPolicies}
              />
            </label>

            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="truncate text-xs font-medium text-brand-text-secondary">
                Session TTL (s)
              </span>
              <input
                type="number"
                className={INPUT_CLASS}
                min={300}
                value={sessionTtlSecs}
                onChange={(e) => setSessionTtlSecs(Number(e.currentTarget.value))}
                disabled={!canEditPolicies}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 items-start gap-3.5 sm:grid-cols-3">
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="truncate text-xs font-medium text-brand-text-secondary">
                Min Password Length
              </span>
              <input
                type="number"
                className={INPUT_CLASS}
                min={8}
                max={64}
                value={minPasswordLength}
                onChange={(e) => setMinPasswordLength(Number(e.currentTarget.value))}
                disabled={!canEditPolicies}
              />
            </label>

            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="truncate text-xs font-medium text-brand-text-secondary">
                Uppercase Requirement
              </span>
              <SelectionRow
                compact
                label="Require uppercase"
                checked={requireUppercase}
                onChange={setRequireUppercase}
                disabled={!canEditPolicies}
              />
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="truncate text-xs font-medium text-brand-text-secondary">
                Number Requirement
              </span>
              <SelectionRow
                compact
                label="Require number"
                checked={requireNumber}
                onChange={setRequireNumber}
                disabled={!canEditPolicies}
              />
            </div>
          </div>

          <div className="mt-1 flex justify-end border-t border-brand-border pt-3">
            <Button
              type="submit"
              size="sm"
              loading={savingPolicy}
              disabled={!canEditPolicies || savingPolicy}
            >
              Save Auth &amp; Branding
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-4 task-surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="m-0 text-base font-semibold text-brand-text-primary">
                Hosted Portal Branding
              </h2>
              <p className="mt-1 mb-0 text-xs text-brand-text-secondary">
                Live monochrome preview of your OIDC sign-in &amp; consent portal
              </p>
            </div>
            <div className="inline-flex rounded-md border border-brand-border bg-brand-surface p-0.5">
              <button
                type="button"
                onClick={() => setPreviewTab('signin')}
                className={`cursor-pointer rounded border-0 px-2.5 py-1 text-xs ${
                  previewTab === 'signin'
                    ? 'bg-white text-brand-surface'
                    : 'bg-transparent text-brand-text-secondary'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('consent')}
                className={`cursor-pointer rounded border-0 px-2.5 py-1 text-xs ${
                  previewTab === 'consent'
                    ? 'bg-white text-brand-surface'
                    : 'bg-transparent text-brand-text-secondary'
                }`}
              >
                Consent
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="truncate text-xs font-medium text-brand-text-secondary">
                Display Name
              </span>
              <input
                type="text"
                className={INPUT_CLASS}
                value={brandAppName}
                onChange={(e) => setBrandAppName(e.currentTarget.value)}
                disabled={!canEditPolicies}
                placeholder={appName}
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="truncate text-xs font-medium text-brand-text-secondary">
                Support Email
              </span>
              <input
                type="email"
                className={INPUT_CLASS}
                value={brandSupportEmail}
                onChange={(e) => setBrandSupportEmail(e.currentTarget.value)}
                disabled={!canEditPolicies}
                placeholder="security@company.com"
              />
            </label>
          </div>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="truncate text-xs font-medium text-brand-text-secondary">
              Logo URL (Optional)
            </span>
            <input
              type="url"
              className={INPUT_CLASS}
              value={brandLogoUrl}
              onChange={(e) => setBrandLogoUrl(e.currentTarget.value)}
              disabled={!canEditPolicies}
              placeholder="https://example.com/logo.svg"
            />
          </label>

          <div className="mt-1" aria-label="Hosted portal live preview">
            <AuthSplitShell
              compact
              brandName={brandAppName.trim() || appName}
              logoUrl={brandLogoUrl.trim() || null}
              footerText={
                brandSupportEmail.trim()
                  ? `Support: ${brandSupportEmail.trim()}`
                  : 'Central Identity Provider'
              }
              topActionLabel={previewTab === 'signin' ? 'Create an account' : 'Switch account'}
            >
              {previewTab === 'signin' ? (
                <>
                  <div className="mb-4 text-xl font-normal text-white">Login</div>
                  <div className="mb-6 grid grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1 border-b border-[#2e2e2e] pb-1.5">
                      <span className="text-[11px] text-brand-text-secondary">Email</span>
                      <strong className="text-xs font-normal text-brand-text-primary">
                        user@company.com
                      </strong>
                    </div>
                    <div className="flex flex-col gap-1 border-b border-[#2e2e2e] pb-1.5">
                      <span className="text-[11px] text-brand-text-secondary">Password</span>
                      <strong className="text-xs font-normal text-brand-text-primary">
                        ••••••••••
                      </strong>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-brand-text-secondary">OIDC + PKCE</span>
                    <span className="inline-flex size-14 items-center justify-center rounded-full bg-white text-[10px] font-semibold tracking-wider text-black">
                      SIGN IN
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="mb-4 text-xl font-normal text-white">Authorize</div>
                  <div className="mb-6 flex flex-col gap-2 text-xs text-neutral-300">
                    <div className="border-b border-brand-border py-2">
                      Profile &amp; Email Address
                    </div>
                    <div className="border-b border-brand-border py-2">
                      Application Session Access
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-brand-text-secondary">Deny</span>
                    <span className="inline-flex size-14 items-center justify-center rounded-full bg-white text-[10px] font-semibold tracking-wider text-black">
                      ALLOW
                    </span>
                  </div>
                </>
              )}
            </AuthSplitShell>
          </div>
        </div>
      </form>

      <div className="flex flex-col gap-4 task-surface p-5">
        <div>
          <h2 className="m-0 text-base font-semibold text-brand-text-primary">
            Social OAuth Providers
          </h2>
          <p className="mt-1 mb-0 text-xs text-brand-text-secondary">
            Enable Google or GitHub with platform credentials or AES-256-GCM encrypted custom
            secrets.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {providers.map((p) => {
            const draft = providerDrafts[p.provider];
            if (!draft) return null;
            return (
              <div key={p.provider} className="flex flex-col gap-3.5 task-surface p-4.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    {p.provider === 'google' ? (
                      <svg
                        className="size-5 shrink-0"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.49a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.5zM12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10.21 10.21 0 0 0 12 22zM6.28 13.74A6.13 6.13 0 0 1 5.96 12c0-.6.11-1.19.32-1.74V7.62H2.87A10.21 10.21 0 0 0 1.8 12c0 1.65.4 3.21 1.07 4.38l3.41-2.64zM12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.75 2 12 2A10.21 10.21 0 0 0 2.87 7.62l3.41 2.64c.81-2.41 3.06-4.21 5.72-4.21z" />
                      </svg>
                    ) : (
                      <svg
                        className="size-5 shrink-0"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M12 2C6.48 2 2 6.48 2 12.02c0 4.42 2.87 8.18 6.84 9.5.5.09.68-.22.68-.48 0-.24-.01-.87-.01-1.7-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03a9.56 9.56 0 0 1 5 0c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.7-4.57 4.94.36.31.68.92.68 1.86 0 1.34-.01 2.42-.01 2.75 0 .27.18.58.69.48A10.02 10.02 0 0 0 22 12.02C22 6.48 17.52 2 12 2z" />
                      </svg>
                    )}
                    <Badge variant={draft.enabled ? 'success' : 'neutral'} size="sm" dot>
                      {draft.enabled ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </div>
                  <SelectionRow
                    compact
                    label="Active"
                    checked={draft.enabled}
                    onChange={(enabled) => updateProviderDraft(p.provider, { enabled })}
                    disabled={!canEditProviders}
                  />
                </div>

                <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-md border border-brand-border bg-brand-surface-card px-2.5 py-2">
                  <span className="text-[11px] text-brand-text-secondary">Callback URL</span>
                  <code className="truncate text-xs text-neutral-300">{p.callback_url}</code>
                  <CopyButton
                    label="Copy Callback URL"
                    onClick={() => void copyText(p.callback_url, 'Callback URL')}
                  />
                </div>

                <SelectionRow
                  label="Use platform-managed OAuth credentials"
                  checked={draft.use_platform_credentials}
                  onChange={(checked) =>
                    updateProviderDraft(p.provider, { use_platform_credentials: checked })
                  }
                  disabled={!canEditProviders}
                />

                {!draft.use_platform_credentials ? (
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <label className="flex min-w-0 flex-col gap-1.5">
                      <span className="truncate text-xs font-medium text-brand-text-secondary">
                        Client ID
                      </span>
                      <input
                        type="text"
                        className={INPUT_CLASS}
                        value={draft.client_id}
                        onChange={(e) =>
                          updateProviderDraft(p.provider, { client_id: e.currentTarget.value })
                        }
                        disabled={!canEditProviders}
                        placeholder="OAuth Client ID"
                      />
                    </label>
                    <label className="flex min-w-0 flex-col gap-1.5">
                      <span className="truncate text-xs font-medium text-brand-text-secondary">
                        Client Secret{' '}
                        {p.has_custom_secret ? '(Encrypted — leave blank to keep)' : ''}
                      </span>
                      <input
                        type="password"
                        className={INPUT_CLASS}
                        value={draft.client_secret}
                        onChange={(e) =>
                          updateProviderDraft(p.provider, { client_secret: e.currentTarget.value })
                        }
                        disabled={!canEditProviders}
                        placeholder="Enter new secret"
                      />
                    </label>
                  </div>
                ) : null}

                <label className="flex min-w-0 flex-col gap-1.5">
                  <span className="truncate text-xs font-medium text-brand-text-secondary">
                    Scopes (comma separated)
                  </span>
                  <input
                    type="text"
                    className={INPUT_CLASS}
                    value={draft.scopes}
                    onChange={(e) =>
                      updateProviderDraft(p.provider, { scopes: e.currentTarget.value })
                    }
                    disabled={!canEditProviders}
                  />
                </label>

                <div className="mt-1 flex justify-end border-t border-brand-border pt-3">
                  <Button
                    size="sm"
                    loading={savingProvider === p.provider}
                    disabled={!canEditProviders || savingProvider === p.provider}
                    onClick={() => void saveProvider(p.provider as 'google' | 'github')}
                  >
                    Save {p.provider === 'google' ? 'Google' : 'GitHub'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function AuthConfigPanel(props: AuthConfigPanelProps) {
  const providerKey = props.providers
    .map((p) => `${p.provider}:${p.enabled}:${p.client_id ?? ''}`)
    .join('|');
  return (
    <AuthConfigFormInner
      key={`${props.appId}:${props.envKind}:${props.environment.updated_at}:${providerKey}`}
      {...props}
    />
  );
}
