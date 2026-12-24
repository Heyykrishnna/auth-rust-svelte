'use client';

import { controlField } from '../controlStyles';
import { useRef, useState, type FormEvent } from 'react';
import { controlApi } from '$lib/api/control';
import type { CreatedApplicationResponse, WorkspaceSummary } from '$lib/api/types';
import { Modal } from '$lib/components/Modal';
import { validateRedirectUriForEnv, validateSlug } from '$lib/control/validation';

interface CreateWorkspaceResourceProps {
  open?: boolean;
  kind?: 'workspace' | 'application';
  workspaceId?: string;
  onApplicationCreated: (app: CreatedApplicationResponse) => void;
  onWorkspaceCreated: (workspace: WorkspaceSummary) => void;
  onClose: () => void;
}

export function CreateWorkspaceResource({
  open = true,
  kind: requestedKind,
  workspaceId,
  onApplicationCreated,
  onWorkspaceCreated,
  onClose
}: CreateWorkspaceResourceProps) {
  const incomingKind = requestedKind ?? (workspaceId ? 'application' : 'workspace');
  const [prevOpen, setPrevOpen] = useState(open);
  const [displayKind, setDisplayKind] = useState<'workspace' | 'application'>(incomingKind);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [customSlug, setCustomSlug] = useState(false);
  const [redirect, setRedirect] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setDisplayKind(incomingKind);
      setName('');
      setSlug('');
      setCustomSlug(false);
      setRedirect('');
      setError('');
    }
  } else if (open && incomingKind !== displayKind) {
    setDisplayKind(incomingKind);
  }

  const kind = open ? incomingKind : displayKind;
  const isApplication = kind === 'application';
  const defaultSlug = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 64)
    .replace(/-+$/, '');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const cleanName = name.trim();
    const cleanSlug = (customSlug ? slug : defaultSlug).trim().toLowerCase();
    const cleanRedirect = redirect.trim();

    let validationError = validateSlug(cleanSlug) ?? '';
    if ([...cleanName].length < 2) {
      validationError = 'Enter a name with at least 2 characters.';
    }
    if (!validationError && isApplication && workspaceId && cleanRedirect) {
      validationError = validateRedirectUriForEnv('development', cleanRedirect) ?? '';
    }
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    setSaving(true);
    try {
      if (isApplication && workspaceId) {
        const created = await controlApi.createApplication({
          workspace_id: workspaceId,
          name: cleanName,
          slug: cleanSlug,
          initial_dev_redirect_uri: cleanRedirect || undefined
        });
        onApplicationCreated(created);
      } else {
        onWorkspaceCreated(await controlApi.createWorkspace({ name: cleanName, slug: cleanSlug }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not create the ${kind}.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={`Create ${kind}`}
      description={
        isApplication
          ? 'Each application gets separate development and production environments.'
          : 'Create a workspace for a new team or a separate group of applications.'
      }
      confirmText={`Create ${kind}`}
      loading={saving}
      onConfirm={() => formRef.current?.requestSubmit()}
      onCancel={onClose}
    >
      <form ref={formRef} className="grid gap-4 pt-2" onSubmit={(e) => void submit(e)}>
        <label className="grid gap-1.5 font-medium text-brand-text-primary">
          {isApplication ? 'Application name' : 'Workspace name'}
          <input
            className={`${controlField} w-full`}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            required
            maxLength={120}
          />
        </label>
        <label className="grid gap-1.5 font-medium text-brand-text-primary">
          {isApplication ? 'Application slug' : 'Workspace slug'}
          <input
            className={`${controlField} w-full`}
            value={customSlug ? slug : defaultSlug}
            onChange={(e) => {
              setCustomSlug(true);
              setSlug(e.currentTarget.value);
            }}
            required
            maxLength={64}
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        {isApplication ? (
          <label className="grid gap-1.5 font-medium text-brand-text-primary">
            <span>
              Development redirect URL{' '}
              <span className="font-normal text-brand-text-secondary">(optional)</span>
            </span>
            <input
              className={`${controlField} w-full`}
              value={redirect}
              onChange={(e) => setRedirect(e.currentTarget.value)}
              type="url"
              placeholder="http://localhost:3000/auth/callback"
            />
          </label>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-brand-danger-text">
            {error}
          </p>
        ) : null}
        <button type="submit" hidden>
          Submit
        </button>
      </form>
    </Modal>
  );
}
