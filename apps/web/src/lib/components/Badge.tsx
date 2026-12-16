import type { ReactNode } from 'react';

type BadgeVariant = 'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'purple';

interface BadgeProps {
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

const SIZE_CLASSES: Record<'sm' | 'md', string> = {
  sm: 'px-2 py-1 text-[11px]',
  md: 'px-2.5 py-1.5 text-xs'
};

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-brand-surface-raised text-brand-text-primary border border-brand-border-hover',
  primary: 'bg-brand-lime text-brand-lime-ink border border-brand-lime font-semibold',
  purple: 'bg-brand-lime/10 text-brand-lime border border-brand-lime/30',
  success: 'bg-brand-success-soft text-brand-success-text border border-brand-success-border',
  warning: 'bg-brand-warning-soft text-brand-warning-text border border-brand-warning-border',
  danger: 'bg-brand-danger-soft text-brand-danger-text border border-brand-danger-border'
};

export function Badge({
  variant = 'neutral',
  size = 'md',
  dot = false,
  className = '',
  children
}: BadgeProps) {
  const classes = `inline-flex items-center gap-1.5 font-medium rounded-md tracking-wide whitespace-nowrap leading-none font-sans ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`;

  return (
    <span className={classes}>
      {dot ? <span className="size-1.5 rounded-full bg-current" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
