'use client';

import { useId, type ChangeEvent, type ReactNode } from 'react';

interface SelectionRowProps {
  label: string;
  description?: string;
  checked?: boolean;
  disabled?: boolean;
  compact?: boolean;
  onChange?: (checked: boolean) => void;
  children?: ReactNode;
}

export function SelectionRow({
  label,
  description,
  checked = false,
  disabled = false,
  compact = false,
  onChange,
  children
}: SelectionRowProps) {
  const id = useId();

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onChange?.(event.currentTarget.checked);
  }

  return (
    <label className="group relative block min-w-0 select-none">
      <input
        type="checkbox"
        id={id}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? `${id}-description` : undefined}
        disabled={disabled}
        checked={checked}
        onChange={handleChange}
        className="peer sr-only"
      />
      <span
        className={`flex min-w-0 cursor-pointer items-center transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-action-focus peer-disabled:cursor-not-allowed peer-disabled:opacity-50 ${
          compact
            ? 'h-8 min-h-8 gap-2 rounded-lg border border-brand-border-hover bg-brand-surface-input px-2.5 text-brand-text-primary hover:border-brand-border-strong hover:bg-brand-surface-raised'
            : 'min-h-11 gap-3.5 rounded-xl border border-brand-border bg-brand-surface-card px-3.5 py-2.5 text-brand-text-primary hover:border-brand-border-strong hover:bg-brand-surface-raised'
        }`}
      >
        <span
          className={`grid shrink-0 place-items-center rounded-full transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            compact ? 'size-4' : 'size-5'
          } ${
            checked
              ? 'checkbox-circle-checked'
              : 'border border-zinc-600 bg-zinc-900/60 text-transparent group-hover:border-zinc-400'
          }`}
          aria-hidden="true"
        >
          <svg
            className={compact ? 'size-2.5' : 'size-3'}
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2.5 6.5L4.5 8.5L9.5 3.5" />
          </svg>
        </span>
        <span className="grid min-w-0 gap-0.5">
          <span
            id={`${id}-label`}
            className={`min-w-0 tracking-tight ${
              compact ? 'truncate text-xs font-medium' : 'text-sm font-medium wrap-break-word'
            } ${checked ? 'text-white' : 'text-brand-text-primary'}`}
          >
            {children ?? label}
          </span>
          {description && !compact ? (
            <span
              id={`${id}-description`}
              className="text-xs leading-relaxed text-brand-text-secondary"
            >
              {description}
            </span>
          ) : null}
        </span>
      </span>
    </label>
  );
}
