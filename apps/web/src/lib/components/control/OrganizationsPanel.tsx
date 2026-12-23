'use client';

import { controlField, controlTable } from '../controlStyles';
import { Inspector } from './Inspector';
import { PanelError, PanelLoading } from './PanelLoading';

import { useEffect, useRef, useState, type FormEvent } from 'react';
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
  const [loading, setLoading] = useState(true);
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
  const detailRequest = useRef(0);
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

  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      setLoadError('');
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
          setLoadError(err instanceof Error ? err.message : 'Failed to load organizations');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [revision, appId, envKind, debouncedQuery]);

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
      refresh();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create organization');
    } finally {
      setBusyAction(false);
    }
  }

  function closeDetail() {
    detailRequest.current += 1;
    setDrawerOpen(false);
  }

  async function openOrgDetail(org: OrganizationDto) {
    setMembers([]);
    setInvitations([]);
    setInviteEmail('');
    setSelectedOrg(org);
    setEditName(org.name);
    setEditSlug(org.slug);
    setEditMetadata(JSON.stringify(org.metadata ?? {}, null, 2));
    setMetaError('');
    setLastIssuedToken(null);
    const request = ++detailRequest.current;
    setDrawerOpen(true);
    setDetailLoading(true);
    try {
      const [memberList, invList] = await Promise.all([
        controlApi.listOrganizationMembers(appId, envKind, org.id),
        controlApi.listOrganizationInvitations(appId, envKind, org.id)
      ]);
      if (request !== detailRequest.current) return;
      setMembers(memberList);
      setInvitations(invList);
    } catch (err) {
      if (request !== detailRequest.current) return;
      closeDetail();
      addToast(err instanceof Error ? err.message : 'Failed to load organization details', 'error');
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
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
      refresh();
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
      refresh();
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
      refresh();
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
      refresh();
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
              className="inline-flex max-w-full flex-wrap rounded-xl border border-brand-border bg-brand-surface p-1"
              role="group"
              aria-label="Layout toggle"
            >
              <button
                type="button"
                className={`cursor-pointer rounded-lg border-0 px-2.5 py-2 text-xs transition-colors duration-150 hover:text-brand-lime ${
                  viewMode === 'table'
                    ? 'bg-brand-surface-card text-brand-lime shadow-xs'
                    : 'bg-transparent text-brand-text-secondary'
                }`}
                aria-pressed={viewMode === 'table'}
                onClick={() => setViewMode('table')}
              >
                Table
              </button>
              <button
                type="button"
                className={`cursor-pointer rounded-lg border-0 px-2.5 py-2 text-xs transition-colors duration-150 hover:text-brand-lime ${
                  viewMode === 'cards'
                    ? 'bg-brand-surface-card text-brand-lime shadow-xs'
                    : 'bg-transparent text-brand-text-secondary'
                }`}
                aria-pressed={viewMode === 'cards'}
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
            className={`${controlField} flex-1 basis-55 sm:max-w-95`}
            placeholder="Search by name or slug"
            value={searchInput}
            onChange={(e) => setSearchInput(e.currentTarget.value)}
            aria-label="Search organizations"
          />
          <span className="rounded-md border border-brand-border bg-brand-surface-card px-2.5 py-1 text-xs text-brand-text-muted">
            {loading ? 'Loading…' : loadError ? 'Unavailable' : organizations.length + ' shown'}
          </span>
        </div>

        {loadError ? (
          <PanelError message={loadError} onRetry={refresh} />
        ) : loading ? (
          <PanelLoading label="Loading organizations" />
        ) : organizations.length === 0 ? (
          <div className="rounded-lg border border-brand-border bg-brand-surface-card px-6 py-9 text-center text-sm text-brand-text-secondary">
            <strong className="mb-1.5 block text-brand-text-primary">
              {debouncedQuery ? 'No matching organizations' : 'No organizations yet'}
            </strong>
            <p className="m-0">
              {debouncedQuery
                ? 'Try a different name or slug.'
                : 'Create an organization to manage members and roles.'}
            </p>
          </div>
        ) : viewMode === 'table' ? (
          <div className="@container overflow-x-auto rounded-lg border border-brand-border bg-brand-surface-card">
            <table className={controlTable}>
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
                    <td
                      data-label="Slug"
                      className="border-b border-brand-border px-4 py-3 text-left"
                    >
                      <code>{org.slug}</code>
                    </td>
                    <td
                      data-label="Status"
                      className="border-b border-brand-border px-4 py-3 text-left"
                    >
                      <Badge
                        variant={org.status === 'active' ? 'success' : 'warning'}
                        size="sm"
                        dot
                      >
                        {org.status}
                      </Badge>
                    </td>
                    <td
                      data-label="Members"
                      className="border-b border-brand-border px-4 py-3 text-left"
                    >
                      {org.member_count}
                    </td>
                    <td
                      data-label="Version"
                      className="border-b border-brand-border px-4 py-3 text-left"
                    >
                      <code>v{org.version}</code>
                    </td>
                    <td
                      data-label="Updated"
                      className="border-b border-brand-border px-4 py-3 text-left"
                    >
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
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-4">
            {organizations.map((org) => (
              <article
                key={org.id}
                className="flex min-w-0 flex-col gap-3.5 task-surface p-4 wrap-anywhere"
              >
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
              className={controlField}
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
              className={controlField}
              value={newOrgSlug}
              onChange={(e) => setNewOrgSlug(e.currentTarget.value)}
              placeholder="acme-corp"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
            <span>Logo URL (optional)</span>
            <input
              type="url"
              className={controlField}
              value={newOrgLogo}
              onChange={(e) => setNewOrgLogo(e.currentTarget.value)}
              placeholder="https://acme.example/logo.png"
            />
          </label>
        </div>
      </Modal>

      {drawerOpen && selectedOrg && (
        <Inspector title="Organization inspector" onClose={closeDetail}>
          <aside className="flex h-full w-full min-w-0 flex-col overflow-hidden border-l border-brand-border bg-brand-surface-card">
            <div className="flex items-center justify-between gap-3 border-b border-brand-border p-4 wrap-anywhere sm:px-5">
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
                onClick={closeDetail}
              >
                Close
              </button>
            </div>

            <div className="flex flex-col gap-5 overflow-y-auto p-5">
              <div className="flex flex-wrap gap-2.5">
                <Button
                  variant={selectedOrg.status === 'suspended' ? 'success' : 'primary'}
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
                      className={controlField}
                      value={editName}
                      onChange={(e) => setEditName(e.currentTarget.value)}
                      disabled={!canMutate}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
                    <span>Slug</span>
                    <input
                      type="text"
                      className={controlField}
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
                    className={controlField}
                    value={editMetadata}
                    onChange={(e) => setEditMetadata(e.currentTarget.value)}
                    disabled={!canMutate}
                  />
                </label>
                <Button
                  variant="success"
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
                  <PanelLoading label="Loading members" />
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
                  className="grid min-w-0 grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_4.5rem_auto] [&>button]:h-10 [&>input]:min-w-0"
                  onSubmit={(e) => void handleCreateInvitation(e)}
                >
                  <input
                    type="email"
                    required
                    className={controlField}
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
                    className={controlField}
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
        </Inspector>
      )}
    </>
  );
}
