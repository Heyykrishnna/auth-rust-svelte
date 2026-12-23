import Link from 'next/link';
import type { MouseEventHandler, ReactNode } from 'react';

interface ButtonProps {
  variant?: 'primary' | 'secondary' | 'success' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  loading?: boolean;
  full?: boolean;
  href?: string;
  className?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  children: ReactNode;
}

const SIZES = {
  sm: 'h-8 min-h-8 px-3 text-xs',
  md: 'h-10 min-h-10 px-4 text-sm',
  lg: 'h-11 min-h-11 px-6 text-base'
} as const;

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled = false,
  loading = false,
  full = false,
  href,
  className = '',
  onClick,
  children
}: ButtonProps) {
  const variantClass = {
    primary: 'action-button',
    success:
      'action-button [--color-control-button:#07804f] [--color-control-button-edge:#05683f] [--color-control-button-hover:#066f45]',
    secondary:
      'cursor-pointer border border-brand-border-hover bg-brand-surface-card text-brand-text-primary shadow-xs transition-[border-color,background-color,box-shadow,scale] duration-150 ease-out hover:border-brand-border-strong hover:bg-brand-surface-raised hover:shadow-sm motion-safe:active:not-focus-visible:scale-97 disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:cursor-not-allowed aria-disabled:opacity-55',
    danger: 'danger-button'
  }[variant];
  const classes = `${variantClass} relative inline-flex items-center justify-center gap-2 rounded-[10px] text-center font-medium no-underline select-none ${SIZES[size]} ${full ? 'w-full' : ''} ${className}`;
  const unavailable = disabled || loading;

  const content = (
    <>
      {loading ? (
        <span
          className="absolute size-4 shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
          aria-hidden="true"
        />
      ) : null}
      <span
        className={`inline-flex min-w-0 items-center justify-center gap-2 ${loading ? 'opacity-0' : ''}`}
      >
        {children}
      </span>
    </>
  );

  if (href) {
    if (unavailable) {
      return (
        <span className={classes} role="link" aria-busy={loading} aria-disabled="true">
          {content}
        </span>
      );
    }
    if (href.startsWith('/')) {
      return (
        <Link href={href} className={classes} onClick={onClick}>
          {content}
        </Link>
      );
    }
    return (
      <a href={href} className={classes} onClick={onClick}>
        {content}
      </a>
    );
  }

  return (
    <button
      type={type}
      disabled={unavailable}
      onClick={onClick}
      className={classes}
      aria-busy={loading}
    >
      {content}
    </button>
  );
}
