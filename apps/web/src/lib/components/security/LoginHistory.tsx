'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '$lib/api/client';
import { securityApi } from '$lib/api/security';
import type { LoginHistoryEntry } from '$lib/api/types';
import { Badge } from '$lib/components/Badge';
import { Card } from '$lib/components/Card';
import { RefreshButton } from '$lib/components/RefreshButton';
import { addToast } from '$lib/components/Toast';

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

function formatEvent(event: string): string {
  return event
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function LoginHistory() {
  const [history, setHistory] = useState<LoginHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const data = await securityApi.getLoginHistory(30);
      setHistory(data);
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
        const data = await securityApi.getLoginHistory(30);
        if (active) setHistory(data);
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

  return (
    <Card
      title="Login History & Audit Trail"
      subtitle="Cryptographically logged authentication attempts and session origin telemetry"
      headerActions={
        <RefreshButton
          onClick={() => void loadHistory()}
          loading={loading}
          label="Refresh authentication history"
        />
      }
    >
      {loading && history.length === 0 ? (
        <div className="py-8 text-center text-sm text-brand-text-muted">
          Loading login history...
        </div>
      ) : history.length === 0 ? (
        <div className="py-8 text-center text-sm text-brand-text-muted">
          No historical login records found.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-brand-border font-medium text-brand-text-muted">
                <th className="px-3 py-2.5">Event</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Device / Client</th>
                <th className="px-3 py-2.5">IP &amp; Location</th>
                <th className="px-3 py-2.5">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {history.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-white/[0.02]">
                  <td className="px-3 py-3 font-semibold whitespace-nowrap text-brand-text-primary">
                    <div className="flex items-center gap-2">
                      <span>{formatEvent(item.event)}</span>
                      {item.suspicious ? (
                        <Badge variant="danger" size="sm">
                          Suspicious
                        </Badge>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    {item.status === 'Success' ? (
                      <Badge variant="success" size="sm" dot>
                        Success
                      </Badge>
                    ) : (
                      <Badge variant="danger" size="sm" dot>
                        Failed
                      </Badge>
                    )}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-brand-text-secondary">
                    {item.device_name || 'Unknown Browser'}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-brand-text-muted">
                    <div className="flex flex-col">
                      <span className="font-mono text-brand-text-secondary">
                        {item.ip_address || '127.0.0.1'}
                      </span>
                      <span className="text-[10px] text-brand-text-subtle">
                        {item.location || 'Local Network'}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-[11px] whitespace-nowrap text-brand-text-muted">
                    {formatTime(item.timestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
