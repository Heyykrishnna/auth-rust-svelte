'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { SectionHeader } from './SectionHeader';
import { Dropdown } from '$lib/components/Dropdown';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { CopyButton } from '$lib/components/CopyButton';
import { DeleteButton } from '$lib/components/DeleteButton';
import { Modal } from '$lib/components/Modal';
import { addToast } from '$lib/components/Toast';
import { controlApi } from '$lib/api/control';
import type {
  EnvironmentKind,
  EnvironmentRoleDto,
  OrganizationDto,
  OrganizationInvitationDto,
  OrganizationMemberDto
} from '$lib/api/types';
import { formatRelativeTimestamp } from '$lib/control/permissions';
import { validateSlug } from '$lib/control/validation';

interface OrganizationsPanelProps {
  appId: string;
  envKind: EnvironmentKind;
  canMutate: boolean;
}

export function OrganizationsPanel({ appId, envKind, canMutate }: OrganizationsPanelProps) {
  const [organizations, setOrganizations] = useState<OrganizationDto[]>([]);
  const [orgRoles, setOrgRoles] = useState<EnvironmentRoleDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgSlug, setNewOrgSlug] = useState('');
  const [newOrgLogo, setNewOrgLogo] = useState('');
  const [createError, setCreateError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const [selectedOrg, setSelectedOrg] = useState<OrganizationDto | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [members, setMembers] = useState<OrganizationMemberDto[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitationDto[]>([]);

  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editMetadata, setEditMetadata] = useState('{}');
  const [metaError, setMetaError] = useState('');

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('org:member');
  const [inviteDays, setInviteDays] = useState(7);
  const [lastIssuedToken, setLastIssuedToken] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadOrganizations = useCallback(
    async (query: string) => {
      setLoading(true);
      try {
        const [page, roles] = await Promise.all([
          controlApi.listOrganizations(appId, envKind, {
            q: query || undefined,
            limit: 50
          }),
          controlApi.listEnvironmentRoles(appId, envKind)
        ]);
        setOrganizations(page.data);
        setOrgRoles(roles.filter((r) => r.scope === 'organization'));
      } catch (err) {
        addToast(err instanceof Error ? err.message : 'Failed to load organizations', 'error');
      } finally {
        setLoading(false);
      }
    },
    [appId, envKind]
  );

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      try {
        const [page, roles] = await Promise.all([
          controlApi.listOrganizations(appId, envKind, {
            q: debouncedQuery || undefined,
            limit: 50
          }),
          controlApi.listEnvironmentRoles(appId, envKind)
        ]);
        if (!active) return;
        setOrganizations(page.data);
        setOrgRoles(roles.filter((r) => r.scope === 'organization'));
      } catch (err) {
        if (active) {
          addToast(err instanceof Error ? err.message : 'Failed to load organizations', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [appId, envKind, debouncedQuery]);

  async function handleCreateOrg() {
    setCreateError('');
    const slugErr = validateSlug(newOrgSlug);
    if (slugErr) {
      setCreateError(slugErr);
      return;
    }
    if (newOrgName.trim().length < 2) {
      setCreateError('Organization name must be at least 2 characters.');
      return;
    }
    setBusyAction(true);
    try {
      await controlApi.createOrganization(appId, envKind, {
        name: newOrgName.trim(),
        slug: newOrgSlug.trim().toLowerCase(),
        logo_url: newOrgLogo.trim() || undefined
      });
      setCreateModalOpen(false);
      setNewOrgName('');
      setNewOrgSlug('');
      setNewOrgLogo('');
      addToast('Organization created', 'success');
      await loadOrganizations(debouncedQuery);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create organization');
    } finally {
      setBusyAction(false);
    }
  }

  async function openOrgDetail(org: OrganizationDto) {
    setSelectedOrg(org);
    setEditName(org.name);
    setEditSlug(org.slug);
    setEditMetadata(JSON.stringify(org.metadata ?? {}, null, 2));
    setMetaError('');
    setLastIssuedToken(null);
    setDrawerOpen(true);
    setDetailLoading(true);
    try {
      const [memberList, invList] = await Promise.all([
        controlApi.listOrganizationMembers(appId, envKind, org.id),
        controlApi.listOrganizationInvitations(appId, envKind, org.id)
      ]);
      setMembers(memberList);
      setInvitations(invList);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to load organization details', 'error');
    } finally {
      setDetailLoading(false);
    }
  }

  async function saveOrgSettings() {
    if (!selectedOrg || !canMutate) return;
    setMetaError('');
    let parsedMeta: Record<string, unknown>;
    try {
      parsedMeta = JSON.parse(editMetadata || '{}') as Record<string, unknown>;
    } catch {
      setMetaError('Metadata must be a valid JSON object.');
      return;
    }
    setBusyAction(true);
    try {
      const updated = await controlApi.updateOrganization(appId, envKind, selectedOrg.id, {
        name: editName.trim(),
        slug: editSlug.trim().toLowerCase(),
        metadata: parsedMeta
      });
      setSelectedOrg(updated);
      addToast('Organization settings updated', 'success');
      await loadOrganizations(debouncedQuery);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to update organization', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function toggleOrgStatus() {
    if (!selectedOrg || !canMutate) return;
    const nextStatus = selectedOrg.status === 'suspended' ? 'active' : 'suspended';
    setBusyAction(true);
    try {
      const updated = await controlApi.updateOrganization(appId, envKind, selectedOrg.id, {
        status: nextStatus
      });
      setSelectedOrg(updated);
      addToast(
        nextStatus === 'suspended' ? 'Organization suspended' : 'Organization restored',
        'success'
      );
      await loadOrganizations(debouncedQuery);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Status update failed', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDeleteOrg() {
    if (!selectedOrg || !canMutate) return;
    setBusyAction(true);
    try {
      await controlApi.deleteOrganization(appId, envKind, selectedOrg.id);
      setDrawerOpen(false);
      setSelectedOrg(null);
      addToast('Organization archived and deleted', 'info');
      await loadOrganizations(debouncedQuery);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to delete organization', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleMemberRoleChange(memberId: string, roleSlug: string) {
    if (!selectedOrg || !canMutate) return;
    setBusyAction(true);
    try {
      await controlApi.updateOrganizationMemberRole(
        appId,
        envKind,
        selectedOrg.id,
        memberId,
        roleSlug
      );
      const nextMembers = await controlApi.listOrganizationMembers(appId, envKind, selectedOrg.id);
      setMembers(nextMembers);
      addToast(`Updated member role to ${roleSlug}`, 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to update member role', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    if (!selectedOrg || !canMutate) return;
    setBusyAction(true);
    try {
      await controlApi.removeOrganizationMember(appId, envKind, selectedOrg.id, memberId);
      const nextMembers = await controlApi.listOrganizationMembers(appId, envKind, selectedOrg.id);
      setMembers(nextMembers);
      addToast('Member removed from organization', 'info');
      await loadOrganizations(debouncedQuery);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Cannot remove member', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCreateInvitation(e: FormEvent) {
    e.preventDefault();
    if (!selectedOrg || !canMutate || !inviteEmail.trim()) return;
    setBusyAction(true);
    try {
      const created = await controlApi.createOrganizationInvitation(
        appId,
        envKind,
        selectedOrg.id,
        {
          email: inviteEmail.trim(),
          role_slug: inviteRole,
          expires_in_days: inviteDays
        }
      );
      setInviteEmail('');
      setLastIssuedToken(created.invitation_token);
      const nextInvitations = await controlApi.listOrganizationInvitations(
        appId,
        envKind,
        selectedOrg.id
      );
      setInvitations(nextInvitations);
      addToast('Invitation created; copy the one-time token below', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to create invitation', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleRevokeInvitation(invitationId: string) {
    if (!selectedOrg || !canMutate) return;
    setBusyAction(true);
    try {
      await controlApi.revokeOrganizationInvitation(appId, envKind, selectedOrg.id, invitationId);
      const nextInvitations = await controlApi.listOrganizationInvitations(
        appId,
        envKind,
        selectedOrg.id
      );
      setInvitations(nextInvitations);
      addToast('Invitation revoked', 'info');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to revoke invitation', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function copyToken(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      addToast('Invitation token copied to clipboard', 'success');
    } catch {
      addToast('Unable to access clipboard', 'error');
    }
  }

  const orgRoleOptions = orgRoles.map((role) => ({ value: role.slug, label: role.slug }));

  return (
    <>
      <section
        className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6"
        aria-label="Organizations directory"
      >
        <SectionHeader
          title="Organizations"
          description="Manage B2B workspaces, member roles, and replay-proof invitations in this environment."
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-md border border-brand-border bg-brand-surface-card p-0.5"
              role="group"
              aria-label="Layout toggle"
            >
              <button
                type="button"
                className={`cursor-pointer rounded border-0 px-2.5 py-1 text-xs ${
                  viewMode === 'table'
                    ? 'bg-brand-surface-raised text-brand-text-primary'
                    : 'bg-transparent text-brand-text-secondary'
                }`}
                onClick={() => setViewMode('table')}
              >
                Table
              </button>
              <button
                type="button"
                className={`cursor-pointer rounded border-0 px-2.5 py-1 text-xs ${
                  viewMode === 'cards'
                    ? 'bg-brand-surface-raised text-brand-text-primary'
                    : 'bg-transparent text-brand-text-secondary'
                }`}
                onClick={() => setViewMode('cards')}
              >
                Cards
              </button>
            </div>
            {canMutate && (
              <Button
                size="sm"
                onClick={() => {
                  setCreateError('');
                  setCreateModalOpen(true);
                }}
              >
                New Organization
              </Button>
            )}
          </div>
        </SectionHeader>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            type="search"
            className="max-w-[380px] min-w-[220px] flex-1 rounded-md border border-brand-border bg-brand-surface-card px-3 py-2 text-sm text-brand-text-primary"
            placeholder="Search organizations by name or slug..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.currentTarget.value)}
            aria-label="Search organizations"
          />
          <span className="rounded-full border border-brand-border bg-brand-surface-card px-2.5 py-1 text-xs text-brand-text-muted">
            {organizations.length} active
          </span>
        </div>

        {loading ? (
          <div className="rounded-lg border border-brand-border bg-brand-surface-card px-6 py-9 text-center text-sm text-brand-text-secondary">
            Loading organizations...
          </div>
        ) : organizations.length === 0 ? (
          <div className="rounded-lg border border-brand-border bg-brand-surface-card px-6 py-9 text-center text-sm text-brand-text-secondary">
            <strong className="mb-1.5 block text-brand-text-primary">No organizations yet</strong>
            <p className="m-0">
              Create a workspace organization to enable B2B multi-tenancy and org-scoped JWT claims.
            </p>
          </div>
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto rounded-lg border border-brand-border bg-brand-surface-card">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="border-b border-brand-border px-4 py-3 text-left text-xs font-medium tracking-wider text-brand-text-muted uppercase">
                    Organization
                  </th>
                  <th className="border-b border-brand-border px-4 py-3 text-left text-xs font-medium tracking-wider text-brand-text-muted uppercase">
                    Slug
                  </th>
                  <th className="border-b border-brand-border px-4 py-3 text-left text-xs font-medium tracking-wider text-brand-text-muted uppercase">
                    Status
                  </th>
                  <th className="border-b border-brand-border px-4 py-3 text-left text-xs font-medium tracking-wider text-brand-text-muted uppercase">
                    Members
                  </th>
                  <th className="border-b border-brand-border px-4 py-3 text-left text-xs font-medium tracking-wider text-brand-text-muted uppercase">
                    Version
                  </th>
                  <th className="border-b border-brand-border px-4 py-3 text-left text-xs font-medium tracking-wider text-brand-text-muted uppercase">
                    Updated
                  </th>
                  <th className="border-b border-brand-border px-4 py-3 text-left text-xs font-medium tracking-wider text-brand-text-muted uppercase"></th>
                </tr>
              </thead>
              <tbody>
                {organizations.map((org) => (
                  <tr key={org.id} className="last:[&>td]:border-b-0">
                    <td className="border-b border-brand-border px-4 py-3 text-left">
                      <strong>{org.name}</strong>
                    </td>
                    <td className="border-b border-brand-border px-4 py-3 text-left">
                      <code>{org.slug}</code>
                    </td>
                    <td className="border-b border-brand-border px-4 py-3 text-left">
                      <Badge
                        variant={org.status === 'active' ? 'success' : 'warning'}
                        size="sm"
                        dot
                      >
                        {org.status}
                      </Badge>
                    </td>
                    <td className="border-b border-brand-border px-4 py-3 text-left">
                      {org.member_count}
                    </td>
                    <td className="border-b border-brand-border px-4 py-3 text-left">
                      <code>v{org.version}</code>
                    </td>
                    <td className="border-b border-brand-border px-4 py-3 text-left">
                      {formatRelativeTimestamp(org.updated_at)}
                    </td>
                    <td className="border-b border-brand-border px-4 py-3 text-right">
                      <Button size="sm" onClick={() => void openOrgDetail(org)}>
                        Manage
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
            {organizations.map((org) => (
              <article key={org.id} className="flex flex-col gap-3.5 task-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="mt-0 mb-0.5 text-sm font-semibold text-brand-text-primary">
                      {org.name}
                    </h3>
                    <code className="text-xs text-brand-text-secondary">{org.slug}</code>
                  </div>
                  <Badge variant={org.status === 'active' ? 'success' : 'warning'} size="sm" dot>
                    {org.status}
                  </Badge>
                </div>
                <div className="flex gap-3 text-xs text-brand-text-muted">
                  <span>{org.member_count} members</span>
                  <span>v{org.version}</span>
                  <span>{formatRelativeTimestamp(org.updated_at)}</span>
                </div>
                <Button size="sm" onClick={() => void openOrgDetail(org)}>
                  Inspect &amp; Invite
                </Button>
              </article>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={createModalOpen}
        title="Create Organization"
        description="Provision a B2B tenant workspace isolated to this environment."
        confirmText="Create Organization"
        loading={busyAction}
        onConfirm={() => void handleCreateOrg()}
        onCancel={() => setCreateModalOpen(false)}
      >
        <div className="flex flex-col gap-3.5">
          {createError && (
            <p className="m-0 text-xs text-brand-danger-text" role="alert">
              {createError}
            </p>
          )}
          <label className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
            <span>Organization Name</span>
            <input
              type="text"
              required
              className="rounded-md border border-brand-border bg-brand-surface px-2.5 py-2 font-sans text-sm text-brand-text-primary"
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.currentTarget.value)}
              placeholder="Acme Corporation"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
            <span>Slug</span>
            <input
              type="text"
              required
              className="rounded-md border border-brand-border bg-brand-surface px-2.5 py-2 font-sans text-sm text-brand-text-primary"
              value={newOrgSlug}
              onChange={(e) => setNewOrgSlug(e.currentTarget.value)}
              placeholder="acme-corp"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
            <span>Logo URL (optional)</span>
            <input
              type="url"
              className="rounded-md border border-brand-border bg-brand-surface px-2.5 py-2 font-sans text-sm text-brand-text-primary"
              value={newOrgLogo}
              onChange={(e) => setNewOrgLogo(e.currentTarget.value)}
              placeholder="https://acme.example/logo.png"
            />
          </label>
        </div>
      </Modal>

      {drawerOpen && selectedOrg && (
        <div
          className="fixed inset-0 z-60 flex justify-end bg-black/65"
          role="dialog"
          aria-modal="true"
          aria-label="Organization inspector"
          tabIndex={-1}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setDrawerOpen(false);
          }}
        >
          <aside className="flex h-full w-full max-w-[620px] flex-col overflow-hidden border-l border-brand-border bg-brand-surface-card">
            <div className="flex items-center justify-between border-b border-brand-border px-5 py-4">
              <div>
                <h2 className="m-0 text-base font-semibold text-brand-text-primary">
                  {selectedOrg.name}
                </h2>
                <p className="mt-0.5 mb-0 text-xs text-brand-text-muted">
                  {selectedOrg.slug} · v{selectedOrg.version} · {selectedOrg.status}
                </p>
              </div>
              <button
                type="button"
                className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                onClick={() => setDrawerOpen(false)}
              >
                Close
              </button>
            </div>

            <div className="flex flex-col gap-5 overflow-y-auto p-5">
              <div className="flex flex-wrap gap-2.5">
                <Button
                  size="sm"
                  disabled={!canMutate || busyAction}
                  onClick={() => void toggleOrgStatus()}
                >
                  {selectedOrg.status === 'suspended'
                    ? 'Restore Organization'
                    : 'Suspend Organization'}
                </Button>
                <DeleteButton
                  label="Delete Organization"
                  disabled={!canMutate || busyAction}
                  onClick={() => void handleDeleteOrg()}
                />
              </div>

              <div className="flex flex-col gap-3 rounded-lg border border-brand-border bg-brand-surface-card p-4">
                <h3 className="m-0 text-sm font-semibold text-brand-text-primary">
                  Profile &amp; Metadata
                </h3>
                {metaError && (
                  <p className="m-0 text-xs text-brand-danger-text" role="alert">
                    {metaError}
                  </p>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
                    <span>Name</span>
                    <input
                      type="text"
                      className="rounded-md border border-brand-border bg-brand-surface px-2.5 py-2 font-sans text-sm text-brand-text-primary"
                      value={editName}
                      onChange={(e) => setEditName(e.currentTarget.value)}
                      disabled={!canMutate}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
                    <span>Slug</span>
                    <input
                      type="text"
                      className="rounded-md border border-brand-border bg-brand-surface px-2.5 py-2 font-sans text-sm text-brand-text-primary"
                      value={editSlug}
                      onChange={(e) => setEditSlug(e.currentTarget.value)}
                      disabled={!canMutate}
                    />
                  </label>
                </div>
                <label className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
                  <span>Metadata (JSON)</span>
                  <textarea
                    rows={4}
                    className="rounded-md border border-brand-border bg-brand-surface px-2.5 py-2 font-sans text-sm text-brand-text-primary"
                    value={editMetadata}
                    onChange={(e) => setEditMetadata(e.currentTarget.value)}
                    disabled={!canMutate}
                  />
                </label>
                <Button
                  size="sm"
                  disabled={!canMutate || busyAction}
                  onClick={() => void saveOrgSettings()}
                >
                  Save Changes
                </Button>
              </div>

              <div className="flex flex-col gap-3 rounded-lg border border-brand-border bg-brand-surface-card p-4">
                <h3 className="m-0 text-sm font-semibold text-brand-text-primary">
                  Members ({members.length})
                </h3>
                {detailLoading ? (
                  <p className="m-0 text-sm text-brand-text-muted">Loading members...</p>
                ) : members.length === 0 ? (
                  <p className="m-0 text-sm text-brand-text-muted">
                    No active members in this organization yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {members.map((member) => (
                      <div
                        key={member.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-brand-border bg-brand-surface px-3 py-2"
                      >
                        <div>
                          <strong className="block text-sm text-brand-text-primary">
                            {member.display_name || member.email}
                          </strong>
                          <span className="block text-xs text-brand-text-muted">
                            {member.email}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Dropdown
                            label={`Role for ${member.email}`}
                            value={member.roles[0] ?? 'org:member'}
                            options={orgRoleOptions}
                            disabled={!canMutate || busyAction}
                            onChange={(role) => void handleMemberRoleChange(member.id, role)}
                          />
                          <DeleteButton
                            label="Remove member"
                            disabled={!canMutate || busyAction}
                            onClick={() => void handleRemoveMember(member.id)}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 rounded-lg border border-brand-border bg-brand-surface-card p-4">
                <h3 className="m-0 text-sm font-semibold text-brand-text-primary">Invite Member</h3>
                <form
                  className="grid min-w-0 grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_4.5rem_auto] [&>button]:h-9 [&>input]:h-9 [&>input]:min-w-0"
                  onSubmit={(e) => void handleCreateInvitation(e)}
                >
                  <input
                    type="email"
                    required
                    className="rounded-md border border-brand-border bg-brand-surface px-2.5 py-2 font-sans text-sm text-brand-text-primary"
                    placeholder="member@company.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.currentTarget.value)}
                    disabled={!canMutate || busyAction}
                  />
                  <Dropdown
                    label="Invite role"
                    value={inviteRole}
                    onChange={setInviteRole}
                    options={orgRoleOptions}
                    disabled={!canMutate || busyAction}
                  />
                  <input
                    type="number"
                    min={1}
                    max={30}
                    className="rounded-md border border-brand-border bg-brand-surface px-2.5 py-2 font-sans text-sm text-brand-text-primary"
                    value={inviteDays}
                    onChange={(e) => setInviteDays(Number(e.currentTarget.value) || 7)}
                    disabled={!canMutate || busyAction}
                    aria-label="Expiry days"
                  />
                  <Button size="sm" type="submit" disabled={!canMutate || busyAction}>
                    Issue Invite
                  </Button>
                </form>

                {lastIssuedToken && (
                  <div
                    className="flex items-center justify-between gap-3 rounded-md border border-brand-border-strong bg-brand-surface p-3"
                    role="status"
                  >
                    <div>
                      <strong className="mb-1 block text-xs text-brand-text-secondary">
                        One-time Invitation Token
                      </strong>
                      <code className="text-xs break-all text-brand-text-primary">
                        {lastIssuedToken}
                      </code>
                    </div>
                    <CopyButton
                      label="Copy invitation token"
                      onClick={() => void copyToken(lastIssuedToken)}
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 rounded-lg border border-brand-border bg-brand-surface-card p-4">
                <h3 className="m-0 text-sm font-semibold text-brand-text-primary">
                  Invitations ({invitations.length})
                </h3>
                {invitations.length === 0 ? (
                  <p className="m-0 text-sm text-brand-text-muted">
                    No invitations recorded for this organization.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {invitations.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-brand-border bg-brand-surface px-3 py-2"
                      >
                        <div>
                          <strong className="block text-sm text-brand-text-primary">
                            {inv.email}
                          </strong>
                          <span className="block text-xs text-brand-text-muted">
                            {inv.role_slug ?? 'org:member'} · {inv.status} · expires{' '}
                            {formatRelativeTimestamp(inv.expires_at)}
                          </span>
                        </div>
                        {inv.status === 'pending' ? (
                          <DeleteButton
                            label="Revoke invitation"
                            disabled={!canMutate || busyAction}
                            onClick={() => void handleRevokeInvitation(inv.id)}
                          />
                        ) : (
                          <Badge variant="neutral" size="sm">
                            {inv.status}
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
