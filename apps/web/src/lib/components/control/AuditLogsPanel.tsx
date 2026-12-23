'use client';

import { controlField, controlTable } from '../controlStyles';
import { PanelError, PanelLoading } from './PanelLoading';

import { Fragment, useEffect, useState, type FormEvent } from 'react';
import { controlApi } from '$lib/api/control';
import type { AuditLogEntryDto, EnvironmentKind } from '$lib/api/types';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { Dropdown } from '$lib/components/Dropdown';
import { addToast } from '$lib/components/Toast';
import { exportAuditLogsToCsv, formatRelativeTimestamp } from '$lib/control/permissions';
import { SectionHeader } from './SectionHeader';

interface AuditLogsPanelProps {
  appId: string;
  envKind: EnvironmentKind;
}

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function AuditLogsPanel({ appId, envKind }: AuditLogsPanelProps) {
  const [logs, setLogs] = useState<AuditLogEntryDto[]>([]);
  const [total, setTotal] = useState(0);
  const limit = 30;
  const [offset, setOffset] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);

  const [queryText, setQueryText] = useState('');
  const [actorType, setActorType] = useState('all');
  const [resourceType, setResourceType] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [appliedFilters, setAppliedFilters] = useState({
    query: '',
    resourceType: '',
    fromDate: '',
    toDate: ''
  });

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await controlApi.listAuditLogs(appId, envKind, {
          q: appliedFilters.query.trim() || undefined,
          actor_type: actorType !== 'all' ? actorType : undefined,
          resource_type: appliedFilters.resourceType.trim() || undefined,
          from: appliedFilters.fromDate
            ? new Date(appliedFilters.fromDate).toISOString()
            : undefined,
          to: appliedFilters.toDate ? new Date(appliedFilters.toDate).toISOString() : undefined,
          limit,
          offset
        });
        if (!active) return;
        setLogs(res.logs);
        setTotal(res.total);
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load audit logs');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [appId, envKind, actorType, offset, appliedFilters]);

  function handleApply(e: FormEvent) {
    e.preventDefault();
    setOffset(0);
    setAppliedFilters({
      query: queryText,
      resourceType,
      fromDate,
      toDate
    });
  }

  function handleExportCsv() {
    triggerDownload(
      exportAuditLogsToCsv(logs),
      `audit-logs-${envKind}.csv`,
      'text/csv;charset=utf-8'
    );
    addToast('Exported audit logs as CSV', 'success');
  }

  function handleExportJson() {
    triggerDownload(
      JSON.stringify(logs, null, 2),
      `audit-logs-${envKind}.json`,
      'application/json'
    );
    addToast('Exported audit logs as JSON', 'success');
  }

  return (
    <section className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6" aria-label="Audit log explorer">
      <SectionHeader
        title="Audit Logs"
        description="Immutable environment-scoped trail of authentication, credential, webhook, and role mutations."
      >
        <div className="flex gap-2">
          <Button
            size="sm"
            disabled={loading || !!loadError || logs.length === 0}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
          <Button
            size="sm"
            disabled={loading || !!loadError || logs.length === 0}
            onClick={handleExportJson}
          >
            Export JSON
          </Button>
        </div>
      </SectionHeader>

      <form
        className="grid min-w-0 grid-cols-1 items-center gap-3 sm:grid-cols-2 xl:grid-cols-3 [&>button]:h-10"
        onSubmit={handleApply}
      >
        <input
          className={`${controlField} w-full`}
          type="search"
          value={queryText}
          onChange={(e) => setQueryText(e.currentTarget.value)}
          placeholder="Search event, actor ID, resource, metadata..."
          aria-label="Search audit logs"
        />
        <Dropdown
          label="Actor type"
          value={actorType}
          onChange={(value) => {
            setOffset(0);
            setActorType(value);
          }}
          options={[
            { value: 'all', label: 'All actors' },
            { value: 'developer', label: 'Developer' },
            { value: 'user', label: 'User' },
            { value: 'system', label: 'System' }
          ]}
        />
        <input
          className={`${controlField} w-full`}
          type="text"
          value={resourceType}
          onChange={(e) => setResourceType(e.currentTarget.value)}
          placeholder="Resource type"
          aria-label="Resource type"
        />
        <input
          className={`${controlField} w-full`}
          type="datetime-local"
          value={fromDate}
          onChange={(e) => setFromDate(e.currentTarget.value)}
          aria-label="From date"
        />
        <input
          className={`${controlField} w-full`}
          type="datetime-local"
          value={toDate}
          onChange={(e) => setToDate(e.currentTarget.value)}
          aria-label="To date"
        />
        <Button type="submit" size="sm">
          Apply
        </Button>
      </form>

      {loadError ? (
        <PanelError
          message={loadError}
          onRetry={() => setAppliedFilters((current) => ({ ...current }))}
        />
      ) : loading ? (
        <PanelLoading label="Loading audit events" />
      ) : logs.length === 0 ? (
        <div className="rounded-xl border border-brand-border bg-brand-surface-card p-10 text-center text-sm text-brand-text-secondary">
          No audit events match the active filters.
        </div>
      ) : (
        <div className="@container overflow-x-auto rounded-xl border border-brand-border bg-brand-surface-card">
          <table className={controlTable}>
            <thead>
              <tr>
                <th className="border-b border-brand-border px-4 py-3 text-xs text-brand-text-secondary">
                  Event
                </th>
                <th className="border-b border-brand-border px-4 py-3 text-xs text-brand-text-secondary">
                  Actor
                </th>
                <th className="border-b border-brand-border px-4 py-3 text-xs text-brand-text-secondary">
                  Resource
                </th>
                <th className="border-b border-brand-border px-4 py-3 text-xs text-brand-text-secondary">
                  IP
                </th>
                <th className="border-b border-brand-border px-4 py-3 text-xs text-brand-text-secondary">
                  Time
                </th>
                <th className="border-b border-brand-border px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <Fragment key={log.id}>
                  <tr>
                    <td className="border-b border-brand-border px-4 py-3 font-mono text-xs text-brand-text-primary">
                      {log.event}
                    </td>
                    <td
                      data-label="Actor"
                      className="border-b border-brand-border px-4 py-3 text-xs text-brand-text-secondary"
                    >
                      <Badge variant="neutral" size="sm">
                        {log.actor_type}
                      </Badge>
                    </td>
                    <td
                      data-label="Resource"
                      className="border-b border-brand-border px-4 py-3 font-mono text-xs text-brand-text-secondary"
                    >
                      {log.resource_type ?? '—'}
                    </td>
                    <td
                      data-label="IP"
                      className="border-b border-brand-border px-4 py-3 font-mono text-xs text-brand-text-secondary"
                    >
                      {log.ip_address ?? '—'}
                    </td>
                    <td
                      data-label="Time"
                      className="border-b border-brand-border px-4 py-3 text-xs text-brand-text-secondary"
                    >
                      {formatRelativeTimestamp(log.created_at)}
                    </td>
                    <td className="border-b border-brand-border px-4 py-3 text-right">
                      <button
                        type="button"
                        className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                        aria-expanded={expandedId === log.id}
                        onClick={() => setExpandedId((prev) => (prev === log.id ? null : log.id))}
                      >
                        {expandedId === log.id ? 'Hide' : 'Metadata'}
                      </button>
                    </td>
                  </tr>
                  {expandedId === log.id ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="border-b border-brand-border bg-brand-surface px-4 py-3"
                      >
                        <pre className="m-0 font-mono text-xs whitespace-pre-wrap text-brand-text-secondary">
                          {JSON.stringify(
                            {
                              id: log.id,
                              actor_id: log.actor_id,
                              resource_id: log.resource_id,
                              created_at: log.created_at,
                              metadata: log.metadata
                            },
                            null,
                            2
                          )}
                        </pre>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div hidden={!!loadError} className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-brand-text-secondary">
          Showing {total === 0 ? 0 : offset + 1}–{Math.min(offset + limit, total)} of {total}
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            disabled={loading || offset === 0}
            onClick={() => setOffset((prev) => Math.max(0, prev - limit))}
          >
            Previous
          </Button>
          <Button
            size="sm"
            disabled={loading || offset + limit >= total}
            onClick={() => setOffset((prev) => prev + limit)}
          >
            Next
          </Button>
        </div>
      </div>
    </section>
  );
}
