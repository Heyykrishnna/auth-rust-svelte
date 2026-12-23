'use client';

import { useCallback, useEffect, useState } from 'react';
import { controlApi } from '$lib/api/control';
import type { AnalyticsWindow, EnvironmentAnalyticsDto, EnvironmentKind } from '$lib/api/types';
import { Button } from '$lib/components/Button';
import { RefreshButton } from '$lib/components/RefreshButton';
import { addToast } from '$lib/components/Toast';
import { SectionHeader } from './SectionHeader';

interface AnalyticsPanelProps {
  appId: string;
  envKind: EnvironmentKind;
  canMutate: boolean;
  onNavigate?: (section: 'audit' | 'webhooks' | 'users') => void;
}

const WINDOWS: { id: AnalyticsWindow; label: string }[] = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
  { id: '90d', label: '90d' }
];

function formatBucketLabel(iso: string, granularity: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  if (granularity === 'hour') {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function AnalyticsPanel({ appId, envKind, canMutate, onNavigate }: AnalyticsPanelProps) {
  const [selectedWindow, setSelectedWindow] = useState<AnalyticsWindow>('7d');
  const [report, setReport] = useState<EnvironmentAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await controlApi.getAnalytics(appId, envKind, selectedWindow);
      setReport(res);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to load analytics', 'error');
    } finally {
      setLoading(false);
    }
  }, [appId, envKind, selectedWindow]);

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      try {
        const res = await controlApi.getAnalytics(appId, envKind, selectedWindow);
        if (active) setReport(res);
      } catch (err) {
        if (active) {
          addToast(err instanceof Error ? err.message : 'Failed to load analytics', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [appId, envKind, selectedWindow]);

  async function handleRefreshRollups() {
    if (!canMutate) {
      await loadAnalytics();
      return;
    }
    setRefreshing(true);
    try {
      await controlApi.refreshAnalytics(appId, envKind, selectedWindow);
      await loadAnalytics();
      addToast('Analytics rollups refreshed', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to refresh rollups', 'error');
    } finally {
      setRefreshing(false);
    }
  }

  const signInSuccessRate = report
    ? (() => {
        const total = report.summary.sign_in_success + report.summary.sign_in_failure;
        return total === 0
          ? null
          : Math.round((report.summary.sign_in_success / total) * 1000) / 10;
      })()
    : null;

  const maxAuthPoint =
    report && report.series.length > 0
      ? Math.max(1, ...report.series.map((p) => p.sign_in_success + p.sign_in_failure))
      : 1;

  const maxApiPoint =
    report && report.series.length > 0
      ? Math.max(1, ...report.series.map((p) => p.client_api_requests + p.backend_api_requests))
      : 1;

  const providerRows = report
    ? (() => {
        const b = report.provider_breakdown;
        const total = Math.max(1, b.password + b.google + b.github + b.oidc_sso);
        return [
          { label: 'Password', count: b.password, pct: Math.round((b.password / total) * 100) },
          { label: 'Google OAuth', count: b.google, pct: Math.round((b.google / total) * 100) },
          { label: 'GitHub OAuth', count: b.github, pct: Math.round((b.github / total) * 100) },
          {
            label: 'OIDC SSO Silent Hit',
            count: b.oidc_sso,
            pct: Math.round((b.oidc_sso / total) * 100)
          }
        ];
      })()
    : [];

  return (
    <section className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6" aria-label="Environment analytics">
      <SectionHeader
        title="Analytics"
        description="Environment-isolated usage, authentication trends, provider mix, and webhook reliability."
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div
            className="inline-flex max-w-full flex-wrap rounded-xl border border-brand-border bg-brand-surface p-1"
            role="group"
            aria-label="Date range"
          >
            {WINDOWS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={selectedWindow === item.id}
                disabled={refreshing}
                onClick={() => {
                  if (selectedWindow !== item.id) {
                    setLoading(true);
                    setReport(null);
                    setHoveredIdx(null);
                    setSelectedWindow(item.id);
                  }
                }}
                className={`cursor-pointer rounded-lg border-0 px-2.5 py-2 text-xs transition-colors duration-150 hover:text-brand-lime ${
                  selectedWindow === item.id
                    ? 'bg-brand-surface-card text-brand-lime shadow-xs'
                    : 'bg-transparent text-brand-text-secondary'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <RefreshButton
            onClick={() => void handleRefreshRollups()}
            loading={refreshing}
            disabled={loading}
            label="Refresh analytics"
          />
        </div>
      </SectionHeader>

      {loading && !report ? (
        <div role="status" className="grid grid-cols-[repeat(auto-fit,minmax(175px,1fr))] gap-3.5">
          <span className="sr-only">Loading environment analytics…</span>
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              aria-hidden="true"
              className="min-h-28 space-y-4 task-surface p-5 motion-safe:animate-pulse"
            >
              <div className="h-3 w-1/2 rounded bg-brand-surface-alt" />
              <div className="h-7 w-1/3 rounded bg-brand-surface-alt" />
              <div className="h-3 w-2/3 rounded bg-brand-surface-alt" />
            </div>
          ))}
        </div>
      ) : report ? (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(175px,1fr))] gap-3.5">
            <article className="flex flex-col gap-1 task-surface p-4">
              <span className="text-xs tracking-wider text-brand-text-secondary uppercase">
                Daily Active Users
              </span>
              <strong className="text-3xl leading-tight font-semibold text-brand-text-primary tabular-nums">
                {report.summary.dau.toLocaleString()}
              </strong>
              <span className="text-xs text-brand-text-secondary">
                MAU: {report.summary.mau.toLocaleString()}
              </span>
            </article>

            <article className="flex flex-col gap-1 task-surface p-4">
              <span className="text-xs tracking-wider text-brand-text-muted uppercase">
                New Registrations
              </span>
              <strong className="text-3xl leading-tight font-semibold text-brand-text-primary tabular-nums">
                {report.summary.registrations.toLocaleString()}
              </strong>
              <span className="text-xs text-brand-text-secondary">Window: {report.window}</span>
            </article>

            <article className="flex flex-col gap-1 task-surface p-4">
              <span className="text-xs tracking-wider text-brand-text-muted uppercase">
                Sign-In Success Rate
              </span>
              <strong className="text-3xl leading-tight font-semibold text-brand-text-primary tabular-nums">
                {signInSuccessRate === null ? '—' : `${signInSuccessRate}%`}
              </strong>
              <span className="text-xs text-brand-text-secondary">
                {report.summary.sign_in_success} ok / {report.summary.sign_in_failure} failed
              </span>
            </article>

            <article className="flex flex-col gap-1 task-surface p-4">
              <span className="text-xs tracking-wider text-brand-text-muted uppercase">
                Active Sessions
              </span>
              <strong className="text-3xl leading-tight font-semibold text-brand-text-primary tabular-nums">
                {report.summary.active_sessions.toLocaleString()}
              </strong>
              <span className="text-xs text-brand-text-secondary">
                Lockouts: {report.summary.lockouts}
              </span>
            </article>

            <article className="flex flex-col gap-1 task-surface p-4">
              <span className="text-xs tracking-wider text-brand-text-muted uppercase">
                API Requests
              </span>
              <strong className="text-3xl leading-tight font-semibold text-brand-text-primary tabular-nums">
                {(
                  report.summary.client_api_requests + report.summary.backend_api_requests
                ).toLocaleString()}
              </strong>
              <span className="text-xs text-brand-text-secondary">
                Client {report.summary.client_api_requests} · Backend{' '}
                {report.summary.backend_api_requests}
              </span>
            </article>

            <article className="flex flex-col gap-1 task-surface p-4">
              <span className="text-xs tracking-wider text-brand-text-muted uppercase">
                Webhook Reliability
              </span>
              <strong className="text-3xl leading-tight font-semibold text-brand-text-primary tabular-nums">
                {report.summary.webhook_success_rate}%
              </strong>
              <span className="text-xs text-brand-text-secondary">
                Avg {report.summary.webhook_avg_latency_ms}ms · DLQ{' '}
                {report.summary.webhook_deliveries_dead_letter}
              </span>
            </article>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-3.5 task-surface p-4.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="m-0 text-[0.96rem] text-brand-text-primary">
                    Authentication Activity
                  </h2>
                  <p className="mt-1 mb-0 text-xs text-brand-text-muted">
                    Successful vs failed sign-ins ({report.granularity} buckets)
                  </p>
                </div>
                <div className="flex gap-3 text-xs text-brand-text-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <i className="inline-block size-2 rounded-xs bg-chart" />
                    Success
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="inline-block size-2 rounded-xs bg-[#686868]" />
                    Failure
                  </span>
                </div>
              </div>

              <div className="w-full overflow-hidden">
                <svg
                  viewBox="0 0 600 180"
                  className="block h-45 w-full"
                  role="img"
                  aria-label="Authentication activity chart"
                >
                  <line
                    x1="0"
                    y1="160"
                    x2="600"
                    y2="160"
                    stroke="var(--color-brand-border)"
                    strokeWidth="1"
                  />
                  <line
                    x1="0"
                    y1="80"
                    x2="600"
                    y2="80"
                    stroke="var(--color-brand-border)"
                    strokeWidth="1"
                  />
                  {report.series.map((point, idx) => {
                    const slot = 600 / Math.max(1, report.series.length);
                    const barW = Math.max(4, slot - 4);
                    const okH = (point.sign_in_success / maxAuthPoint) * 144;
                    const failH = (point.sign_in_failure / maxAuthPoint) * 144;
                    return (
                      <g
                        key={point.bucket_start}
                        role="presentation"
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                      >
                        <rect
                          x={idx * slot + 2}
                          y={160 - okH - failH}
                          width={barW}
                          height={Math.max(0, failH)}
                          fill="#686868"
                        />
                        <rect
                          x={idx * slot + 2}
                          y={160 - okH}
                          width={barW}
                          height={Math.max(1, okH)}
                          fill="var(--color-chart)"
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>

              {hoveredIdx !== null && report.series[hoveredIdx] ? (
                <div className="flex flex-wrap gap-4 border-t border-brand-border pt-2 text-xs text-brand-text-secondary">
                  <span>
                    {formatBucketLabel(report.series[hoveredIdx].bucket_start, report.granularity)}
                  </span>
                  <span>
                    Success: <strong>{report.series[hoveredIdx].sign_in_success}</strong>
                  </span>
                  <span>
                    Failed: <strong>{report.series[hoveredIdx].sign_in_failure}</strong>
                  </span>
                  <span>
                    Registrations: <strong>{report.series[hoveredIdx].registrations}</strong>
                  </span>
                </div>
              ) : (
                <div className="border-t border-brand-border pt-2 text-xs text-brand-text-muted">
                  Hover over bars to inspect per-bucket sign-in and registration counts.
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3.5 task-surface p-4.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="m-0 text-[0.96rem] text-brand-text-primary">API Request Volume</h2>
                  <p className="mt-1 mb-0 text-xs text-brand-text-muted">
                    Client plane vs Backend sync plane requests
                  </p>
                </div>
                <div className="flex gap-3 text-xs text-brand-text-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <i className="inline-block size-2 rounded-xs bg-chart" />
                    Client
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="inline-block size-2 rounded-xs bg-[#727272]" />
                    Backend
                  </span>
                </div>
              </div>

              <div className="w-full overflow-hidden">
                <svg
                  viewBox="0 0 600 180"
                  className="block h-45 w-full"
                  role="img"
                  aria-label="API request volume chart"
                >
                  <line
                    x1="0"
                    y1="160"
                    x2="600"
                    y2="160"
                    stroke="var(--color-brand-border)"
                    strokeWidth="1"
                  />
                  <line
                    x1="0"
                    y1="80"
                    x2="600"
                    y2="80"
                    stroke="var(--color-brand-border)"
                    strokeWidth="1"
                  />
                  {report.series.map((point, idx) => {
                    const slot = 600 / Math.max(1, report.series.length);
                    const barW = Math.max(4, slot - 4);
                    const clientH = (point.client_api_requests / maxApiPoint) * 144;
                    const backendH = (point.backend_api_requests / maxApiPoint) * 144;
                    return (
                      <g key={point.bucket_start}>
                        <rect
                          x={idx * slot + 2}
                          y={160 - clientH - backendH}
                          width={barW}
                          height={Math.max(0, backendH)}
                          fill="#727272"
                        />
                        <rect
                          x={idx * slot + 2}
                          y={160 - clientH}
                          width={barW}
                          height={Math.max(1, clientH)}
                          fill="var(--color-chart)"
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-brand-border pt-2">
                <Button size="sm" onClick={() => onNavigate?.('audit')}>
                  Inspect Audit Logs
                </Button>
                <Button size="sm" onClick={() => onNavigate?.('webhooks')}>
                  Inspect Webhook Deliveries
                </Button>
                <Button size="sm" onClick={() => onNavigate?.('users')}>
                  Browse Users
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-3.5 task-surface p-4.5">
              <div>
                <h2 className="m-0 text-[0.96rem] text-brand-text-primary">
                  Authentication Provider Breakdown
                </h2>
                <p className="mt-1 mb-0 text-xs text-brand-text-muted">
                  Method distribution for successful sign-ins
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                {providerRows.map((row) => (
                  <div key={row.label} className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs text-brand-text-secondary">
                      <span>{row.label}</span>
                      <strong className="text-brand-text-primary">
                        {row.count} ({row.pct}%)
                      </strong>
                    </div>
                    <div className="h-2 overflow-hidden rounded border border-brand-border bg-brand-surface">
                      <div className="h-full bg-chart" style={{ width: `${row.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3.5 task-surface p-4.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="m-0 text-[0.96rem] text-brand-text-primary">
                    Security &amp; Failure Breakdown
                  </h2>
                  <p className="mt-1 mb-0 text-xs text-brand-text-muted">
                    Top failure events and anomaly indicators
                  </p>
                </div>
                {report.summary.refresh_reuse_detected > 0 ? (
                  <p className="text-sm font-medium text-brand-danger-text" role="status">
                    {report.summary.refresh_reuse_detected} token reuse alerts
                  </p>
                ) : null}
              </div>

              {report.summary.failure_reasons.length === 0 ? (
                <p className="m-0 text-xs text-brand-text-muted">
                  No authentication failure events recorded in this window.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {report.summary.failure_reasons.map((item) => (
                    <div
                      key={item.reason}
                      className="flex items-center justify-between rounded-md border border-brand-border bg-brand-surface px-3 py-2 text-xs"
                    >
                      <code>{item.reason}</code>
                      <strong>{item.count}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
