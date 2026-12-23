'use client';

import { controlSurface } from '../controlStyles';

interface WorkspaceSearchProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function WorkspaceSearch({ label, value, onChange }: WorkspaceSearchProps) {
  return (
    <label className={`${controlSurface} flex h-10 items-center gap-2.5 px-3`}>
      <svg
        className="size-4 shrink-0 text-brand-text-muted"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4 4" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        className="w-full min-w-0 bg-transparent py-1.5 text-base text-brand-text-primary outline-none placeholder:text-brand-text-muted sm:text-sm"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    </label>
  );
}
