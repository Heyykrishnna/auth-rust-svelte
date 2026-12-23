'use client';

import { controlField } from '../controlStyles';
import { PanelLoading } from './PanelLoading';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { controlApi } from '$lib/api/control';
import type { EnvironmentKind, EnvironmentPermissionDto, EnvironmentRoleDto } from '$lib/api/types';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { DeleteButton } from '$lib/components/DeleteButton';
import { Dropdown } from '$lib/components/Dropdown';
import { Modal } from '$lib/components/Modal';
import { SelectionRow } from '$lib/components/SelectionRow';
import { addToast } from '$lib/components/Toast';
import { SectionHeader } from './SectionHeader';

interface RolesPermissionsPanelProps {
  appId: string;
  envKind: EnvironmentKind;
  canMutate: boolean;
}

export function RolesPermissionsPanel({ appId, envKind, canMutate }: RolesPermissionsPanelProps) {
  const [permissions, setPermissions] = useState<EnvironmentPermissionDto[]>([]);
  const [roles, setRoles] = useState<EnvironmentRoleDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'application' | 'organization'>('all');
  const [busy, setBusy] = useState(false);

  const [newPermSlug, setNewPermSlug] = useState('');
  const [newPermDesc, setNewPermDesc] = useState('');

  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<EnvironmentRoleDto | null>(null);
  const [roleSlug, setRoleSlug] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleScope, setRoleScope] = useState<'application' | 'organization'>('organization');
  const [roleDesc, setRoleDesc] = useState('');
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [roleFormError, setRoleFormError] = useState('');

  const filteredRoles =
    scopeFilter === 'all' ? roles : roles.filter((r) => r.scope === scopeFilter);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const [permList, roleList] = await Promise.all([
        controlApi.listEnvironmentPermissions(appId, envKind),
        controlApi.listEnvironmentRoles(appId, envKind)
      ]);
      setPermissions(permList);
      setRoles(roleList);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to load RBAC catalog', 'error');
    } finally {
      setLoading(false);
    }
  }, [appId, envKind]);

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      try {
        const [permList, roleList] = await Promise.all([
          controlApi.listEnvironmentPermissions(appId, envKind),
          controlApi.listEnvironmentRoles(appId, envKind)
        ]);
        if (!active) return;
        setPermissions(permList);
        setRoles(roleList);
      } catch (err) {
        if (active) {
          addToast(err instanceof Error ? err.message : 'Failed to load RBAC catalog', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [appId, envKind]);

  async function handleCreatePermission(e: FormEvent) {
    e.preventDefault();
    if (!canMutate || !newPermSlug.trim()) return;
    setBusy(true);
    try {
      await controlApi.createEnvironmentPermission(appId, envKind, {
        slug: newPermSlug.trim().toLowerCase(),
        description: newPermDesc.trim() || undefined
      });
      setNewPermSlug('');
      setNewPermDesc('');
      addToast('Permission created', 'success');
      await loadCatalog();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to create permission', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePermission(permissionId: string) {
    if (!canMutate) return;
    setBusy(true);
    try {
      await controlApi.deleteEnvironmentPermission(appId, envKind, permissionId);
      addToast('Permission removed', 'info');
      await loadCatalog();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to delete permission', 'error');
    } finally {
      setBusy(false);
    }
  }

  function openCreateRoleModal() {
    setEditingRole(null);
    setRoleSlug('');
    setRoleName('');
    setRoleScope('organization');
    setRoleDesc('');
    setSelectedPerms([]);
    setRoleFormError('');
    setRoleModalOpen(true);
  }

  function openEditRoleModal(role: EnvironmentRoleDto) {
    setEditingRole(role);
    setRoleSlug(role.slug);
    setRoleName(role.name);
    setRoleScope(role.scope === 'application' ? 'application' : 'organization');
    setRoleDesc(role.description);
    setSelectedPerms([...role.permissions]);
    setRoleFormError('');
    setRoleModalOpen(true);
  }

  function togglePermissionSelection(slug: string) {
    setSelectedPerms((prev) =>
      prev.includes(slug) ? prev.filter((p) => p !== slug) : [...prev, slug]
    );
  }

  async function handleSaveRole() {
    if (!canMutate) return;
    setRoleFormError('');
    setBusy(true);
    try {
      if (editingRole) {
        await controlApi.updateEnvironmentRole(appId, envKind, editingRole.id, {
          name: roleName.trim(),
          description: roleDesc.trim(),
          permissions: selectedPerms
        });
        addToast('Role updated', 'success');
      } else {
        await controlApi.createEnvironmentRole(appId, envKind, {
          slug: roleSlug.trim().toLowerCase(),
          name: roleName.trim(),
          scope: roleScope,
          description: roleDesc.trim() || undefined,
          permissions: selectedPerms
        });
        addToast('Custom role created', 'success');
      }
      setRoleModalOpen(false);
      await loadCatalog();
    } catch (err) {
      setRoleFormError(err instanceof Error ? err.message : 'Failed to save role');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRole(role: EnvironmentRoleDto) {
    if (!canMutate || role.is_system) return;
    setBusy(true);
    try {
      await controlApi.deleteEnvironmentRole(appId, envKind, role.id);
      addToast(`Role '${role.slug}' deleted`, 'info');
      await loadCatalog();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to delete role', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section
        className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6"
        aria-label="Custom roles and permissions"
      >
        <SectionHeader
          title="Roles & Permissions"
          description="Define custom environment permissions and assign them to application-wide or organization-scoped roles."
        >
          {canMutate ? (
            <Button size="sm" onClick={openCreateRoleModal}>
              Create Custom Role
            </Button>
          ) : null}
        </SectionHeader>

        <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4 task-surface p-4.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="m-0 text-base font-semibold text-brand-text-primary">
                  Roles ({filteredRoles.length})
                </h2>
                <p className="mt-1 mb-0 text-xs text-brand-text-muted">
                  System roles are protected; custom roles can be edited or removed anytime.
                </p>
              </div>
              <div
                className="inline-flex max-w-full flex-wrap rounded-xl border border-brand-border bg-brand-surface p-1"
                role="tablist"
                aria-label="Role scope filter"
              >
                {(
                  [
                    ['all', 'All'],
                    ['organization', 'Organization'],
                    ['application', 'Application']
                  ] as const
                ).map(([scope, label]) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => setScopeFilter(scope)}
                    className={`cursor-pointer rounded-lg border-0 px-2.5 py-2 text-xs transition-colors duration-150 hover:text-brand-lime ${
                      scopeFilter === scope
                        ? 'bg-brand-surface-card text-brand-lime shadow-xs'
                        : 'bg-transparent text-brand-text-secondary'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <PanelLoading label="Loading roles" />
            ) : filteredRoles.length === 0 ? (
              <p className="m-0 text-xs text-brand-text-muted">
                No roles match the selected scope.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {filteredRoles.map((role) => (
                  <article
                    key={role.id}
                    className="flex items-start justify-between gap-3 rounded-md border border-brand-border bg-brand-surface px-3.5 py-3"
                  >
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm text-brand-text-primary">{role.name}</strong>
                        <code className="text-xs text-brand-text-secondary">{role.slug}</code>
                        <Badge variant="neutral" size="sm">
                          {role.scope}
                        </Badge>
                        {role.is_system ? (
                          <Badge variant="warning" size="sm">
                            System
                          </Badge>
                        ) : null}
                      </div>
                      {role.description ? (
                        <p className="m-0 block text-xs text-brand-text-muted">
                          {role.description}
                        </p>
                      ) : null}
                      <div className="flex flex-wrap gap-1.5">
                        {role.permissions.length === 0 ? (
                          <span className="text-xs text-brand-text-muted">
                            No explicit permissions attached
                          </span>
                        ) : (
                          role.permissions.map((perm) => (
                            <code
                              key={perm}
                              className="rounded border border-brand-border bg-brand-surface-card px-2 py-0.5 text-xs text-brand-text-secondary"
                            >
                              {perm}
                            </code>
                          ))
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {canMutate && !role.is_system ? (
                        <>
                          <Button size="sm" onClick={() => openEditRoleModal(role)}>
                            Edit
                          </Button>
                          <DeleteButton
                            label="Delete role"
                            disabled={busy}
                            onClick={() => void handleDeleteRole(role)}
                          />
                        </>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-4 task-surface p-4.5">
            <div>
              <h2 className="m-0 text-base font-semibold text-brand-text-primary">
                Permissions ({permissions.length})
              </h2>
              <p className="mt-1 mb-0 text-xs text-brand-text-muted">
                Granular capability slugs embedded into tenant ES256 access tokens.
              </p>
            </div>

            {canMutate ? (
              <form
                className="grid min-w-0 gap-2 sm:grid-cols-2 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] [&>button]:h-10 [&>input]:min-w-0"
                onSubmit={(e) => void handleCreatePermission(e)}
              >
                <input
                  type="text"
                  className={controlField}
                  required
                  placeholder="billing:invoices:write"
                  value={newPermSlug}
                  onChange={(e) => setNewPermSlug(e.currentTarget.value)}
                  disabled={busy}
                  aria-label="Permission slug"
                />
                <input
                  type="text"
                  className={controlField}
                  placeholder="Description (optional)"
                  value={newPermDesc}
                  onChange={(e) => setNewPermDesc(e.currentTarget.value)}
                  disabled={busy}
                  aria-label="Permission description"
                />
                <Button size="sm" type="submit" disabled={busy}>
                  Add
                </Button>
              </form>
            ) : null}

            <div className="flex flex-col gap-2.5">
              {permissions.map((perm) => (
                <div
                  key={perm.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-brand-border bg-brand-surface px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <code className="text-xs wrap-anywhere text-brand-text-primary">
                      {perm.slug}
                    </code>
                    {perm.description ? (
                      <span className="mt-0.5 block text-xs text-brand-text-muted">
                        {perm.description}
                      </span>
                    ) : null}
                  </div>
                  {canMutate ? (
                    <DeleteButton
                      label="Remove permission"
                      disabled={busy}
                      onClick={() => void handleDeletePermission(perm.id)}
                    />
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <Modal
        open={roleModalOpen}
        title={editingRole ? `Edit Role: ${editingRole.slug}` : 'Create Custom Role'}
        description="Attach environment permission slugs to define granular access policies."
        variant={editingRole ? 'success' : 'primary'}
        confirmText={editingRole ? 'Save Role' : 'Create Role'}
        loading={busy}
        onConfirm={() => void handleSaveRole()}
        onCancel={() => setRoleModalOpen(false)}
      >
        <div className="flex flex-col gap-3.5">
          {roleFormError ? (
            <p className="m-0 text-xs text-brand-danger-text" role="alert">
              {roleFormError}
            </p>
          ) : null}
          {!editingRole ? (
            <>
              <label className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
                <span>Role Slug</span>
                <input
                  type="text"
                  className={controlField}
                  required
                  value={roleSlug}
                  onChange={(e) => setRoleSlug(e.currentTarget.value)}
                  placeholder="org:billing_admin"
                />
              </label>
              <div className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
                <span>Scope</span>
                <Dropdown
                  label="Role scope"
                  value={roleScope}
                  onChange={setRoleScope}
                  className="w-full"
                  options={[
                    { value: 'organization', label: 'Organization' },
                    { value: 'application', label: 'Application' }
                  ]}
                />
              </div>
            </>
          ) : null}
          <label className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
            <span>Display Name</span>
            <input
              type="text"
              className={controlField}
              required
              value={roleName}
              onChange={(e) => setRoleName(e.currentTarget.value)}
              placeholder="Billing Admin"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
            <span>Description</span>
            <input
              type="text"
              className={controlField}
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.currentTarget.value)}
              placeholder="Can manage invoices and subscriptions"
            />
          </label>

          <div className="flex flex-col gap-1.5 text-xs text-brand-text-secondary">
            <span>Attached Permissions ({selectedPerms.length})</span>
            <div className="grid max-h-55 grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-2 overflow-y-auto rounded-md border border-brand-border bg-brand-surface p-2">
              {permissions.map((perm) => (
                <SelectionRow
                  key={perm.id}
                  label={perm.slug}
                  checked={selectedPerms.includes(perm.slug)}
                  onChange={() => togglePermissionSelection(perm.slug)}
                >
                  <code className="wrap-anywhere">{perm.slug}</code>
                </SelectionRow>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
}
