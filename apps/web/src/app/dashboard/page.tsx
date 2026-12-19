'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '$lib/components/Card';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { useResolvedAuth } from '$lib/stores/auth';
import { formatUserDisplayName, getUserInitials } from '$lib/auth/session';
import { sessionsApi } from '$lib/api/sessions';

function formatDate(iso: string | undefined): string {
  if (!iso) return 'N/A';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch {
    return iso;
  }
}

export default function DashboardPage() {
  const authState = useResolvedAuth();
  const [activeSessionCount, setActiveSessionCount] = useState<number | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(false);

  useEffect(() => {
    document.title = 'Dashboard — Signet';
  }, []);

  useEffect(() => {
    if (!authState.isAuthenticated) return;
    let active = true;

    async function fetchSessions() {
      setLoadingSessions(true);
      try {
        const sessions = await sessionsApi.listSessions();
        if (active) setActiveSessionCount(sessions.length);
      } catch {
        if (active) setActiveSessionCount(null);
      } finally {
        if (active) setLoadingSessions(false);
      }
    }

    void fetchSessions();
    return () => {
      active = false;
    };
  }, [authState.isAuthenticated]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 pb-16 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-5 border-b border-brand-border pb-6">
        <div className="flex min-w-0 items-center gap-4">
          <div className="hidden size-14 shrink-0 items-center justify-center rounded-full bg-brand-lime font-heading text-2xl font-bold text-brand-lime-ink select-none sm:flex">
            {getUserInitials(authState.user)}
          </div>
          <div className="flex flex-col">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {authState.isAdmin ? (
                <Badge variant="purple" dot>
                  Administrator
                </Badge>
              ) : (
                <Badge variant="primary" dot>
                  Standard User
                </Badge>
              )}
              {authState.user?.email_verified ? (
                <Badge variant="success">Email Verified</Badge>
              ) : (
                <Badge variant="warning">Email Unverified</Badge>
              )}
            </div>
            <h1 className="mt-0 mb-1.5 font-display text-2xl font-bold tracking-tight text-brand-text-primary sm:text-3xl">
              Welcome, {formatUserDisplayName(authState.user)}
            </h1>
            <p className="m-0 max-w-xl text-sm leading-relaxed text-brand-text-secondary">
              Review your account security and manage signed-in devices.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button href="/settings">Manage Settings</Button>
          {authState.isAdmin && <Button href="/admin">Admin Console →</Button>}
        </div>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="flex items-start gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5">
              <span className="font-mono text-xs font-bold text-brand-lime">SEC</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold tracking-wider text-brand-text-muted uppercase">
                Security State
              </span>
              <span className="text-xl font-bold text-emerald-400">Protected</span>
              <span className="text-xs text-brand-text-subtle">Argon2id + SameSite Cookies</span>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-start gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5">
              <span className="font-mono text-xs font-bold text-brand-lime">SES</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold tracking-wider text-brand-text-muted uppercase">
                Active Devices
              </span>
              <span className="text-xl font-bold text-brand-text-primary">
                {loadingSessions ? (
                  <span
                    role="status"
                    className="block h-7 w-16 rounded bg-brand-surface-alt motion-safe:animate-pulse"
                  >
                    <span className="sr-only">Loading devices</span>
                  </span>
                ) : activeSessionCount !== null ? (
                  `${activeSessionCount} ${activeSessionCount === 1 ? 'Device' : 'Devices'}`
                ) : (
                  'Unavailable'
                )}
              </span>
              <span className="text-xs text-brand-text-subtle">
                <Link href="/settings" className="text-brand-lime hover:underline">
                  Manage sessions →
                </Link>
              </span>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-start gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5">
              <span className="font-mono text-xs font-bold text-brand-lime">RBAC</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold tracking-wider text-brand-text-muted uppercase">
                Assigned Roles
              </span>
              <span className="text-xl font-bold text-brand-text-primary">
                {authState.roles.length > 0 ? authState.roles.join(', ') : 'user'}
              </span>
              <span className="text-xs text-brand-text-subtle">Role-Based Access Control</span>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-start gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5">
              <span className="font-mono text-xs font-bold text-brand-lime">DATE</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold tracking-wider text-brand-text-muted uppercase">
                Member Since
              </span>
              <span className="font-mono text-xl font-bold text-brand-text-primary">
                {formatDate(authState.user?.created_at)}
              </span>
              <span className="text-xs text-brand-text-subtle">
                Status: {authState.user?.status || 'active'}
              </span>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card
            title="Identity & Permissions"
            subtitle="Details resolved directly from backend Rust API tokens"
            footer={
              <>
                <span className="text-xs text-brand-text-muted">
                  Need to update your credentials?
                </span>
                <Button size="sm" href="/settings">
                  Edit Profile in Settings →
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-white/5 py-2">
                <span className="text-sm text-brand-text-secondary">User Identifier (UUID)</span>
                <span className="font-mono text-sm font-medium text-brand-text-primary">
                  {authState.user?.id || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-white/5 py-2">
                <span className="text-sm text-brand-text-secondary">Primary Email</span>
                <span className="text-sm font-medium text-brand-text-primary">
                  {authState.user?.email || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-white/5 py-2">
                <span className="text-sm text-brand-text-secondary">Display Name</span>
                <span className="text-sm font-medium text-brand-text-primary">
                  {authState.user?.display_name || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-sm text-brand-text-secondary">Effective Permissions</span>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {authState.permissions.length > 0 ? (
                    authState.permissions.map((perm) => (
                      <Badge key={perm} variant="neutral" size="sm">
                        {perm}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-xs text-brand-text-subtle">Inherited based on role</span>
                  )}
                </div>
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card title="Frontend Architecture" subtitle="Clean architectural boundaries">
            <div className="flex flex-col items-center gap-3 rounded-xl border border-white/5 bg-black/30 p-5">
              <div className="flex w-full items-center gap-3 rounded-lg border border-white/5 bg-white/[0.03] p-3">
                <div className="rounded bg-white/10 px-2 py-0.5 text-xs font-bold whitespace-nowrap text-white uppercase">
                  Frontend
                </div>
                <p className="m-0 text-xs text-zinc-300">
                  Next.js 16 App Router (`src/app`, `src/lib/api`, `src/lib/auth`, `src/proxy.ts`)
                </p>
              </div>
              <div className="text-xs font-semibold text-brand-lime">
                ↓ REST HTTP (JSON + HttpOnly Cookies)
              </div>
              <div className="flex w-full items-center gap-3 rounded-lg border border-brand-lime/30 bg-brand-lime/10 p-3">
                <div className="rounded bg-brand-lime px-2 py-0.5 font-heading text-xs font-bold whitespace-nowrap text-brand-lime-ink uppercase">
                  Rust Auth API
                </div>
                <p className="m-0 text-xs text-zinc-200">
                  Axum Microservice (Business logic, token issuance, session validation, RBAC)
                </p>
              </div>
              <div className="text-xs font-semibold text-brand-lime">
                ↓ Internal Isolated Backing Services
              </div>
              <div className="flex w-full gap-3">
                <div className="flex flex-1 items-center gap-2 rounded-md border border-white/5 bg-white/[0.02] p-2.5 text-xs text-brand-text-secondary">
                  <span className="font-mono font-bold text-brand-lime">PG</span>
                  <span>PostgreSQL (Persistence)</span>
                </div>
                <div className="flex flex-1 items-center gap-2 rounded-md border border-white/5 bg-white/[0.02] p-2.5 text-xs text-brand-text-secondary">
                  <span className="font-mono font-bold text-brand-lime">RD</span>
                  <span>Redis (Session Store &amp; Cache)</span>
                </div>
              </div>
            </div>
            <p className="m-0 mt-4 text-xs leading-relaxed text-brand-text-secondary">
              Your Next.js frontend never touches PostgreSQL or Redis directly. It strictly consumes
              standard endpoints exposed by the Rust API layer.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
