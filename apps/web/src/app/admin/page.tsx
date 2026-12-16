'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '$lib/components/Card';
import { Badge } from '$lib/components/Badge';
import { Modal } from '$lib/components/Modal';
import { RefreshButton } from '$lib/components/RefreshButton';
import { DeleteButton } from '$lib/components/DeleteButton';
import { useResolvedAuth } from '$lib/stores/auth';
import { addToast } from '$lib/components/Toast';
import { usersApi } from '$lib/api/users';
import type { UserProfile } from '$lib/api/types';
import { ApiError } from '$lib/api/client';
import { getUserInitials } from '$lib/auth/session';

function formatDate(iso: string): string {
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

export default function AdminPage() {
  const authState = useResolvedAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  useEffect(() => {
    document.title = 'Admin Console — Signet';
  }, []);

  const fetchUsers = useCallback(async () => {
    const list = await usersApi.listUsers({ limit: 50, offset: 0 });
    return list;
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await fetchUsers();
      setUsers(list);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        addToast(err.message, 'error');
      } else {
        setError('Failed to load users from backend API');
      }
    } finally {
      setLoading(false);
    }
  }, [fetchUsers]);

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      setError('');
      try {
        const list = await fetchUsers();
        if (active) setUsers(list);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError) {
          setError(err.message);
          addToast(err.message, 'error');
        } else {
          setError('Failed to load users from backend API');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [fetchUsers]);

  async function executeDeleteUser() {
    if (!userToDelete) return;
    setDeletingUser(true);
    try {
      await usersApi.deleteUser(userToDelete.id);
      const deletedEmail = userToDelete.email;
      const deletedId = userToDelete.id;
      setUsers((prev) => prev.filter((u) => u.id !== deletedId));
      addToast(`User ${deletedEmail} deleted successfully`, 'success');
      setUserToDelete(null);
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to delete user', 'error');
      }
    } finally {
      setDeletingUser(false);
    }
  }

  const filteredUsers = users.filter(
    (u) =>
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <div className="mx-auto max-w-6xl px-6 py-8 pb-16">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2">
              <Badge variant="purple" size="sm">
                Admin Role Required
              </Badge>
            </div>
            <h1 className="mb-1 font-heading text-3xl font-bold tracking-tight text-brand-text-primary">
              User Management Console
            </h1>
            <p className="m-0 max-w-xl text-sm leading-relaxed text-brand-text-secondary">
              Inspect registered platform accounts, review permissions, and manage user lifecycles
              directly via the Rust API.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <RefreshButton
              onClick={() => void loadUsers()}
              loading={loading}
              label="Refresh Users"
            />
          </div>
        </div>

        {error && (
          <div
            className="mb-6 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-300"
            role="alert"
          >
            {error}
          </div>
        )}

        <div className="relative mb-6 flex items-center">
          <input
            type="text"
            placeholder="Search users by name, email, or UUID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.currentTarget.value)}
            className="w-full rounded-xl border border-brand-border bg-brand-surface-card py-3 pr-10 pl-4 text-sm text-brand-text-primary transition-colors outline-none placeholder:text-brand-text-subtle focus:border-brand-lime"
          />
          {searchQuery && (
            <button
              type="button"
              className="absolute top-1/2 right-3 inline-grid size-8 shrink-0 -translate-y-1/2 action-button place-items-center rounded-md"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>

        <Card
          footer={
            <span className="text-xs text-brand-text-muted">
              Total registered accounts: {filteredUsers.length}
            </span>
          }
        >
          {loading && users.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-4 py-12 text-center text-brand-text-muted">
              <div className="size-6 animate-spin rounded-full border-2 border-brand-lime border-r-transparent" />
              <p className="m-0 text-sm">Querying Rust API for registered users...</p>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-4 py-12 text-center text-brand-text-muted">
              <p className="m-0 text-sm">No matching users found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr>
                    <th className="border-b border-white/10 px-4 py-3 text-xs font-semibold tracking-wider text-brand-text-muted uppercase">
                      User
                    </th>
                    <th className="border-b border-white/10 px-4 py-3 text-xs font-semibold tracking-wider text-brand-text-muted uppercase">
                      Status
                    </th>
                    <th className="border-b border-white/10 px-4 py-3 text-xs font-semibold tracking-wider text-brand-text-muted uppercase">
                      Verification
                    </th>
                    <th className="border-b border-white/10 px-4 py-3 text-xs font-semibold tracking-wider text-brand-text-muted uppercase">
                      Joined
                    </th>
                    <th className="border-b border-white/10 px-4 py-3 text-right text-xs font-semibold tracking-wider text-brand-text-muted uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user) => (
                    <tr
                      key={user.id}
                      className={`transition-colors ${
                        user.id === authState.user?.id
                          ? 'bg-brand-lime/[0.04]'
                          : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <td className="border-b border-white/5 px-4 py-3.5 align-middle text-sm">
                        <div className="flex items-center gap-3">
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-brand-lime/20 bg-brand-lime/10 text-xs font-bold text-brand-lime">
                            {getUserInitials(user)}
                          </div>
                          <div className="flex flex-col gap-0.5">
                            <span className="text-sm font-semibold text-brand-text-primary">
                              {user.display_name}
                              {user.id === authState.user?.id && (
                                <span className="ml-1 text-xs font-medium text-brand-lime">
                                  (You)
                                </span>
                              )}
                            </span>
                            <span className="text-xs text-brand-text-muted">{user.email}</span>
                            <span className="font-mono text-[11px] text-brand-text-subtle">
                              {user.id}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="border-b border-white/5 px-4 py-3.5 align-middle text-sm">
                        {user.status === 'active' ? (
                          <Badge variant="success" size="sm">
                            Active
                          </Badge>
                        ) : (
                          <Badge variant="warning" size="sm">
                            {user.status}
                          </Badge>
                        )}
                      </td>
                      <td className="border-b border-white/5 px-4 py-3.5 align-middle text-sm">
                        {user.email_verified ? (
                          <Badge variant="success" size="sm">
                            Verified
                          </Badge>
                        ) : (
                          <Badge variant="neutral" size="sm">
                            Unverified
                          </Badge>
                        )}
                      </td>
                      <td className="border-b border-white/5 px-4 py-3.5 align-middle font-mono text-xs text-brand-text-secondary">
                        {formatDate(user.created_at)}
                      </td>
                      <td className="border-b border-white/5 px-4 py-3.5 text-right align-middle text-sm">
                        {user.id !== authState.user?.id ? (
                          <DeleteButton label="Delete user" onClick={() => setUserToDelete(user)} />
                        ) : (
                          <span className="rounded bg-white/5 px-2 py-1 text-xs text-brand-text-subtle">
                            Protected
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={userToDelete !== null}
        title="Delete User Account?"
        description={`Are you sure you want to permanently delete the account for ${userToDelete?.email ?? ''}? This action cannot be undone and will revoke all related sessions and tokens.`}
        confirmText="Permanently Delete"
        variant="danger"
        loading={deletingUser}
        onConfirm={() => void executeDeleteUser()}
        onCancel={() => setUserToDelete(null)}
      />
    </>
  );
}
