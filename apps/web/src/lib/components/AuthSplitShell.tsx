import type { ReactNode } from 'react';
import { Button } from './Button';
import { SignetLogo } from './SignetLogo';
import { IdentityArtwork } from './IdentityArtwork';

interface AuthSplitShellProps {
  brandName?: string;
  logoUrl?: string | null;
  footerText?: string;
  topActionLabel?: string;
  topActionHref?: string;
  onTopAction?: () => void;
  compact?: boolean;
  children: ReactNode;
}

export function AuthSplitShell({
  brandName = 'Signet',
  logoUrl = null,
  footerText = 'Signet · Authentication infrastructure for every application.',
  topActionLabel,
  topActionHref,
  onTopAction,
  compact = false,
  children
}: AuthSplitShellProps) {
  return (
    <div
      className={`mx-auto grid w-full max-w-[100rem] grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_1fr] bg-brand-surface text-brand-text-primary max-lg:gap-x-3 max-lg:px-5 max-lg:pt-6 sm:max-lg:px-10 lg:grid-cols-2 lg:grid-rows-1 ${compact ? 'min-h-115 overflow-hidden rounded-xl border border-brand-border' : 'min-h-dvh'}`}
    >
      <aside className="flex min-w-0 flex-col justify-between lg:p-10" aria-label="Brand showcase">
        <div className="flex min-h-8 items-center">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={brandName}
              className="block max-h-8 max-w-full object-contain"
            />
          ) : (
            <SignetLogo variant="light" height={26} label={brandName} />
          )}
        </div>
        <div className="hidden justify-center py-10 lg:flex">
          <IdentityArtwork />
        </div>
        <p className="hidden text-xs text-brand-text-muted lg:block">{footerText}</p>
      </aside>
      <section
        className={`min-w-0 flex-col max-lg:contents lg:m-3 lg:flex lg:rounded-2xl lg:border lg:border-brand-border lg:bg-brand-surface-card ${compact ? 'lg:p-6' : 'lg:p-10'}`}
      >
        <div className="flex min-h-8 justify-end max-lg:col-start-2 max-lg:row-start-1">
          {topActionLabel && topActionHref ? (
            <Button variant="secondary" size="sm" href={topActionHref}>
              {topActionLabel}
            </Button>
          ) : topActionLabel && onTopAction ? (
            <Button variant="secondary" size="sm" onClick={onTopAction}>
              {topActionLabel}
            </Button>
          ) : null}
        </div>

        <div className="col-span-full mx-auto my-12 flex w-full max-w-96 flex-1 flex-col justify-start lg:justify-center">
          {children}
        </div>
      </section>
    </div>
  );
}
