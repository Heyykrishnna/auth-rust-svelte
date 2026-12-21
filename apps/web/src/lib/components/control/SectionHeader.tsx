import type { ReactNode } from 'react';

interface SectionHeaderProps {
  title: string;
  description: string;
  children?: ReactNode;
}

export function SectionHeader({ title, description, children }: SectionHeaderProps) {
  return (
    <header className="flex min-w-0 flex-wrap items-end justify-between gap-4 border-b border-brand-border pb-4">
      <div className="min-w-0 flex-1 basis-60">
        <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-brand-text-primary sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-brand-text-secondary">
          {description}
        </p>
      </div>
      {children ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
      ) : null}
    </header>
  );
}
