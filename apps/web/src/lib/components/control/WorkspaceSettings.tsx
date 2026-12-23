'use client';

import { controlField } from '../controlStyles';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { controlApi } from '$lib/api/control';
import type { WorkspaceSummary } from '$lib/api/types';
import { Button } from '$lib/components/Button';
import { CopyButton } from '$lib/components/CopyButton';
import { DeleteButton } from '$lib/components/DeleteButton';
import { addToast } from '$lib/components/Toast';
import { canManageTeam } from '$lib/control/permissions';
import { prepareWorkspaceLogo, workspaceLogoAccept } from '$lib/control/workspace-logo';
import { WorkspaceAvatar } from './WorkspaceAvatar';

interface WorkspaceSettingsProps {
  workspace: WorkspaceSummary;
  onUpdated: (workspace: WorkspaceSummary) => void;
}

export function WorkspaceSettings({ workspace, onUpdated }: WorkspaceSettingsProps) {
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const [nameError, setNameError] = useState('');
  const [logoError, setLogoError] = useState('');
  const [pending, setPending] = useState<'name' | 'logo' | 'remove' | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const name = draft ?? workspace.name;
  const canEdit = canManageTeam(workspace.role);
  const dirty = name.trim() !== workspace.name;

  async function saveName(event: FormEvent) {
    event.preventDefault();
    if (!canEdit || !dirty || pending) return;
    setPending('name');
    setNameError('');
    try {
      onUpdated(await controlApi.updateWorkspace(workspace.id, { name: name.trim() }));
      setDraft(undefined);
      addToast('Workspace name saved', 'success');
    } catch (err) {
      setNameError(err instanceof Error ? err.message : 'Could not save the workspace name.');
    } finally {
      setPending(undefined);
    }
  }

  async function replaceLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || !canEdit || pending) return;
    setPending('logo');
    setLogoError('');
    try {
      const jpeg = await prepareWorkspaceLogo(file);
      onUpdated(
        await controlApi.updateWorkspace(workspace.id, {
          logo: { action: 'replace', jpeg }
        })
      );
      addToast('Workspace logo saved', 'success');
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Could not upload the workspace logo.');
    } finally {
      setPending(undefined);
    }
  }

  async function removeLogo() {
    if (!workspace.logo_version || !canEdit || pending) return;
    setPending('remove');
    setLogoError('');
    try {
      onUpdated(
        await controlApi.updateWorkspace(workspace.id, {
          logo: { action: 'remove' }
        })
      );
      addToast('Workspace logo removed', 'success');
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Could not remove the workspace logo.');
    } finally {
      setPending(undefined);
    }
  }

  async function copyId() {
    try {
      await navigator.clipboard.writeText(workspace.id);
      addToast('Workspace ID copied', 'success');
    } catch {
      addToast('Could not copy the workspace ID. Select the ID to copy it manually.', 'warning');
    }
  }

  return (
    <>
      <header className="grid gap-1.5">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Settings</h1>
        <p className="text-sm leading-relaxed text-brand-text-secondary">
          Manage your workspace name, logo, and identifiers.
        </p>
      </header>

      <section className="min-w-0 task-surface" aria-labelledby="workspace-profile-heading">
        <header className="rounded-t-xl border-b border-brand-border bg-brand-surface-raised p-4 sm:px-6">
          <h2 className="font-heading text-lg font-bold" id="workspace-profile-heading">
            Workspace profile
          </h2>
          {!canEdit ? (
            <p className="mt-1 text-sm text-brand-text-secondary">
              Owners and admins can edit the workspace profile.
            </p>
          ) : null}
        </header>

        <div className="divide-y divide-brand-border">
          <div className="grid min-w-0 gap-3 px-4 py-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6 sm:px-6 sm:py-6">
            <div>
              <h3 className="text-sm font-semibold">Logo</h3>
              {canEdit ? (
                <p
                  className="mt-1 text-xs leading-relaxed text-brand-text-secondary"
                  id="workspace-logo-hint"
                >
                  Square PNG, JPEG, or WebP. Up to 5 MB.
                </p>
              ) : null}
            </div>
            <div className="grid min-w-0 gap-2">
              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <WorkspaceAvatar
                  workspace={workspace}
                  alt="Workspace logo"
                  className="size-20 text-2xl"
                />
                {canEdit ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={workspaceLogoAccept}
                      onChange={(e) => void replaceLogo(e)}
                      aria-label="Workspace logo file"
                      aria-describedby="workspace-logo-hint"
                      disabled={Boolean(pending)}
                      hidden
                    />
                    <Button
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={Boolean(pending)}
                      loading={pending === 'logo'}
                    >
                      {pending !== 'logo' ? (
                        <svg
                          className="size-4"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M12 16V4m-4 4 4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
                        </svg>
                      ) : null}
                      {workspace.logo_version ? 'Replace image' : 'Upload image'}
                    </Button>
                    {workspace.logo_version ? (
                      <DeleteButton
                        label="Remove logo"
                        onClick={() => void removeLogo()}
                        disabled={Boolean(pending)}
                      />
                    ) : null}
                  </div>
                ) : null}
              </div>
              {logoError ? (
                <p className="text-sm text-brand-danger-text" role="alert">
                  {logoError}
                </p>
              ) : null}
            </div>
          </div>

          <form
            className="grid min-w-0 gap-3 px-4 py-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6 sm:px-6 sm:py-6"
            onSubmit={(e) => void saveName(e)}
          >
            <label htmlFor="workspace-profile-name" className="text-sm font-semibold sm:pt-2.5">
              Workspace name
            </label>
            <div className="grid max-w-lg min-w-0 gap-3">
              <input
                id="workspace-profile-name"
                className={controlField}
                value={name}
                onChange={(event) => setDraft(event.currentTarget.value)}
                readOnly={!canEdit || Boolean(pending)}
                required
                minLength={2}
                maxLength={120}
              />
              {nameError ? (
                <p className="text-sm text-brand-danger-text" role="alert">
                  {nameError}
                </p>
              ) : null}
              {canEdit && dirty ? (
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={Boolean(pending)}
                    onClick={() => {
                      setDraft(undefined);
                      setNameError('');
                    }}
                  >
                    Discard
                  </Button>
                  <Button
                    variant="success"
                    size="sm"
                    type="submit"
                    disabled={Boolean(pending)}
                    loading={pending === 'name'}
                  >
                    Save changes
                  </Button>
                </div>
              ) : null}
            </div>
          </form>

          <div className="grid min-w-0 gap-3 px-4 py-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6 sm:px-6 sm:py-6">
            <div>
              <h3 className="text-sm font-semibold">Workspace ID</h3>
              <p className="mt-1 text-xs leading-relaxed text-brand-text-secondary">
                Use this ID in Signet API requests.
              </p>
            </div>
            <div className="grid max-w-lg min-w-0 gap-3">
              <div className="flex min-h-10 min-w-0 items-center gap-2 rounded-lg border border-brand-border-hover bg-brand-surface-input pl-3">
                <code className="min-w-0 flex-1 text-xs break-all text-brand-text-primary select-all">
                  {workspace.id}
                </code>
                <CopyButton
                  className="mr-1.5"
                  label="Copy workspace ID"
                  onClick={() => void copyId()}
                />
              </div>
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-brand-text-secondary">
                <span>Slug</span>
                <code className="min-w-0 break-all">{workspace.slug}</code>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
