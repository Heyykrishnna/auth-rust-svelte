'use client';

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type SyntheticEvent
} from 'react';
import { ApiError } from '$lib/api/client';
import { securityApi } from '$lib/api/security';
import { Button } from '$lib/components/Button';
import { Input } from '$lib/components/Input';
import { OtpInput } from '$lib/components/OtpInput';

interface StepUpModalProps {
  open: boolean;
  title?: string;
  description?: string;
  onSuccess: (token: string) => void;
  onCancel: () => void;
}

function StepUpForm({
  title,
  description,
  onSuccess,
  onCancel
}: {
  title: string;
  description: string;
  onSuccess: (token: string) => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<'password' | 'totp'>('password');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await securityApi.stepUp({
        password: mode === 'password' ? password : undefined,
        totp_code: mode === 'totp' ? totpCode : undefined
      });
      onSuccess(res.step_up_token);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Verification failed. Please check your credentials.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 rounded-xl border border-brand-border bg-brand-surface-card p-6 text-brand-text-primary shadow-2xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg border border-brand-lime/30 bg-brand-lime/10 text-brand-lime">
            <svg
              className="size-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <h3 className="m-0 font-heading text-lg font-bold text-brand-text-primary">{title}</h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="cursor-pointer border-0 bg-transparent p-1 text-brand-text-secondary hover:text-brand-text-primary"
          aria-label="Close"
        >
          <svg
            className="size-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <p className="m-0 text-xs leading-relaxed text-brand-text-secondary">{description}</p>

      <div className="flex gap-2 rounded-lg border border-brand-border bg-brand-surface-raised p-1">
        <button
          type="button"
          onClick={() => setMode('password')}
          className={`flex-1 cursor-pointer rounded-md border-0 py-1.5 text-xs font-semibold transition-colors ${
            mode === 'password'
              ? 'bg-brand-surface-card text-brand-lime shadow'
              : 'bg-transparent text-brand-text-muted hover:text-brand-text-secondary'
          }`}
        >
          Account Password
        </button>
        <button
          type="button"
          onClick={() => setMode('totp')}
          className={`flex-1 cursor-pointer rounded-md border-0 py-1.5 text-xs font-semibold transition-colors ${
            mode === 'totp'
              ? 'bg-brand-surface-card text-brand-lime shadow'
              : 'bg-transparent text-brand-text-muted hover:text-brand-text-secondary'
          }`}
        >
          Authenticator Code
        </button>
      </div>

      {error ? (
        <div
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"
          role="alert"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={(e) => void handleVerify(e)} className="flex flex-col gap-4">
        {mode === 'password' ? (
          <Input
            id="stepup-pwd"
            type="password"
            label="Current Password"
            placeholder="••••••••••••"
            value={password}
            onChange={setPassword}
            required
          />
        ) : (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-brand-text-secondary">
              6-Digit Authenticator Code
            </span>
            <div className="flex justify-center py-2">
              <OtpInput
                value={totpCode}
                onChange={setTotpCode}
                disabled={loading}
                onComplete={setTotpCode}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="cursor-pointer rounded-lg border-0 bg-transparent px-3 py-1.5 text-xs font-medium text-brand-text-secondary hover:text-brand-text-primary"
          >
            Cancel
          </button>
          <Button type="submit" size="sm" loading={loading} disabled={loading}>
            Verify &amp; Continue
          </Button>
        </div>
      </form>
    </div>
  );
}

export function StepUpModal({
  open = false,
  title = 'Step-Up Verification',
  description = 'Confirm your identity with your password or authenticator code to proceed with this sensitive action.',
  onSuccess,
  onCancel
}: StepUpModalProps) {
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

  function handleBackdrop(e: MouseEvent<HTMLDialogElement>) {
    if (e.target === e.currentTarget) {
      onCancel();
    }
  }

  function handleCancel(e: SyntheticEvent<HTMLDialogElement>) {
    e.preventDefault();
    onCancel();
  }

  return (
    <dialog
      ref={dialogRef}
      onClick={handleBackdrop}
      onCancel={handleCancel}
      className="m-auto w-full max-w-md border-0 bg-transparent p-0 outline-none backdrop:bg-black/75 backdrop:backdrop-blur-sm"
    >
      {open ? (
        <StepUpForm
          key="stepup-open"
          title={title}
          description={description}
          onSuccess={onSuccess}
          onCancel={onCancel}
        />
      ) : null}
    </dialog>
  );
}
