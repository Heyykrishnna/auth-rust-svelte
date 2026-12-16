'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '$lib/api/client';
import { securityApi } from '$lib/api/security';
import { sessionsApi } from '$lib/api/sessions';
import type { SessionItem } from '$lib/api/types';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { Card } from '$lib/components/Card';
import { DeleteButton } from '$lib/components/DeleteButton';
import { Modal } from '$lib/components/Modal';
import { RefreshButton } from '$lib/components/RefreshButton';
import { addToast } from '$lib/components/Toast';
import { StepUpModal } from './StepUpModal';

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

function parseDevice(ua: string | null): string {
  if (!ua) return 'Unknown Device';
  if (ua.includes('Macintosh')) return 'macOS Device';
  if (ua.includes('Windows')) return 'Windows PC';
  if (ua.includes('Linux')) return 'Linux Device';
  if (ua.includes('iPhone')) return 'iPhone';
  if (ua.includes('iPad')) return 'iPad';
  if (ua.includes('Android')) return 'Android Device';
  return 'Web Client';
}

export function ActiveSessions() {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [sessionToRevoke, setSessionToRevoke] = useState<SessionItem | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [revokingAllOthers, setRevokingAllOthers] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await sessionsApi.listSessions();
      setSessions(data);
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
        const data = await sessionsApi.listSessions();
        if (active) setSessions(data);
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

  async function executeRevokeSession() {
    if (!sessionToRevoke) return;
    setRevoking(true);
    const targetId = sessionToRevoke.id;
    try {
      await sessionsApi.revokeSession(targetId);
      setSessions((prev) => prev.filter((s) => s.id !== targetId));
      addToast('Session revoked successfully', 'success');
      setSessionToRevoke(null);
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to revoke session', 'error');
      }
    } finally {
      setRevoking(false);
    }
  }

  async function handleStepUpSuccess(token: string) {
    setStepUpOpen(false);
    setRevokingAllOthers(true);
    try {
      await securityApi.revokeOtherSessions(token);
      await loadSessions();
      addToast('All other active sessions have been terminated', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to revoke other sessions', 'error');
      }
    } finally {
      setRevokingAllOthers(false);
    }
  }

  return (
    <>
      <Card
        title="Active Login Sessions"
        subtitle="Connected clients currently authorized with valid session refresh tokens"
        headerActions={
          <div className="flex items-center gap-2">
            {sessions.some((s) => !s.is_current) ? (
              <Button
                size="sm"
                variant="danger"
                onClick={() => setStepUpOpen(true)}
                loading={revokingAllOthers}
                disabled={revokingAllOthers}
              >
                Revoke Other Sessions
              </Button>
            ) : null}
            <RefreshButton
              onClick={() => void loadSessions()}
              loading={loading}
              label="Refresh active sessions"
            />
          </div>
        }
      >
        {loading && sessions.length === 0 ? (
          <div className="py-8 text-center text-sm text-brand-text-muted">
            Loading active sessions...
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-8 text-center text-sm text-brand-text-muted">
            No active sessions detected.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {sessions.map((session) => (
              <div
                key={session.id}
                className={`flex items-center justify-between rounded-xl border p-4 ${
                  session.is_current
                    ? 'border-emerald-500/40 bg-emerald-950/10'
                    : 'border-brand-border bg-brand-surface-card'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 font-mono text-xs font-bold text-brand-lime">
                    SES
                  </div>
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-brand-text-primary">
                        {parseDevice(session.user_agent)}
                      </span>
                      {session.is_current ? (
                        <Badge variant="success" size="sm" dot>
                          Current Session
                        </Badge>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-brand-text-muted">
                      <span>IP: {session.ip_address || '127.0.0.1'}</span>
                      <span>•</span>
                      <span>Last active: {formatTime(session.last_used_at)}</span>
                    </div>
                    {session.user_agent ? (
                      <div className="max-w-md truncate text-[11px] text-brand-text-subtle">
                        {session.user_agent}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div>
                  {!session.is_current ? (
                    <DeleteButton
                      label="Revoke session"
                      onClick={() => setSessionToRevoke(session)}
                    />
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={sessionToRevoke !== null}
        title="Revoke Active Session?"
        description="This action will invalidate the refresh token on that device immediately, signing it out from the API."
        confirmText="Revoke Session"
        variant="danger"
        loading={revoking}
        onConfirm={() => void executeRevokeSession()}
        onCancel={() => setSessionToRevoke(null)}
      />

      <StepUpModal
        open={stepUpOpen}
        title="Step-Up: Revoke All Other Sessions"
        description="Confirm your password or authenticator code to sign out all other active sessions across your devices."
        onSuccess={(token) => void handleStepUpSuccess(token)}
        onCancel={() => setStepUpOpen(false)}
      />
    </>
  );
}
