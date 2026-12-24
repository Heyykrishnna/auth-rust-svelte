'use client';

import { controlField, controlTable } from '../controlStyles';
import { PanelError, PanelLoading } from './PanelLoading';

import { Fragment, useEffect, useState, type FormEvent } from 'react';
import { controlApi } from '$lib/api/control';
import type { EnvironmentKind, WebhookDeliveryDto, WebhookEndpointViewDto } from '$lib/api/types';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { DeleteButton } from '$lib/components/DeleteButton';
import { SelectionRow } from '$lib/components/SelectionRow';
import { addToast } from '$lib/components/Toast';
import { formatRelativeTimestamp } from '$lib/control/permissions';
import { showOneTimeSecret } from '$lib/stores/control';
import { SectionHeader } from './SectionHeader';

interface WebhooksPanelProps {
  appId: string;
  envKind: EnvironmentKind;
  canMutate: boolean;
}

const ALL_EVENTS = [
  'user.created',
  'user.updated',
  'user.deleted',
  'user.suspended',
  'user.email_verified',
  'membership.created',
  'membership.updated',
  'membership.revoked',
  'session.created',
  'session.revoked',
  'role.assigned',
  'role.revoked',
  'webhook.test'
];

const DELIVERY_FILTERS = ['all', 'succeeded', 'retrying', 'failed', 'dead_letter'] as const;

export function WebhooksPanel({ appId, envKind, canMutate }: WebhooksPanelProps) {
  const [endpoints, setEndpoints] = useState<WebhookEndpointViewDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEndpointId, setSelectedEndpointId] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDeliveryDto[]>([]);
  const [deliveriesLoading, setDeliveriesLoading] = useState(false);
  const [deliveryFilter, setDeliveryFilter] = useState<(typeof DELIVERY_FILTERS)[number]>('all');
  const [expandedDeliveryId, setExpandedDeliveryId] = useState<string | null>(null);

  const [newUrl, setNewUrl] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    'user.created',
    'user.updated',
    'session.revoked'
  ]);
  const [creating, setCreating] = useState(false);

  const [replayFrom, setReplayFrom] = useState('');
  const [replayTo, setReplayTo] = useState('');
  const [replaying, setReplaying] = useState(false);

  const filteredDeliveries = deliveries.filter(
    (d) =>
      d.webhook_endpoint_id === selectedEndpointId &&
      (deliveryFilter === 'all' || d.status === deliveryFilter)
  );

  const [endpointError, setEndpointError] = useState('');
  const [deliveryError, setDeliveryError] = useState('');
  const [endpointRevision, setEndpointRevision] = useState(0);
  const [deliveryRevision, setDeliveryRevision] = useState(0);
  const refreshEndpoints = () => setEndpointRevision((value) => value + 1);
  const refreshDeliveries = () => setDeliveryRevision((value) => value + 1);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setEndpointError('');
      try {
        const list = await controlApi.listWebhooks(appId, envKind);
        if (!active) return;
        setEndpoints(list);
        setSelectedEndpointId((id) =>
          list.some((ep) => ep.id === id) ? id : (list[0]?.id ?? null)
        );
      } catch (error) {
        if (active)
          setEndpointError(error instanceof Error ? error.message : 'Failed to load webhooks');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [appId, envKind, endpointRevision]);

  useEffect(() => {
    if (!selectedEndpointId) return;
    let active = true;
    async function load(id: string) {
      setDeliveriesLoading(true);
      setDeliveryError('');
      try {
        const list = await controlApi.listWebhookDeliveries(appId, envKind, id, 50);
        if (active) setDeliveries(list);
      } catch (error) {
        if (active)
          setDeliveryError(error instanceof Error ? error.message : 'Failed to load deliveries');
      } finally {
        if (active) setDeliveriesLoading(false);
      }
    }
    void load(selectedEndpointId);
    return () => {
      active = false;
    };
  }, [appId, envKind, selectedEndpointId, deliveryRevision]);

  function selectEndpoint(id: string) {
    if (id === selectedEndpointId) {
      refreshDeliveries();
      return;
    }
    setExpandedDeliveryId(null);
    setDeliveries([]);
    setDeliveriesLoading(true);
    setSelectedEndpointId(id);
  }

  function toggleSubscribedEvent(evt: string) {
    setSelectedEvents((prev) =>
      prev.includes(evt) ? prev.filter((e) => e !== evt) : [...prev, evt]
    );
  }

  async function handleCreateEndpoint(e: FormEvent) {
    e.preventDefault();
    if (!canMutate) return;
    setCreating(true);
    try {
      const created = await controlApi.createWebhook(appId, envKind, {
        url: newUrl.trim(),
        description: newDescription.trim() || undefined,
        subscribed_events: selectedEvents
      });
      setNewUrl('');
      setNewDescription('');
      showOneTimeSecret({
        title: 'Webhook Signing Secret Created',
        secretKey: created.signing_secret
      });
      addToast('Webhook endpoint registered', 'success');
      refreshEndpoints();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to register webhook', 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleTogglePause(ep: WebhookEndpointViewDto) {
    if (!canMutate) return;
    const nextStatus = ep.status === 'active' ? 'paused' : 'active';
    try {
      await controlApi.updateWebhook(appId, envKind, ep.id, { status: nextStatus });
      addToast(`Endpoint ${nextStatus}`, 'info');
      refreshEndpoints();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to update endpoint', 'error');
    }
  }

  async function handleRotateSecret(ep: WebhookEndpointViewDto) {
    if (!canMutate) return;
    try {
      const rotated = await controlApi.rotateWebhookSecret(appId, envKind, ep.id, 24);
      showOneTimeSecret({
        title: 'Rotated Webhook Signing Secret (24h Grace Window)',
        secretKey: rotated.signing_secret
      });
      addToast('Signing secret rotated with 24h dual-secret window', 'success');
      refreshEndpoints();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to rotate secret', 'error');
    }
  }

  async function handleTestPing(ep: WebhookEndpointViewDto) {
    if (!canMutate) return;
    try {
      if (selectedEndpointId !== ep.id) selectEndpoint(ep.id);
      await controlApi.sendTestWebhook(appId, envKind, ep.id);
      addToast('Queued webhook.test delivery', 'success');
      refreshDeliveries();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to queue test event', 'error');
    }
  }

  async function handleDelete(ep: WebhookEndpointViewDto) {
    if (!canMutate) return;
    try {
      await controlApi.deleteWebhook(appId, envKind, ep.id);
      addToast('Webhook endpoint deleted', 'info');
      refreshEndpoints();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to delete endpoint', 'error');
    }
  }

  async function handleReplayOne(delivery: WebhookDeliveryDto) {
    if (!canMutate || !selectedEndpointId) return;
    try {
      await controlApi.replayWebhookDelivery(appId, envKind, selectedEndpointId, delivery.id);
      addToast('Delivery queued for replay', 'success');
      refreshDeliveries();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Replay failed', 'error');
    }
  }

  async function handleReplayRange(e: FormEvent) {
    e.preventDefault();
    if (!canMutate || !selectedEndpointId || !replayFrom || !replayTo) return;
    setReplaying(true);
    try {
      const res = await controlApi.replayWebhookRange(appId, envKind, selectedEndpointId, {
        from: new Date(replayFrom).toISOString(),
        to: new Date(replayTo).toISOString()
      });
      addToast(`Replayed ${res.replayed_count} event(s)`, 'success');
      refreshDeliveries();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Range replay failed', 'error');
    } finally {
      setReplaying(false);
    }
  }

  return (
    <section
      className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6"
      aria-label="Webhooks and sync operations"
    >
      <SectionHeader
        title="Webhooks & Sync"
        description="Manage signed webhook endpoints, rotate HMAC secrets, inspect delivery attempts, and replay dead-letter queues."
      />

      <div className="flex flex-col gap-4 task-surface p-5">
        <h2 className="m-0 text-base font-semibold text-brand-text-primary">
          Register Webhook Endpoint
        </h2>
        <form className="flex flex-col gap-3.5" onSubmit={(e) => void handleCreateEndpoint(e)}>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-[1.4fr_1fr]">
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-xs text-brand-text-secondary">Endpoint URL</span>
              <input
                type="url"
                className={controlField}
                value={newUrl}
                onChange={(e) => setNewUrl(e.currentTarget.value)}
                placeholder="https://app.example.com/api/webhooks/auth"
                required
                disabled={!canMutate}
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-xs text-brand-text-secondary">Description</span>
              <input
                type="text"
                className={controlField}
                value={newDescription}
                onChange={(e) => setNewDescription(e.currentTarget.value)}
                placeholder="Production DB sync consumer"
                disabled={!canMutate}
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ALL_EVENTS.map((evt) => (
              <SelectionRow
                key={evt}
                label={evt}
                checked={selectedEvents.includes(evt)}
                disabled={!canMutate}
                onChange={() => toggleSubscribedEvent(evt)}
              />
            ))}
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={creating} disabled={!canMutate || creating}>
              Add Endpoint
            </Button>
          </div>
        </form>
      </div>

      <div className="flex flex-col gap-4 task-surface p-5">
        <h2 className="m-0 text-base font-semibold text-brand-text-primary">
          Configured Endpoints ({endpoints.length})
        </h2>
        {endpointError ? (
          <PanelError message={endpointError} onRetry={refreshEndpoints} />
        ) : loading && endpoints.length === 0 ? (
          <PanelLoading label="Loading webhook endpoints" />
        ) : endpoints.length === 0 ? (
          <p className="m-0 text-xs text-brand-text-secondary">
            No webhook endpoints registered in this environment.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {endpoints.map((ep) => (
              <div
                key={ep.id}
                className={`flex flex-col gap-3 task-surface p-4 ${
                  selectedEndpointId === ep.id ? 'border-action' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <button
                    type="button"
                    className="flex min-w-0 cursor-pointer flex-col gap-1 border-0 bg-transparent p-0 text-left wrap-anywhere"
                    aria-pressed={selectedEndpointId === ep.id}
                    onClick={() => selectEndpoint(ep.id)}
                  >
                    <code className="text-sm text-brand-text-primary">{ep.url}</code>
                    <span className="text-xs text-brand-text-secondary">
                      {ep.description || 'No description'}
                    </span>
                  </button>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge
                      variant={
                        ep.status === 'active'
                          ? 'success'
                          : ep.status === 'paused'
                            ? 'warning'
                            : 'danger'
                      }
                      size="sm"
                      dot
                    >
                      {ep.status}
                    </Badge>
                    {ep.previous_secret_expires_at ? (
                      <Badge variant="warning" size="sm">
                        Dual-secret grace active
                      </Badge>
                    ) : null}
                    {ep.consecutive_failures > 0 ? (
                      <Badge variant="danger" size="sm">
                        {ep.consecutive_failures} failures
                      </Badge>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ep.subscribed_events.map((evt) => (
                    <span
                      key={evt}
                      className="rounded border border-brand-border bg-brand-surface-card px-2 py-0.5 font-mono text-[11px] text-brand-text-secondary"
                    >
                      {evt}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={!canMutate} onClick={() => void handleTestPing(ep)}>
                    Send Test Event
                  </Button>
                  <Button
                    size="sm"
                    disabled={!canMutate}
                    onClick={() => void handleRotateSecret(ep)}
                  >
                    Rotate Secret
                  </Button>
                  <Button
                    size="sm"
                    disabled={!canMutate}
                    onClick={() => void handleTogglePause(ep)}
                  >
                    {ep.status === 'active' ? 'Pause' : 'Resume'}
                  </Button>
                  <DeleteButton
                    label="Delete webhook"
                    disabled={!canMutate}
                    onClick={() => void handleDelete(ep)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedEndpointId && !endpointError ? (
        <div className="flex flex-col gap-4 task-surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="m-0 text-base font-semibold text-brand-text-primary">
                Delivery Log &amp; Recovery
              </h2>
              <p className="mt-1 mb-0 text-xs text-brand-text-secondary">
                Inspect delivery status codes, latencies, and replay failed or dead-letter events.
              </p>
            </div>

            <div className="inline-flex max-w-full flex-wrap rounded-xl border border-brand-border bg-brand-surface p-1">
              {DELIVERY_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  aria-pressed={deliveryFilter === st}
                  onClick={() => setDeliveryFilter(st)}
                  className={`cursor-pointer rounded-lg border-0 px-2.5 py-2 text-xs capitalize transition-colors duration-150 hover:text-brand-lime ${
                    deliveryFilter === st
                      ? 'bg-brand-surface-card text-brand-lime shadow-xs'
                      : 'bg-transparent text-brand-text-secondary'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <form
            className="flex flex-wrap items-end gap-3 rounded-lg border border-brand-border bg-brand-surface p-3.5"
            onSubmit={(e) => void handleReplayRange(e)}
          >
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-xs text-brand-text-secondary">Bulk Replay From</span>
              <input
                type="datetime-local"
                className={controlField}
                value={replayFrom}
                onChange={(e) => setReplayFrom(e.currentTarget.value)}
                disabled={!canMutate}
                required
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-xs text-brand-text-secondary">Bulk Replay To</span>
              <input
                type="datetime-local"
                className={controlField}
                value={replayTo}
                onChange={(e) => setReplayTo(e.currentTarget.value)}
                disabled={!canMutate}
                required
              />
            </label>
            <Button type="submit" loading={replaying} disabled={!canMutate || replaying}>
              Replay Time Window
            </Button>
          </form>

          {deliveryError ? (
            <PanelError message={deliveryError} onRetry={refreshDeliveries} />
          ) : deliveriesLoading ? (
            <PanelLoading label="Loading deliveries" />
          ) : filteredDeliveries.length === 0 ? (
            <p className="m-0 text-xs text-brand-text-secondary">
              No deliveries match the current filter.
            </p>
          ) : (
            <div className="@container overflow-x-auto rounded-lg border border-brand-border">
              <table className={controlTable}>
                <thead>
                  <tr>
                    <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5 text-xs text-brand-text-secondary">
                      Status
                    </th>
                    <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5 text-xs text-brand-text-secondary">
                      HTTP
                    </th>
                    <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5 text-xs text-brand-text-secondary">
                      Attempt
                    </th>
                    <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5 text-xs text-brand-text-secondary">
                      Latency
                    </th>
                    <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5 text-xs text-brand-text-secondary">
                      Event ID
                    </th>
                    <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5 text-xs text-brand-text-secondary">
                      Time
                    </th>
                    <th className="border-b border-brand-border bg-brand-surface px-3.5 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {filteredDeliveries.map((d) => (
                    <Fragment key={d.id}>
                      <tr>
                        <td className="border-b border-brand-border px-3.5 py-3 text-xs">
                          <Badge
                            variant={
                              d.status === 'succeeded'
                                ? 'success'
                                : d.status === 'dead_letter' || d.status === 'failed'
                                  ? 'danger'
                                  : 'warning'
                            }
                            size="sm"
                            dot
                          >
                            {d.status}
                          </Badge>
                        </td>
                        <td
                          data-label="HTTP"
                          className="border-b border-brand-border px-3.5 py-3 font-mono text-xs text-brand-text-secondary"
                        >
                          {d.response_status ?? '—'}
                        </td>
                        <td
                          data-label="Attempt"
                          className="border-b border-brand-border px-3.5 py-3 font-mono text-xs text-brand-text-secondary"
                        >
                          #{d.attempt_number}
                        </td>
                        <td
                          data-label="Latency"
                          className="border-b border-brand-border px-3.5 py-3 font-mono text-xs text-brand-text-secondary"
                        >
                          {d.latency_ms !== null ? `${d.latency_ms}ms` : '—'}
                        </td>
                        <td
                          data-label="Event ID"
                          className="border-b border-brand-border px-3.5 py-3 font-mono text-xs text-brand-text-secondary"
                        >
                          {d.outbox_event_id.slice(0, 8)}...
                        </td>
                        <td
                          data-label="Time"
                          className="border-b border-brand-border px-3.5 py-3 text-xs text-brand-text-secondary"
                        >
                          {formatRelativeTimestamp(d.created_at)}
                        </td>
                        <td className="border-b border-brand-border px-3.5 py-3">
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                              onClick={() =>
                                setExpandedDeliveryId((prev) => (prev === d.id ? null : d.id))
                              }
                            >
                              {expandedDeliveryId === d.id ? 'Hide' : 'Inspect'}
                            </button>
                            <button
                              type="button"
                              className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                              disabled={!canMutate}
                              onClick={() => void handleReplayOne(d)}
                            >
                              Replay
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expandedDeliveryId === d.id ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="border-b border-brand-border bg-brand-surface px-4 py-3"
                          >
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                              <div>
                                <span className="mb-1.5 block text-[11px] text-brand-text-secondary uppercase">
                                  Request Headers
                                </span>
                                <pre className="m-0 max-h-45 overflow-y-auto text-xs wrap-break-word whitespace-pre-wrap text-brand-text-secondary">
                                  {JSON.stringify(d.request_headers ?? {}, null, 2)}
                                </pre>
                              </div>
                              <div>
                                <span className="mb-1.5 block text-[11px] text-brand-text-secondary uppercase">
                                  Response Body Excerpt
                                </span>
                                <pre className="m-0 max-h-45 overflow-y-auto text-xs wrap-break-word whitespace-pre-wrap text-brand-text-secondary">
                                  {d.response_body_excerpt || '(empty response)'}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
