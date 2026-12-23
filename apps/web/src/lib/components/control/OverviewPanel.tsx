'use client';

import { useState } from 'react';
import type { EnvironmentKind, EnvironmentOverviewDto } from '$lib/api/types';
import { CopyButton } from '$lib/components/CopyButton';
import { RefreshButton } from '$lib/components/RefreshButton';
import { addToast } from '$lib/components/Toast';
import { computeSuccessRate, formatRelativeTimestamp } from '$lib/control/permissions';
import { Highlight } from './WorkspaceSummaryCards';
import { SectionHeader } from './SectionHeader';

interface OverviewPanelProps {
  overview: EnvironmentOverviewDto | null;
  loading: boolean;
  appName: string;
  appSlug: string;
  environmentKind: EnvironmentKind;
  onRefresh: () => void;
}

export function OverviewPanel({
  overview,
  loading,
  appName,
  appSlug,
  environmentKind,
  onRefresh
}: OverviewPanelProps) {
  const [snippetTab, setSnippetTab] = useState<'nextjs' | 'sveltekit' | 'oidc'>('nextjs');

  const webhookRate24h =
    overview &&
    overview.webhook_deliveries_succeeded_24h + overview.webhook_deliveries_failed_24h > 0
      ? `${computeSuccessRate(
          overview.webhook_deliveries_succeeded_24h,
          overview.webhook_deliveries_failed_24h
        )}%`
      : '—';

  const issuer = overview?.issuer_url ?? 'http://localhost:8080';
  const pk = overview?.publishable_key ?? 'REPLACE_WITH_PUBLISHABLE_KEY';
  const snippetText =
    snippetTab === 'nextjs'
      ? `import { authMiddleware } from '@secure-auth/next/middleware';\n\nexport const middleware = authMiddleware({\n  issuerUrl: '${issuer}',\n  audience: '${appSlug}',\n  publishableKey: '${pk}',\n  protectedRoutes: ['/dashboard']\n});`
      : snippetTab === 'sveltekit'
        ? `import { createAuthHandle } from '@secure-auth/svelte/server';\n\nexport const handle = createAuthHandle({\n  issuerUrl: '${issuer}',\n  audience: '${appSlug}',\n  publishableKey: '${pk}',\n  protectedRoutes: ['/dashboard']\n});`
        : `ISSUER_URL=${issuer}\nJWKS_URI=${overview?.jwks_uri ?? `${issuer}/.well-known/jwks.json`}\nAUDIENCE=${appSlug}\nPUBLISHABLE_KEY=${pk}`;

  async function copyValue(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      addToast(`${label} copied`, 'success');
    } catch {
      addToast('Copy failed', 'warning');
    }
  }

  return (
    <section className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6" aria-label="Environment overview">
      <SectionHeader
        title="Overview"
        description={`${appName} · ${environmentKind === 'production' ? 'Production' : 'Development'}`}
      >
        <RefreshButton onClick={onRefresh} loading={loading} label="Refresh overview" />
      </SectionHeader>

      {loading && !overview ? (
        <div role="status" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr]">
          <span className="sr-only">Loading environment telemetry…</span>
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              aria-hidden="true"
              className="min-h-56 space-y-4 task-surface p-5 motion-safe:animate-pulse first-of-type:sm:col-span-2 first-of-type:xl:col-span-1"
            >
              <div className="h-3 w-1/2 rounded bg-brand-surface-alt" />
              <div className="h-7 w-1/3 rounded bg-brand-surface-alt" />
              <div className="h-3 w-2/3 rounded bg-brand-surface-alt" />
            </div>
          ))}
        </div>
      ) : !overview ? (
        <div className="rounded-xl border border-brand-border bg-brand-surface-card p-8 text-center text-sm text-brand-text-secondary">
          Select an application and environment to view overview metrics.
        </div>
      ) : (
        <>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr]">
            <div className="grid min-w-0 sm:col-span-2 xl:col-span-1">
              <Highlight>
                <h2 className="m-0 text-sm font-semibold text-action-ink">
                  Users in this environment
                </h2>
                <div>
                  <p className="m-0 font-heading text-5xl leading-none font-bold tracking-tight text-action-ink tabular-nums">
                    {overview.total_users.toLocaleString()}
                  </p>
                  <p className="mt-3 text-sm text-action-ink">
                    {overview.active_users} active · {overview.suspended_users} suspended ·{' '}
                    {overview.unverified_users} unverified
                  </p>
                </div>
                <p className="m-0 border-t border-white/30 pt-3 text-sm font-medium text-action-ink">
                  {overview.active_sessions.toLocaleString()} active sessions
                </p>
              </Highlight>
            </div>

            <article className="grid min-w-0 content-start gap-3 task-surface p-5">
              <h2 className="m-0 text-sm font-semibold text-brand-text-primary">Authentication</h2>
              <dl className="grid gap-2.5 border-t border-brand-border pt-3 text-sm">
                {(
                  [
                    ['Successful sign-ins · 24h', overview.auth_success_24h],
                    ['Failures and lockouts · 24h', overview.auth_failure_24h],
                    ['Successful sign-ins · 7d', overview.auth_success_7d],
                    ['New users · 7d', overview.new_users_7d]
                  ] as const
                ).map(([label, value]) => (
                  <div
                    key={label}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3"
                  >
                    <dt className="text-brand-text-secondary">{label}</dt>
                    <dd className="text-right font-medium text-brand-text-primary tabular-nums">
                      {value.toLocaleString()}
                    </dd>
                  </div>
                ))}
              </dl>
            </article>

            <article className="grid min-w-0 content-start gap-3 task-surface p-5">
              <h2 className="m-0 text-sm font-semibold text-brand-text-primary">
                Webhooks &amp; API
              </h2>
              <dl className="grid gap-2.5 border-t border-brand-border pt-3 text-sm">
                {(
                  [
                    ['Webhook delivery rate · 24h', webhookRate24h],
                    ['Active webhook endpoints', overview.webhook_endpoints_active],
                    ['Failed deliveries · 24h', overview.webhook_deliveries_failed_24h],
                    ['Dead-letter deliveries', overview.webhook_dead_letters],
                    ['Active API credentials', overview.active_api_keys]
                  ] as const
                ).map(([label, value]) => (
                  <div
                    key={label}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3"
                  >
                    <dt className="text-brand-text-secondary">{label}</dt>
                    <dd className="text-right font-medium text-brand-text-primary tabular-nums">
                      {typeof value === 'number' ? value.toLocaleString() : value}
                    </dd>
                  </div>
                ))}
              </dl>
            </article>
          </div>

          <div className="grid min-w-0 grid-cols-1 items-start gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="flex min-w-0 flex-col gap-4 task-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="m-0 text-base font-semibold text-brand-text-primary">
                    Quick Integration
                  </h2>
                  <p className="mt-1 mb-0 text-xs text-brand-text-secondary">
                    Environment endpoints and SDK bootstrap snippets
                  </p>
                </div>
                <div
                  className="inline-flex max-w-full flex-wrap rounded-xl border border-brand-border bg-brand-surface p-1"
                  role="tablist"
                  aria-label="SDK snippet language"
                >
                  {(
                    [
                      ['nextjs', 'Next.js'],
                      ['sveltekit', 'SvelteKit'],
                      ['oidc', 'OIDC']
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={snippetTab === id}
                      onClick={() => setSnippetTab(id)}
                      className={`cursor-pointer rounded-lg border-0 px-2.5 py-2 text-xs font-medium transition-colors duration-150 hover:text-brand-lime ${
                        snippetTab === id
                          ? 'bg-brand-surface-card text-brand-lime shadow-xs'
                          : 'bg-transparent text-brand-text-secondary'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-[minmax(0,112px)_minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-brand-border bg-brand-surface px-3 py-2">
                  <span className="text-xs text-brand-text-secondary">Issuer URL</span>
                  <code className="truncate text-xs text-brand-text-primary">
                    {overview.issuer_url}
                  </code>
                  <CopyButton
                    label="Copy Issuer URL"
                    onClick={() => void copyValue(overview.issuer_url, 'Issuer URL')}
                  />
                </div>
                <div className="grid grid-cols-[minmax(0,112px)_minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-brand-border bg-brand-surface px-3 py-2">
                  <span className="text-xs text-brand-text-secondary">JWKS URI</span>
                  <code className="truncate text-xs text-brand-text-primary">
                    {overview.jwks_uri}
                  </code>
                  <CopyButton
                    label="Copy JWKS URI"
                    onClick={() => void copyValue(overview.jwks_uri, 'JWKS URI')}
                  />
                </div>
                <div className="grid grid-cols-[minmax(0,112px)_minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-brand-border bg-brand-surface px-3 py-2">
                  <span className="text-xs text-brand-text-secondary">Publishable Key</span>
                  <code className="truncate text-xs text-brand-text-primary">
                    {overview.publishable_key ?? 'None active'}
                  </code>
                  {overview.publishable_key ? (
                    <CopyButton
                      label="Copy publishable key"
                      onClick={() =>
                        void copyValue(overview.publishable_key ?? '', 'Publishable key')
                      }
                    />
                  ) : null}
                </div>
              </div>

              <div className="relative rounded-lg border border-brand-border bg-brand-surface p-4">
                <pre className="m-0 overflow-x-auto text-xs leading-relaxed text-brand-text-secondary">
                  <code>{snippetText}</code>
                </pre>
                <CopyButton
                  className="absolute top-3 right-3"
                  label="Copy snippet"
                  onClick={() => void copyValue(snippetText, 'Integration snippet')}
                />
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-4 task-surface p-5">
              <div>
                <h2 className="m-0 text-base font-semibold text-brand-text-primary">
                  Recent Security &amp; Audit Feed
                </h2>
                <p className="mt-1 mb-0 text-xs text-brand-text-secondary">
                  Latest 15 events in this environment
                </p>
              </div>

              {overview.recent_events.length === 0 ? (
                <p className="py-6 text-center text-sm text-brand-text-secondary">
                  No audit events recorded for this environment yet.
                </p>
              ) : (
                <div className="flex flex-col">
                  {overview.recent_events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-3 border-b border-brand-border py-2.5 last:border-b-0"
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate font-mono text-xs text-brand-text-primary">
                          {ev.event}
                        </span>
                        <span className="text-xs text-brand-text-secondary">
                          {ev.actor_type}
                          {ev.resource_type ? ` · ${ev.resource_type}` : ''}
                        </span>
                      </div>
                      <span className="text-xs whitespace-nowrap text-brand-text-secondary">
                        {formatRelativeTimestamp(ev.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
