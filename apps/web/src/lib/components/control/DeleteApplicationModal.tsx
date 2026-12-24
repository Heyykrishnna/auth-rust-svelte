'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { controlApi } from '$lib/api/control';
import { Modal } from '$lib/components/Modal';
import { addToast } from '$lib/components/Toast';
import { controlField } from '$lib/components/controlStyles';

interface DeleteApplicationModalProps {
  open: boolean;
  appId: string;
  appName: string;
  onDeleted: () => Promise<void> | void;
  onClose: () => void;
}

export function DeleteApplicationModal({
  open,
  appId,
  appName,
  onDeleted,
  onClose
}: DeleteApplicationModalProps) {
  const inputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [prevOpen, setPrevOpen] = useState(open);
  const [confirmation, setConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setConfirmation('');
      setError('');
    }
  }

  const nameMatches = confirmation.trim() === appName;

  async function handleConfirm() {
    if (deleting) return;
    if (!nameMatches) {
      setError(`Type "${appName}" to confirm deletion.`);
      return;
    }
    setDeleting(true);
    setError('');
    try {
      await controlApi.deleteApplication(appId);
      addToast(`Application '${appName}' deleted`, 'warning');
      onClose();
      await onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete application.');
    } finally {
      setDeleting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void handleConfirm();
  }

  return (
    <Modal
      open={open}
      title="Delete application"
      description={`Soft-deletes '${appName}' and immediately revokes all development and production credentials.`}
      confirmText="Delete application"
      variant="danger"
      loading={deleting}
      confirmDisabled={!nameMatches}
      onConfirm={() => formRef.current?.requestSubmit()}
      onCancel={onClose}
    >
      <form ref={formRef} className="grid gap-3 pt-1" onSubmit={handleSubmit}>
        <label htmlFor={inputId} className="grid gap-2 text-xs font-medium text-brand-text-primary">
          <span>
            Type{' '}
            <code className="rounded border border-brand-border bg-brand-surface-raised px-1.5 py-0.5 font-mono text-xs text-brand-text-primary select-all">
              {appName}
            </code>{' '}
            to confirm
          </span>
          <input
            id={inputId}
            type="text"
            className={controlField}
            value={confirmation}
            onChange={(event) => {
              setConfirmation(event.currentTarget.value);
              if (error) setError('');
            }}
            placeholder={appName}
            autoComplete="off"
            autoFocus
            disabled={deleting}
          />
        </label>
        {error ? (
          <p role="alert" className="m-0 text-xs text-brand-danger-text">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
