'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { controlApi } from '$lib/api/control';
import type { WorkspaceMemberDto, WorkspaceRole, WorkspaceSummary } from '$lib/api/types';
import { Button } from '$lib/components/Button';
import { DeleteButton } from '$lib/components/DeleteButton';
import { Dropdown } from '$lib/components/Dropdown';
import { Modal } from '$lib/components/Modal';
import { addToast } from '$lib/components/Toast';
import {
  canEditMemberRole,
  canManageOwners,
  canManageTeam,
  getInitials
} from '$lib/control/permissions';
import { SectionHeader } from './SectionHeader';
import { WorkspaceSearch } from './WorkspaceSearch';

interface WorkspaceTeamProps {
  workspace: WorkspaceSummary;
  currentDeveloperId: string;
  onWorkspaceUpdated: (workspace: WorkspaceSummary) => void;
}

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium'
});

const ALL_ROLES = [
  { value: 'owner', label: 'Owner' },
  { value: 'admin', label: 'Admin' },
  { value: 'developer', label: 'Developer' },
  { value: 'viewer', label: 'Viewer' }
] as const;

export function WorkspaceTeam({
  workspace,
  currentDeveloperId,
  onWorkspaceUpdated
}: WorkspaceTeamProps) {
  const [members, setMembers] = useState<WorkspaceMemberDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<WorkspaceMemberDto | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<WorkspaceRole>('developer');
  const addFormRef = useRef<HTMLFormElement>(null);

  const mayManage = canManageTeam(workspace.role);
  const roles = ALL_ROLES.filter(
    ({ value }) => value !== 'owner' || canManageOwners(workspace.role)
  );

  const query = search.trim().toLowerCase();
  const visibleMembers = members.filter(
    ({ display_name, email: memberEmail }) =>
      display_name?.toLowerCase().includes(query) || memberEmail.toLowerCase().includes(query)
  );

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await controlApi.listWorkspaceMembers(workspace.id);
      setMembers(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load team members.');
    } finally {
      setLoading(false);
    }
  }, [workspace.id]);

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      setLoadError('');
      try {
        const data = await controlApi.listWorkspaceMembers(workspace.id);
        if (active) setMembers(data);
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Could not load team members.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [workspace.id]);

  function openAddDialog() {
    setEmail('');
    setRole('developer');
    setError('');
    setAdding(true);
  }

  async function addMember(event: FormEvent) {
    event.preventDefault();
    if (!mayManage || busy) return;
    setBusy(true);
    setError('');
    try {
      const added = await controlApi.addWorkspaceMember(workspace.id, {
        email: email.trim(),
        role
      });
      setMembers((prev) => [...prev, added]);
      setAdding(false);
      addToast('Workspace member added', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the member.');
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(member: WorkspaceMemberDto, nextRole: WorkspaceRole) {
    if (!canEditMemberRole(workspace.role, member.role) || busy) return;
    setBusy(true);
    try {
      const updated = await controlApi.updateWorkspaceMemberRole(
        workspace.id,
        member.developer_id,
        nextRole
      );
      setMembers((prev) =>
        prev.map((row) => (row.developer_id === updated.developer_id ? updated : row))
      );
      if (updated.developer_id === currentDeveloperId) {
        onWorkspaceUpdated({ ...workspace, role: updated.role });
      }
      addToast('Member role updated', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Could not update the role.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function removeMember() {
    const member = removing;
    if (!member || !canEditMemberRole(workspace.role, member.role) || busy) return;
    setBusy(true);
    setError('');
    try {
      await controlApi.removeWorkspaceMember(workspace.id, member.developer_id);
      setMembers((prev) => prev.filter((row) => row.developer_id !== member.developer_id));
      setRemoving(undefined);
      addToast('Workspace member removed', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the member.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SectionHeader
        title="Team"
        description="Manage who can access this workspace and what they can do."
      >
        {mayManage ? (
          <Button onClick={openAddDialog} disabled={loading || Boolean(loadError) || busy}>
            Add member
          </Button>
        ) : null}
      </SectionHeader>

      {loadError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand-danger-border bg-brand-danger-soft p-4">
          <p role="alert" className="text-sm text-brand-danger-text">
            {loadError}
          </p>
          <Button size="sm" onClick={() => void loadMembers()}>
            Retry
          </Button>
        </div>
      ) : loading ? (
        <p role="status" className="task-surface p-5 text-sm text-brand-text-secondary">
          Loading team members…
        </p>
      ) : (
        <section className="min-w-0 overflow-hidden task-surface" aria-label="Workspace members">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border p-4 sm:px-5">
            <div>
              <h2 className="font-heading text-base font-bold">Members</h2>
              <p className="mt-0.5 text-xs text-brand-text-secondary">
                {members.length} {members.length === 1 ? 'person' : 'people'} with access
              </p>
            </div>
            {members.length > 0 ? (
              <WorkspaceSearch label="Search members" value={search} onChange={setSearch} />
            ) : null}
          </div>
          {visibleMembers.length > 0 ? (
            <ul className="m-0 list-none divide-y divide-brand-border p-0">
              {visibleMembers.map((member) => {
                const self = member.developer_id === currentDeveloperId;
                const editable = canEditMemberRole(workspace.role, member.role);
                const currentRole = roles.find((option) => option.value === member.role)?.value;
                return (
                  <li
                    key={member.developer_id}
                    className="grid min-w-0 gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-surface-alt text-xs font-semibold"
                        aria-hidden="true"
                      >
                        {getInitials(member.display_name, member.email)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium wrap-break-word">
                          {member.display_name || member.email}
                          {self ? (
                            <span className="text-xs font-normal text-brand-text-muted">
                              {' '}
                              (you)
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-xs wrap-break-word text-brand-text-secondary">
                          {member.email} <span aria-hidden="true">·</span> Joined{' '}
                          <time dateTime={member.joined_at}>
                            {DATE_FORMAT.format(new Date(member.joined_at))}
                          </time>
                        </p>
                      </div>
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
                      {editable && currentRole ? (
                        <Dropdown
                          label={`Role for ${member.email}`}
                          value={currentRole}
                          options={roles}
                          disabled={busy}
                          onChange={(nextRole) => void changeRole(member, nextRole)}
                        />
                      ) : (
                        <span className="px-2 text-sm text-brand-text-secondary capitalize">
                          {member.role}
                        </span>
                      )}
                      {editable && !self ? (
                        <DeleteButton
                          label="Remove member"
                          disabled={busy}
                          onClick={() => {
                            setError('');
                            setRemoving(member);
                          }}
                        />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-5 py-9 text-center text-sm text-brand-text-secondary" role="status">
              {search.trim() ? 'No members match your search.' : 'No workspace members found.'}
            </p>
          )}
        </section>
      )}

      <Modal
        open={adding}
        title="Add workspace member"
        description="Give an existing Signet developer account access to your workspace."
        confirmText="Add member"
        loading={busy}
        onConfirm={() => addFormRef.current?.requestSubmit()}
        onCancel={() => setAdding(false)}
      >
        <form ref={addFormRef} className="grid gap-4 pt-2" onSubmit={(e) => void addMember(e)}>
          <label className="grid gap-1.5 font-medium text-brand-text-primary">
            Developer email
            <input
              className="min-h-10 min-w-0 rounded-lg border border-brand-border-hover bg-brand-surface-input px-3 py-2 outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
              required
            />
          </label>
          <div className="grid gap-1.5">
            <span className="font-medium text-brand-text-primary">Role</span>
            <Dropdown
              label="Member role"
              value={role}
              onChange={setRole}
              options={roles}
              disabled={busy}
            />
          </div>
          {error ? (
            <p role="alert" className="text-brand-danger-text">
              {error}
            </p>
          ) : null}
          <button type="submit" hidden>
            Submit
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(removing)}
        title="Remove workspace member"
        description={
          removing
            ? `${removing.email} will lose access to this workspace and its applications.`
            : undefined
        }
        confirmText="Remove member"
        variant="danger"
        loading={busy}
        onConfirm={() => void removeMember()}
        onCancel={() => setRemoving(undefined)}
      >
        {error ? (
          <p role="alert" className="text-brand-danger-text">
            {error}
          </p>
        ) : null}
      </Modal>
    </>
  );
}
