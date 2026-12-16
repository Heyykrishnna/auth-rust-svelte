'use client';

import { useEffect, useRef, type MouseEvent, type ReactNode, type SyntheticEvent } from 'react';
import { Button } from './Button';

interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

export function Modal({
  open,
  title,
  description,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'primary',
  loading = false,
  onConfirm,
  onCancel,
  children
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open || dialog.hasAttribute('open')) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  function handleBackdropClick(e: MouseEvent<HTMLDialogElement>) {
    if (e.target === e.currentTarget && !loading) {
      onCancel();
    }
  }

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    if (!loading) {
      onCancel();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-xl border-0 bg-transparent p-0 text-brand-text-primary backdrop:bg-black/80"
      aria-label={title}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
    >
      {open ? (
        <div
          className={`w-full max-w-lg overflow-hidden rounded-xl border bg-brand-surface-card shadow-2xl ${
            variant === 'danger' ? 'border-brand-danger-border' : 'border-brand-border-focus'
          }`}
        >
          <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-2">
            <div className="grid min-w-0 gap-1.5">
              <h3 className="m-0 font-heading text-lg font-semibold text-brand-text-primary">
                {title}
              </h3>
              {description ? (
                <p className="m-0 text-sm leading-relaxed text-brand-text-secondary">
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              className="inline-grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border-0 bg-transparent p-0 text-zinc-400 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-action-focus"
              onClick={onCancel}
              disabled={loading}
              aria-label="Close dialog"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {children ? (
            <div className="px-6 py-2 text-sm leading-relaxed text-brand-text-secondary">
              {children}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-3 px-6 pt-4 pb-6">
            <button
              type="button"
              className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent px-4 py-2 text-sm font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              onClick={onCancel}
              disabled={loading}
            >
              {cancelText}
            </button>
            <Button variant={variant} onClick={onConfirm} disabled={loading} loading={loading}>
              {confirmText}
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
