'use client';

import { controlField, controlTable } from '../controlStyles';
import { Inspector } from './Inspector';
import { PanelError, PanelLoading } from './PanelLoading';

import { useEffect, useRef, useState } from 'react';
import { controlApi } from '$lib/api/control';
import type {
  EnvironmentKind,
  EnvironmentUserDetailDto,
  EnvironmentUserListItemDto
} from '$lib/api/types';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { SelectionRow } from '$lib/components/SelectionRow';
import { addToast } from '$lib/components/Toast';
import { formatRelativeTimestamp, getInitials } from '$lib/control/permissions';
import { SectionHeader } from './SectionHeader';

interface UsersDirectoryPanelProps {
  appId: string;
  envKind: EnvironmentKind;
  canMutate: boolean;
}

export function UsersDirectoryPanel({ appId, envKind, canMutate }: UsersDirectoryPanelProps) {
  const [users, setUsers] = useState<EnvironmentUserListItemDto[]>([]);
  const [total, setTotal] = useState(0);
  const limit = 20;
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);

  const [statusTab, setStatusTab] = useState<'all' | 'active' | 'suspended' | 'unverified'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [selectedUser, setSelectedUser] = useState<EnvironmentUserDetailDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const detailRequest = useRef(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [editExternalId, setEditExternalId] = useState('');
  const [editPublicMeta, setEditPublicMeta] = useState('{}');
  const [editPrivateMeta, setEditPrivateMeta] = useState('{}');
  const [metaError, setMetaError] = useState('');

  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await controlApi.listUsers(appId, envKind, {
          q: debouncedQuery.trim() || undefined,
          status: statusTab === 'active' || statusTab === 'suspended' ? statusTab : undefined,
          email_verified: statusTab === 'unverified' ? false : undefined,
          role: roleFilter.trim() || undefined,
          limit,
          offset
        });
        if (!active) return;
        setUsers(res.users);
        setTotal(res.total);
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load users');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [revision, appId, envKind, debouncedQuery, statusTab, roleFilter, offset]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  function handleSearchChange(value: string) {
    setSearchInput(value);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      setOffset(0);
      setDebouncedQuery(value);
    }, 250);
  }

  function closeDetail() {
    detailRequest.current += 1;
    setDrawerOpen(false);
  }

  async function openUserDetail(appUserId: string) {
    setSelectedUser(null);
    const request = ++detailRequest.current;
    setDrawerOpen(true);
    setDetailLoading(true);
    setMetaError('');
    try {
      const detail = await controlApi.getUserDetail(appId, envKind, appUserId);
      if (request !== detailRequest.current) return;
      setSelectedUser(detail);
      setEditExternalId(detail.external_id ?? '');
      setEditPublicMeta(JSON.stringify(detail.public_metadata ?? {}, null, 2));
      setEditPrivateMeta(JSON.stringify(detail.private_metadata ?? {}, null, 2));
    } catch (err) {
      if (request !== detailRequest.current) return;
      addToast(err instanceof Error ? err.message : 'Failed to load user details', 'error');
      setDrawerOpen(false);
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }

  async function saveMetadata() {
    if (!selectedUser || !canMutate) return;
    setMetaError('');
    let parsedPublic: Record<string, unknown>;
    let parsedPrivate: Record<string, unknown>;
    try {
      parsedPublic = JSON.parse(editPublicMeta || '{}') as Record<string, unknown>;
      parsedPrivate = JSON.parse(editPrivateMeta || '{}') as Record<string, unknown>;
    } catch {
      setMetaError('Metadata must be valid JSON objects.');
      return;
    }
    const request = detailRequest.current;
    setBusyAction(true);
    try {
      await controlApi.updateUserMetadata(appId, envKind, selectedUser.app_user_id, {
        external_id: editExternalId.trim() || null,
        public_metadata: parsedPublic,
        private_metadata: parsedPrivate
      });
      addToast('User metadata updated', 'success');
      if (request === detailRequest.current) await openUserDetail(selectedUser.app_user_id);
      refresh();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to update metadata', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function toggleRole(role: string) {
    if (!selectedUser || !canMutate) return;
    const hasRole = selectedUser.roles.includes(role);
    const request = detailRequest.current;
    setBusyAction(true);
    try {
      await controlApi.updateUserRole(appId, envKind, selectedUser.app_user_id, {
        role,
        action: hasRole ? 'revoke' : 'assign'
      });
      addToast(hasRole ? `Revoked role '${role}'` : `Assigned role '${role}'`, 'success');
      if (request === detailRequest.current) await openUserDetail(selectedUser.app_user_id);
      refresh();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to update role', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function toggleSuspend() {
    if (!selectedUser || !canMutate) return;
    const request = detailRequest.current;
    setBusyAction(true);
    try {
      if (selectedUser.status === 'suspended') {
        await controlApi.restoreUser(appId, envKind, selectedUser.app_user_id);
        addToast('User restored in this environment', 'success');
      } else {
        await controlApi.suspendUser(
          appId,
          envKind,
          selectedUser.app_user_id,
          'Suspended via Developer Dashboard'
        );
        addToast('User suspended and active sessions revoked', 'warning');
      }
      if (request === detailRequest.current) await openUserDetail(selectedUser.app_user_id);
      refresh();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Status update failed', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function triggerPasswordReset() {
    if (!selectedUser || !canMutate) return;
    const request = detailRequest.current;
    setBusyAction(true);
    try {
      const res = await controlApi.triggerPasswordReset(appId, envKind, selectedUser.app_user_id);
      addToast(`Password reset triggered for ${res.email}`, 'info');
      if (request === detailRequest.current) await openUserDetail(selectedUser.app_user_id);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to trigger password reset', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function revokeAllSessions() {
    if (!selectedUser || !canMutate) return;
    const request = detailRequest.current;
    setBusyAction(true);
    try {
      const res = await controlApi.revokeAllUserSessions(appId, envKind, selectedUser.app_user_id);
      addToast(`Revoked ${res.revoked_sessions} active session(s)`, 'info');
      if (request === detailRequest.current) await openUserDetail(selectedUser.app_user_id);
      refresh();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to revoke sessions', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function revokeSingleSession(sessionId: string) {
    if (!selectedUser || !canMutate) return;
    const request = detailRequest.current;
    setBusyAction(true);
    try {
      await controlApi.revokeSession(appId, envKind, sessionId);
      addToast('Session revoked', 'info');
      if (request === detailRequest.current) await openUserDetail(selectedUser.app_user_id);
      refresh();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to revoke session', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <>
      <section
        className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6"
        aria-label="Users and sessions directory"
      >
        <SectionHeader
          title="Users"
          description={`${total.toLocaleString()} ${total === 1 ? 'user' : 'users'} in ${envKind} · click any record to inspect sessions, metadata, and roles`}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex max-w-full flex-wrap gap-1 rounded-lg border border-brand-border bg-brand-surface-card p-1"
            role="tablist"
            aria-label="User status filter"
          >
            {(
              [
                ['all', 'All users'],
                ['active', 'Active'],
                ['suspended', 'Suspended'],
                ['unverified', 'Unverified']
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={statusTab === tab}
                onClick={() => {
                  setStatusTab(tab);
                  setOffset(0);
                }}
                className={`cursor-pointer rounded-lg border-0 px-3 py-2 text-xs font-medium transition-colors hover:text-brand-lime ${
                  statusTab === tab
                    ? 'bg-brand-lime-soft text-brand-lime'
                    : 'bg-transparent text-brand-text-secondary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              className={`${controlField} w-full sm:w-70`}
              value={searchInput}
              onChange={(e) => handleSearchChange(e.currentTarget.value)}
              placeholder="Search by email or ID"
              aria-label="Search users"
            />

            <input
              type="text"
              className={`${controlField} w-30`}
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.currentTarget.value);
                setOffset(0);
              }}
              placeholder="Role filter"
              aria-label="Filter by role"
            />

            <div
              className="inline-flex rounded-lg border border-brand-border bg-brand-surface-card p-1"
              role="group"
              aria-label="Directory view mode"
            >
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-2 text-xs transition-colors hover:text-brand-lime ${
                  viewMode === 'table'
                    ? 'bg-brand-lime-soft text-brand-lime'
                    : 'bg-transparent text-brand-text-secondary'
                }`}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-2.5 py-2 text-xs transition-colors hover:text-brand-lime ${
                  viewMode === 'cards'
                    ? 'bg-brand-lime-soft text-brand-lime'
                    : 'bg-transparent text-brand-text-secondary'
                }`}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <rect x="3" y="3" width="7" height="7" />
                  <rect x="14" y="3" width="7" height="7" />
                  <rect x="3" y="14" width="7" height="7" />
                  <rect x="14" y="14" width="7" height="7" />
                </svg>
                Cards
              </button>
            </div>
          </div>
        </div>

        {loadError ? (
          <PanelError message={loadError} onRetry={refresh} />
        ) : loading ? (
          <PanelLoading label="Loading directory" />
        ) : users.length === 0 ? (
          <div className="rounded-xl border border-brand-border bg-brand-surface-card p-10 text-center text-sm text-brand-text-secondary">
            No users matched the current environment filters.
          </div>
        ) : viewMode === 'table' ? (
          <div className="@container overflow-x-auto rounded-xl border border-brand-border bg-brand-surface-card">
            <table className={controlTable}>
              <thead>
                <tr>
                  <th className="border-b border-brand-border px-4 py-3 text-xs font-medium text-brand-text-secondary">
                    User
                  </th>
                  <th className="border-b border-brand-border px-4 py-3 text-xs font-medium text-brand-text-secondary">
                    Roles
                  </th>
                  <th className="border-b border-brand-border px-4 py-3 text-xs font-medium text-brand-text-secondary">
                    Status
                  </th>
                  <th className="border-b border-brand-border px-4 py-3 text-xs font-medium text-brand-text-secondary">
                    Sessions
                  </th>
                  <th className="border-b border-brand-border px-4 py-3 text-xs font-medium text-brand-text-secondary">
                    Version
                  </th>
                  <th className="border-b border-brand-border px-4 py-3 text-xs font-medium text-brand-text-secondary">
                    Last Active
                  </th>
                  <th className="border-b border-brand-border px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr
                    key={u.app_user_id}
                    className="cursor-pointer transition-colors hover:bg-brand-surface-raised"
                    onClick={() => void openUserDetail(u.app_user_id)}
                  >
                    <td className="border-b border-brand-border px-4 py-3.5 align-middle text-sm text-brand-text-secondary">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-border text-xs font-semibold text-brand-text-primary">
                          {getInitials(u.display_name, u.email)}
                        </span>
                        <div className="flex min-w-0 flex-col">
                          <strong className="text-sm font-medium text-brand-text-primary">
                            {u.display_name || 'Unnamed User'}
                          </strong>
                          <span className="truncate text-xs text-brand-text-secondary">
                            {u.email}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td
                      data-label="Roles"
                      className="border-b border-brand-border px-4 py-3.5 align-middle text-sm text-brand-text-secondary"
                    >
                      <div className="flex flex-wrap gap-1">
                        {u.roles.length === 0 ? (
                          <span className="text-xs text-brand-text-secondary">None</span>
                        ) : (
                          u.roles.map((r) => (
                            <Badge key={r} variant="neutral" size="sm">
                              {r}
                            </Badge>
                          ))
                        )}
                      </div>
                    </td>
                    <td
                      data-label="Status"
                      className="border-b border-brand-border px-4 py-3.5 align-middle text-sm text-brand-text-secondary"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs capitalize">
                        <span
                          className={`size-1.5 rounded-full ${
                            u.status === 'active'
                              ? 'bg-[#9b9b9b]'
                              : u.status === 'suspended'
                                ? 'bg-[#686868]'
                                : 'bg-brand-text-secondary'
                          }`}
                        />
                        {u.status}
                      </span>
                    </td>
                    <td
                      data-label="Sessions"
                      className="border-b border-brand-border px-4 py-3.5 align-middle text-sm text-brand-text-secondary"
                    >
                      <div className="flex items-center gap-2 text-xs text-brand-text-secondary">
                        <div className="h-1 w-13 overflow-hidden rounded-full bg-brand-border">
                          <div
                            className="h-full bg-action"
                            style={{ width: `${Math.min(100, u.active_sessions_count * 20)}%` }}
                          />
                        </div>
                        <span>{u.active_sessions_count} active</span>
                      </div>
                    </td>
                    <td
                      data-label="Version"
                      className="border-b border-brand-border px-4 py-3.5 align-middle font-mono text-xs text-brand-text-secondary"
                    >
                      v{u.version}
                    </td>
                    <td
                      data-label="Last Active"
                      className="border-b border-brand-border px-4 py-3.5 align-middle text-xs text-brand-text-secondary"
                    >
                      {formatRelativeTimestamp(u.last_active_at ?? u.updated_at)}
                    </td>
                    <td className="border-b border-brand-border px-4 py-3.5 text-right align-middle">
                      <button
                        type="button"
                        className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openUserDetail(u.app_user_id);
                        }}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
            {users.map((u) => (
              <div key={u.app_user_id} className="flex flex-col gap-3.5 task-surface p-4.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-border text-xs font-semibold text-brand-text-primary">
                      {getInitials(u.display_name, u.email)}
                    </span>
                    <div className="flex min-w-0 flex-col">
                      <strong className="text-sm font-medium text-brand-text-primary">
                        {u.display_name || 'Unnamed User'}
                      </strong>
                      <span className="truncate text-xs text-brand-text-secondary">{u.email}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                    onClick={() => void openUserDetail(u.app_user_id)}
                  >
                    Inspect
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {u.roles.map((r) => (
                    <Badge key={r} variant="neutral" size="sm">
                      {r}
                    </Badge>
                  ))}
                  <Badge variant={u.status === 'active' ? 'success' : 'danger'} size="sm" dot>
                    {u.status}
                  </Badge>
                </div>
                <div className="flex justify-between border-t border-brand-border pt-2.5 text-xs text-brand-text-secondary">
                  <span>{u.active_sessions_count} active sessions</span>
                  <span>
                    v{u.version} · {formatRelativeTimestamp(u.last_active_at ?? u.updated_at)}
                  </span>
                </div>
              </div>
            ))}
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

      {drawerOpen ? (
        <Inspector title="User detail inspector" onClose={closeDetail}>
          <aside className="flex h-full w-full min-w-0 flex-col border-l border-brand-border bg-brand-surface-card">
            <div className="flex items-center justify-between gap-3 border-b border-brand-border p-4 wrap-anywhere sm:px-6 sm:py-5">
              <div>
                <h2 className="m-0 text-lg text-brand-text-primary">
                  {selectedUser?.display_name || selectedUser?.email || 'User Detail'}
                </h2>
                {selectedUser ? (
                  <p className="mt-1 mb-0 text-xs text-brand-text-secondary">
                    {selectedUser.email} · v{selectedUser.version}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                onClick={closeDetail}
                aria-label="Close user drawer"
              >
                Close
              </button>
            </div>

            {detailLoading || !selectedUser ? (
              <PanelLoading label="Loading user profile" />
            ) : (
              <div className="flex flex-col gap-5 overflow-y-auto px-6 py-5">
                <div className="grid grid-cols-1 gap-2.5 rounded-lg border border-brand-border bg-brand-surface-card p-3.5 sm:grid-cols-2">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[11px] text-brand-text-secondary uppercase">sub</span>
                    <code className="truncate text-xs text-brand-text-primary">
                      {selectedUser.sub}
                    </code>
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[11px] text-brand-text-secondary uppercase">
                      app_user_id
                    </span>
                    <code className="truncate text-xs text-brand-text-primary">
                      {selectedUser.app_user_id}
                    </code>
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[11px] text-brand-text-secondary uppercase">
                      Verified
                    </span>
                    <strong className="text-xs text-brand-text-primary">
                      {selectedUser.email_verified ? 'Yes' : 'No'}
                    </strong>
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[11px] text-brand-text-secondary uppercase">Status</span>
                    <strong className="text-xs text-brand-text-primary">
                      {selectedUser.status}
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={selectedUser.status === 'suspended' ? 'success' : 'primary'}
                    size="sm"
                    disabled={!canMutate || busyAction}
                    onClick={() => void toggleSuspend()}
                  >
                    {selectedUser.status === 'suspended' ? 'Restore User' : 'Suspend User'}
                  </Button>
                  <Button
                    size="sm"
                    disabled={!canMutate || busyAction}
                    onClick={() => void triggerPasswordReset()}
                  >
                    Trigger Password Reset
                  </Button>
                  <Button
                    size="sm"
                    disabled={!canMutate || busyAction}
                    onClick={() => void revokeAllSessions()}
                  >
                    Revoke All Sessions
                  </Button>
                </div>

                <div className="flex flex-col gap-2.5">
                  <h3 className="m-0 text-xs tracking-wider text-brand-text-secondary uppercase">
                    Environment Roles
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {selectedUser.available_roles.map((role) => (
                      <SelectionRow
                        key={role}
                        label={role}
                        checked={selectedUser.roles.includes(role)}
                        disabled={!canMutate || busyAction}
                        onChange={() => void toggleRole(role)}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <h3 className="m-0 text-xs tracking-wider text-brand-text-secondary uppercase">
                    Linked OAuth Providers
                  </h3>
                  {selectedUser.linked_providers.length === 0 ? (
                    <p className="m-0 text-xs text-brand-text-secondary">
                      No linked social providers.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {selectedUser.linked_providers.map((lp) => (
                        <Badge key={`${lp.provider}-${lp.email ?? ''}`} variant="neutral" size="sm">
                          {lp.provider}: {lp.email ?? 'linked'}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2.5">
                  <h3 className="m-0 text-xs tracking-wider text-brand-text-secondary uppercase">
                    Metadata &amp; External ID
                  </h3>
                  {metaError ? (
                    <p className="error-text" role="alert">
                      {metaError}
                    </p>
                  ) : null}
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-brand-text-secondary">external_id</span>
                    <input
                      type="text"
                      className={`${controlField} font-mono`}
                      value={editExternalId}
                      onChange={(e) => setEditExternalId(e.currentTarget.value)}
                      disabled={!canMutate}
                      placeholder="Optional external key"
                    />
                  </label>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-brand-text-secondary">
                        public_metadata (JSON)
                      </span>
                      <textarea
                        rows={5}
                        className={`${controlField} font-mono`}
                        value={editPublicMeta}
                        onChange={(e) => setEditPublicMeta(e.currentTarget.value)}
                        disabled={!canMutate}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-brand-text-secondary">
                        private_metadata (JSON)
                      </span>
                      <textarea
                        rows={5}
                        className={`${controlField} font-mono`}
                        value={editPrivateMeta}
                        onChange={(e) => setEditPrivateMeta(e.currentTarget.value)}
                        disabled={!canMutate}
                      />
                    </label>
                  </div>
                  <Button
                    variant="success"
                    size="sm"
                    disabled={!canMutate || busyAction}
                    onClick={() => void saveMetadata()}
                  >
                    Save Metadata
                  </Button>
                </div>

                <div className="flex flex-col gap-2.5">
                  <h3 className="m-0 text-xs tracking-wider text-brand-text-secondary uppercase">
                    App Sessions ({selectedUser.sessions.length})
                  </h3>
                  {selectedUser.sessions.length === 0 ? (
                    <p className="m-0 text-xs text-brand-text-secondary">
                      No sessions recorded in this environment.
                    </p>
                  ) : (
                    <div className="flex flex-col border-t border-brand-border">
                      {selectedUser.sessions.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-3 border-b border-brand-border py-2.5"
                        >
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <strong className="truncate text-xs text-brand-text-primary">
                              {s.user_agent ?? 'Unknown client'}
                            </strong>
                            <span className="text-xs text-brand-text-secondary">
                              {s.ip_address ?? 'No IP'} · Last used{' '}
                              {formatRelativeTimestamp(s.last_used_at)}
                            </span>
                          </div>
                          {s.revoked_at ? (
                            <Badge variant="neutral" size="sm">
                              Revoked
                            </Badge>
                          ) : (
                            <Button
                              size="sm"
                              disabled={!canMutate || busyAction}
                              onClick={() => void revokeSingleSession(s.id)}
                            >
                              Revoke
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2.5">
                  <h3 className="m-0 text-xs tracking-wider text-brand-text-secondary uppercase">
                    User Audit Trail ({selectedUser.audit_logs.length})
                  </h3>
                  {selectedUser.audit_logs.length === 0 ? (
                    <p className="m-0 text-xs text-brand-text-secondary">
                      No user-scoped audit events.
                    </p>
                  ) : (
                    <div className="flex flex-col border-t border-brand-border">
                      {selectedUser.audit_logs.map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between gap-3 border-b border-brand-border py-2.5"
                        >
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <strong className="font-mono text-xs text-brand-text-primary">
                              {log.event}
                            </strong>
                            <span className="text-xs text-brand-text-secondary">
                              {log.actor_type} · {formatRelativeTimestamp(log.created_at)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </aside>
        </Inspector>
      ) : null}
    </>
  );
}
