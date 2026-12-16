import type { ReactNode } from 'react';

interface CardProps {
  title?: string;
  subtitle?: string;
  className?: string;
  headerActions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export function Card({
  title,
  subtitle,
  className = '',
  headerActions,
  footer,
  children
}: CardProps) {
  return (
    <div
      className={`relative min-w-0 overflow-hidden task-surface rounded-xl border border-brand-border bg-brand-surface-card text-brand-text-primary ${className}`}
    >
      {title || subtitle || headerActions ? (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border/60 px-5 py-4">
          <div className="min-w-0 flex-1">
            {title ? (
              <h3 className="font-heading text-base font-bold tracking-tight text-white">
                {title}
              </h3>
            ) : null}
            {subtitle ? (
              <p className="mt-0.5 text-xs leading-relaxed text-brand-text-secondary">{subtitle}</p>
            ) : null}
          </div>
          {headerActions ? (
            <div className="flex flex-wrap items-center gap-2">{headerActions}</div>
          ) : null}
        </header>
      ) : null}

      <div className="min-w-0 p-5">{children}</div>

      {footer ? (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-brand-border/60 bg-brand-surface-input/50 px-5 py-3.5">
          {footer}
        </footer>
      ) : null}
    </div>
  );
}
