'use client';

interface WorkspaceSearchProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function WorkspaceSearch({ label, value, onChange }: WorkspaceSearchProps) {
  return (
    <label className="flex min-h-10 min-w-0 items-center gap-2.5 rounded-lg border border-brand-border-hover bg-brand-surface-input px-3 text-brand-text-secondary focus-within:border-brand-lime">
      <svg
        className="size-4 shrink-0"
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
        className="w-full min-w-0 bg-transparent py-2 text-sm text-brand-text-primary outline-none placeholder:text-brand-text-muted"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    </label>
  );
}
