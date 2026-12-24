'use client';

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  type TransitionEvent
} from 'react';
import { iconButton } from './controlStyles';
import { Button } from './Button';

interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'primary' | 'success';
  loading?: boolean;
  confirmDisabled?: boolean;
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
  confirmDisabled = false,
  onConfirm,
  onCancel,
  children
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [prevOpen, setPrevOpen] = useState(open);
  const [closing, setClosing] = useState(false);

  if (open !== prevOpen) {
    setPrevOpen(open);
    setClosing(!open);
  }

  const visible = open || closing;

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
      return;
    }

    if (dialog.open || dialog.hasAttribute('open')) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  useEffect(() => {
    if (!closing) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setClosing(false), reduced ? 0 : 260);
    return () => window.clearTimeout(timer);
  }, [closing]);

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

  function handleTransitionEnd(event: TransitionEvent<HTMLDialogElement>) {
    if (
      !open &&
      closing &&
      event.target === dialogRef.current &&
      event.propertyName === 'transform'
    ) {
      setClosing(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-auto overscroll-contain rounded-2xl border-0 bg-transparent p-0 text-brand-text-primary shadow-[0_16px_64px_-12px_rgb(16_24_40/0.25),0_2px_8px_rgb(16_24_40/0.08)] backdrop:bg-slate-950/45 backdrop:backdrop-blur-[2px] motion-reduce:backdrop:backdrop-blur-none"
      aria-label={title}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      onTransitionEnd={handleTransitionEnd}
    >
      {visible ? (
        <div
          inert={!open}
          className={`w-full max-w-lg rounded-2xl border bg-brand-surface-card ${
            variant === 'danger' ? 'border-brand-danger-border' : 'border-brand-border'
          }`}
        >
          <div className="flex items-start justify-between gap-3 px-4 pt-5 pb-2 sm:px-6 sm:pt-6">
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
              className={iconButton}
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
            <div className="px-4 py-2 text-sm leading-relaxed text-brand-text-secondary sm:px-6">
              {children}
            </div>
          ) : null}

          <div className="mt-4 flex flex-col-reverse gap-2 border-t border-brand-border px-4 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:gap-3 sm:px-6">
            <Button variant="secondary" onClick={onCancel} disabled={loading}>
              {cancelText}
            </Button>
            <Button
              variant={variant}
              onClick={onConfirm}
              disabled={loading || confirmDisabled}
              loading={loading}
            >
              {confirmText}
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
