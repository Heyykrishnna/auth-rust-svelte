'use client';

import { useState, type HTMLInputAutoCompleteAttribute } from 'react';

interface InputProps {
  id: string;
  label?: string;
  type?: 'text' | 'email' | 'password' | 'number';
  placeholder?: string;
  value?: string;
  error?: string;
  hint?: string;
  disabled?: boolean;
  required?: boolean;
  autoComplete?: HTMLInputAutoCompleteAttribute;
  onChange?: (value: string) => void;
}

export function Input({
  id,
  label,
  type = 'text',
  placeholder,
  value = '',
  error,
  hint,
  disabled = false,
  required = false,
  autoComplete,
  onChange
}: InputProps) {
  const [showPassword, setShowPassword] = useState(false);
  const actualType = type === 'password' ? (showPassword ? 'text' : 'password') : type;

  return (
    <div className="flex flex-col gap-0">
      {label ? (
        <label className="mb-1.5 block text-xs font-medium text-brand-text-muted" htmlFor={id}>
          {label}
          {required ? (
            <span className="ml-1 text-rose-500" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}

      <div className="relative">
        <input
          id={id}
          type={actualType}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange?.(e.currentTarget.value)}
          className={`w-full rounded-md border bg-brand-surface px-3.5 py-2.5 font-sans text-sm text-brand-text-primary transition-colors outline-none placeholder:text-brand-text-subtle focus:border-brand-lime disabled:cursor-not-allowed disabled:opacity-50 ${type === 'password' ? 'pr-10' : ''} ${error ? 'border-rose-500 focus:border-rose-500' : 'border-brand-border'}`}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        />

        {type === 'password' ? (
          <button
            type="button"
            className="absolute top-1/2 right-2.5 inline-grid size-8 shrink-0 -translate-y-1/2 action-button place-items-center rounded-md"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20C7 20 2.73 16.11 1 12c.74-1.76 1.94-3.36 3.47-4.66" />
                <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c5 0 9.27 3.89 11 8a11.05 11.05 0 0 1-2.16 3.19" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            ) : (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        ) : null}
      </div>

      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-rose-400" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-brand-text-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
