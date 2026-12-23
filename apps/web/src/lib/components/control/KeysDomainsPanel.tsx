'use client';

import { controlField, controlTable } from '../controlStyles';
import { useRef, useState, type FormEvent } from 'react';
import { controlApi } from '$lib/api/control';
import type {
  ApplicationDomainDto,
  CredentialSummaryDto,
  CredentialType,
  EnvironmentKind
} from '$lib/api/types';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { CopyButton } from '$lib/components/CopyButton';
import { DeleteButton } from '$lib/components/DeleteButton';
import { Dropdown } from '$lib/components/Dropdown';
import { addToast } from '$lib/components/Toast';
import {
  validateDomainForEnv,
  validateOriginForEnv,
  validateRedirectUriForEnv
} from '$lib/control/validation';
import { showOneTimeSecret } from '$lib/stores/control';
import { SectionHeader } from './SectionHeader';
import { UriListManager, type UriListManagerHandle } from './UriListManager';

interface KeysDomainsPanelProps {
  appId: string;
  appName: string;
  envKind: EnvironmentKind;
  credentials: CredentialSummaryDto[];
  domains: ApplicationDomainDto[];
  canMutate: boolean;
  canDeleteApp: boolean;
  onReload: () => Promise<void>;
  onAppDeleted: () => Promise<void>;
}

function KeysDomainsInner({
  appId,
  appName,
  envKind,
  credentials,
  domains,
  canMutate,
  canDeleteApp,
  onReload,
  onAppDeleted
}: KeysDomainsPanelProps) {
  const [credType, setCredType] = useState<CredentialType>('secret');
  const [credName, setCredName] = useState('');
  const [creatingCred, setCreatingCred] = useState(false);

  const [domainInput, setDomainInput] = useState(envKind === 'development' ? 'localhost:5174' : '');
  const [origins, setOrigins] = useState<string[]>(
    envKind === 'development' ? ['http://localhost:5174'] : []
  );
  const [redirects, setRedirects] = useState<string[]>(
    envKind === 'development' ? ['http://localhost:5174/auth/callback'] : []
  );
  const [postLogout, setPostLogout] = useState<string[]>(
    envKind === 'development' ? ['http://localhost:5174/'] : []
  );
  const originsManagerRef = useRef<UriListManagerHandle>(null);
  const redirectsManagerRef = useRef<UriListManagerHandle>(null);
  const postLogoutManagerRef = useRef<UriListManagerHandle>(null);
  const [domainError, setDomainError] = useState('');
  const [addingDomain, setAddingDomain] = useState(false);
  const [deletingApp, setDeletingApp] = useState(false);

  async function handleCreateCredential(e: FormEvent) {
    e.preventDefault();
    if (!canMutate) return;
    setCreatingCred(true);
    try {
      const res = await controlApi.createCredential(appId, envKind, {
        credential_type: credType,
        name: credName.trim() || `${envKind} ${credType} key`
      });
      setCredName('');
      if (res.secret_plaintext) {
        showOneTimeSecret({
          title: 'Secret Key Created',
          secretKey: res.secret_plaintext
        });
      }
      addToast('Credential created', 'success');
      await onReload();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to create credential', 'error');
    } finally {
      setCreatingCred(false);
    }
  }

  async function handleRotateCredential(credId: string) {
    if (!canMutate) return;
    try {
      const res = await controlApi.rotateCredential(appId, envKind, credId, 3600);
      if (res.secret_plaintext) {
        showOneTimeSecret({
          title: 'Rotated Secret Key (1h Grace Window)',
          secretKey: res.secret_plaintext
        });
      }
      addToast('Credential rotated with 1-hour grace window', 'success');
      await onReload();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to rotate credential', 'error');
    }
  }

  async function handleRevokeCredential(credId: string) {
    if (!canMutate) return;
    try {
      await controlApi.revokeCredential(appId, envKind, credId);
      addToast('Credential revoked', 'info');
      await onReload();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to revoke credential', 'error');
    }
  }

  async function handleAddDomain(e: FormEvent) {
    e.preventDefault();
    if (!canMutate) return;
    const nextOrigins = originsManagerRef.current?.flushPending() ?? origins;
    const nextRedirects = redirectsManagerRef.current?.flushPending() ?? redirects;
    const nextPostLogout = postLogoutManagerRef.current?.flushPending() ?? postLogout;

    setDomainError('');
    const domainErr = validateDomainForEnv(envKind, domainInput);
    if (domainErr) {
      setDomainError(domainErr);
      return;
    }
    for (const o of nextOrigins) {
      const err = validateOriginForEnv(envKind, o);
      if (err) {
        setDomainError(err);
        return;
      }
    }
    for (const r of nextRedirects) {
      const err = validateRedirectUriForEnv(envKind, r);
      if (err) {
        setDomainError(err);
        return;
      }
    }
    for (const p of nextPostLogout) {
      const err = validateRedirectUriForEnv(envKind, p);
      if (err) {
        setDomainError(err);
        return;
      }
    }

    setAddingDomain(true);
    try {
      await controlApi.createDomain(appId, envKind, {
        domain: domainInput.trim(),
        allowed_origins: nextOrigins,
        redirect_uris: nextRedirects,
        post_logout_redirect_uris: nextPostLogout
      });
      setDomainInput(envKind === 'development' ? 'localhost:5174' : '');
      setOrigins(envKind === 'development' ? ['http://localhost:5174'] : []);
      setRedirects(envKind === 'development' ? ['http://localhost:5174/auth/callback'] : []);
      setPostLogout(envKind === 'development' ? ['http://localhost:5174/'] : []);
      addToast('Domain registered', 'success');
      await onReload();
    } catch (err) {
      setDomainError(err instanceof Error ? err.message : 'Failed to register domain');
    } finally {
      setAddingDomain(false);
    }
  }

  async function handleDeleteDomain(domainId: string) {
    if (!canMutate) return;
    try {
      await controlApi.deleteDomain(appId, envKind, domainId);
      addToast('Domain removed', 'info');
      await onReload();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to remove domain', 'error');
    }
  }

  async function handleDeleteApplication() {
    if (!canDeleteApp) return;
    setDeletingApp(true);
    try {
      await controlApi.deleteApplication(appId);
      addToast(`Application '${appName}' deleted`, 'warning');
      await onAppDeleted();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to delete application', 'error');
    } finally {
      setDeletingApp(false);
    }
  }

  async function copyText(val: string, label: string) {
    try {
      await navigator.clipboard.writeText(val);
      addToast(`${label} copied`, 'success');
    } catch {
      addToast('Copy failed', 'warning');
    }
  }

  return (
    <section className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6" aria-label="API keys and domains">
      <SectionHeader
        title="API Keys & Domains"
        description="Manage environment credentials, allowed CORS origins, and OIDC redirect URIs."
      />

      <div className="flex flex-col gap-4 task-surface p-5">
        <div>
          <h2 className="m-0 text-base font-semibold text-brand-text-primary">
            API Credentials ({credentials.length})
          </h2>
          <p className="mt-1 mb-0 text-xs text-brand-text-secondary">
            Secret keys are shown once at creation or rotation and stored as SHA-256 digests.
          </p>
        </div>

        <form
          className="flex min-w-0 flex-wrap items-center gap-2 [&>button]:h-10 [&>input]:max-w-full"
          onSubmit={(e) => void handleCreateCredential(e)}
        >
          <Dropdown
            label="Credential type"
            value={credType}
            onChange={setCredType}
            disabled={!canMutate}
            options={[
              { value: 'secret', label: 'Secret key (sk_*)' },
              { value: 'publishable', label: 'Publishable key (pk_*)' }
            ]}
          />
          <input
            className={`${controlField} flex-1 basis-50`}
            type="text"
            value={credName}
            onChange={(e) => setCredName(e.currentTarget.value)}
            placeholder="Key label (e.g. Backend Sync Worker)"
            disabled={!canMutate}
            required
          />
          <Button
            type="submit"
            size="sm"
            loading={creatingCred}
            disabled={!canMutate || creatingCred}
          >
            Create Key
          </Button>
        </form>

        <div className="@container overflow-x-auto rounded-lg border border-brand-border">
          <table className={controlTable}>
            <thead>
              <tr>
                <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5 text-xs text-brand-text-secondary">
                  Name
                </th>
                <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5 text-xs text-brand-text-secondary">
                  Type
                </th>
                <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5 text-xs text-brand-text-secondary">
                  Key / Prefix
                </th>
                <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5 text-xs text-brand-text-secondary">
                  Status
                </th>
                <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {credentials.map((c) => (
                <tr key={c.id}>
                  <td className="border-b border-brand-border px-3.5 py-3 text-xs text-brand-text-secondary">
                    <strong>{c.name}</strong>
                  </td>
                  <td
                    data-label="Type"
                    className="border-b border-brand-border px-3.5 py-3 font-mono text-xs text-brand-text-secondary"
                  >
                    {c.credential_type}
                  </td>
                  <td
                    data-label="Key / Prefix"
                    className="border-b border-brand-border px-3.5 py-3 font-mono text-xs text-brand-text-secondary"
                  >
                    {c.public_key ? (
                      <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
                        <span>{c.public_key}</span>
                        <CopyButton
                          label="Copy publishable key"
                          onClick={() => void copyText(c.public_key ?? '', 'Publishable key')}
                        />
                      </span>
                    ) : (
                      <span>{c.key_prefix}••••••••</span>
                    )}
                  </td>
                  <td
                    data-label="Status"
                    className="border-b border-brand-border px-3.5 py-3 text-xs"
                  >
                    <Badge variant={c.revoked_at ? 'danger' : 'success'} size="sm" dot>
                      {c.revoked_at ? 'Revoked' : 'Active'}
                    </Badge>
                  </td>
                  <td className="border-b border-brand-border px-3.5 py-3">
                    <div className="flex justify-end gap-1.5">
                      {!c.revoked_at ? (
                        <>
                          <button
                            type="button"
                            className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                            disabled={!canMutate}
                            onClick={() => void handleRotateCredential(c.id)}
                          >
                            Rotate
                          </button>
                          <DeleteButton
                            label="Revoke credential"
                            disabled={!canMutate}
                            onClick={() => void handleRevokeCredential(c.id)}
                          />
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-col gap-4 task-surface p-5">
        <div>
          <h2 className="m-0 text-base font-semibold text-brand-text-primary">
            Allowed Domains, Origins &amp; Redirect URIs ({domains.length})
          </h2>
          <p className="mt-1 mb-0 text-xs text-brand-text-secondary">
            Enforces dynamic CORS allowlists and exact OIDC redirect URI matching.
          </p>
        </div>

        {domainError ? (
          <p className="error-text" role="alert">
            {domainError}
          </p>
        ) : null}

        <form className="flex flex-col gap-3.5" onSubmit={(e) => void handleAddDomain(e)}>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs text-brand-text-secondary">Domain Name</span>
            <input
              type="text"
              className={`${controlField} font-mono`}
              value={domainInput}
              onChange={(e) => setDomainInput(e.currentTarget.value)}
              placeholder={envKind === 'development' ? 'localhost:5174' : 'app.ferrum.io'}
              disabled={!canMutate}
              required
            />
          </label>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <UriListManager
              ref={originsManagerRef}
              title="Allowed Origins"
              placeholder={
                envKind === 'development' ? 'http://localhost:5174' : 'https://app.ferrum.io'
              }
              items={origins}
              onChange={setOrigins}
              disabled={!canMutate}
              kind="origin"
            />

            <UriListManager
              ref={redirectsManagerRef}
              title="OIDC Redirect URIs"
              placeholder={
                envKind === 'development'
                  ? 'http://localhost:5174/auth/callback'
                  : 'https://app.ferrum.io/auth/callback'
              }
              items={redirects}
              onChange={setRedirects}
              disabled={!canMutate}
              kind="redirect"
            />

            <UriListManager
              ref={postLogoutManagerRef}
              title="Post-Logout Redirect URIs"
              placeholder={
                envKind === 'development' ? 'http://localhost:5174/' : 'https://app.ferrum.io/'
              }
              items={postLogout}
              onChange={setPostLogout}
              disabled={!canMutate}
              kind="logout"
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              loading={addingDomain}
              disabled={!canMutate || addingDomain}
            >
              Register Domain
            </Button>
          </div>
        </form>

        {domains.length > 0 ? (
          <div className="flex flex-col gap-2.5">
            {domains.map((d) => (
              <div key={d.id} className="flex flex-col gap-2.5 task-surface p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <code className="text-sm text-brand-text-primary">{d.domain}</code>
                    <Badge variant={d.is_verified ? 'success' : 'warning'} size="sm" dot>
                      {d.is_verified ? 'Verified' : 'Pending DNS'}
                    </Badge>
                  </div>
                  <DeleteButton
                    label="Remove domain"
                    disabled={!canMutate}
                    onClick={() => void handleDeleteDomain(d.id)}
                  />
                </div>

                <div className="mt-1 grid grid-cols-1 gap-3 border-t border-brand-border pt-2.5 lg:grid-cols-3">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-brand-text-secondary">
                      Allowed Origins ({d.allowed_origins.length})
                    </span>
                    {d.allowed_origins.length > 0 ? (
                      <div className="flex flex-col gap-1">
                        {d.allowed_origins.map((origin) => (
                          <span
                            key={origin}
                            className="inline-flex min-w-0 items-center justify-between gap-2 rounded border border-brand-border bg-brand-surface-input px-2 py-1 font-mono text-xs text-brand-text-primary"
                          >
                            <span className="truncate">{origin}</span>
                            <CopyButton value={origin} label="Copy origin" />
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-brand-text-muted italic">None</span>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-brand-text-secondary">
                      Redirect URIs ({d.redirect_uris.length})
                    </span>
                    {d.redirect_uris.length > 0 ? (
                      <div className="flex flex-col gap-1">
                        {d.redirect_uris.map((uri) => (
                          <span
                            key={uri}
                            className="inline-flex min-w-0 items-center justify-between gap-2 rounded border border-brand-border bg-brand-surface-input px-2 py-1 font-mono text-xs text-brand-text-primary"
                          >
                            <span className="truncate">{uri}</span>
                            <CopyButton value={uri} label="Copy redirect URI" />
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-brand-text-muted italic">None</span>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-brand-text-secondary">
                      Post-Logout URIs ({d.post_logout_redirect_uris.length})
                    </span>
                    {d.post_logout_redirect_uris.length > 0 ? (
                      <div className="flex flex-col gap-1">
                        {d.post_logout_redirect_uris.map((logoutUri) => (
                          <span
                            key={logoutUri}
                            className="inline-flex min-w-0 items-center justify-between gap-2 rounded border border-brand-border bg-brand-surface-input px-2 py-1 font-mono text-xs text-brand-text-primary"
                          >
                            <span className="truncate">{logoutUri}</span>
                            <CopyButton value={logoutUri} label="Copy post-logout URI" />
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-brand-text-muted italic">None</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {canDeleteApp ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-brand-danger-border bg-brand-danger-soft px-5 py-4">
          <div>
            <strong className="text-sm text-brand-danger-text">Delete Application</strong>
            <p className="mt-1 mb-0 text-xs text-brand-text-secondary">
              Soft-deletes &apos;{appName}&apos; and revokes all development and production
              credentials immediately.
            </p>
          </div>
          <Button
            variant="danger"
            size="sm"
            loading={deletingApp}
            disabled={deletingApp}
            onClick={() => void handleDeleteApplication()}
          >
            Delete Application
          </Button>
        </div>
      ) : null}
    </section>
  );
}

export function KeysDomainsPanel(props: KeysDomainsPanelProps) {
  return <KeysDomainsInner key={`${props.appId}:${props.envKind}`} {...props} />;
}
