import type { ReactNode } from 'react';
import { Button } from './Button';
import { SignetLogo } from './SignetLogo';
import { SignetMark } from './SignetMark';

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
      className={`grid w-full grid-cols-1 bg-black text-zinc-100 lg:grid-cols-2 ${
        compact ? 'min-h-115 overflow-hidden rounded-xl border border-[#23262e]' : 'min-h-screen'
      }`}
    >
      <aside
        className={`relative flex flex-col justify-between overflow-hidden border-b border-[#1b1b1d] bg-black lg:border-r lg:border-b-0 ${
          compact ? 'min-h-50 p-6' : 'min-h-55 p-8 lg:min-h-screen lg:p-10'
        }`}
        aria-label="Brand showcase"
      >
        <div className="relative z-10">
          {logoUrl ? (
            <img src={logoUrl} alt={brandName} className="block max-h-7.5 w-auto" />
          ) : (
            <SignetLogo variant="light" height={28} label={brandName} />
          )}
        </div>

        <div
          className="relative flex min-h-35 flex-1 items-center justify-center lg:min-h-60"
          aria-hidden="true"
        >
          <div className="pointer-events-none absolute -top-1/2 left-1/2 h-[200%] w-px bg-[#1a1e16]" />
          <div className="pointer-events-none absolute top-1/2 -left-1/2 h-px w-[200%] bg-[#1a1e16]" />
          <div className="relative z-10 flex max-w-xs flex-col items-center gap-5 text-center">
            <div className="text-white">
              <SignetMark size={compact ? 76 : 116} />
            </div>
            <p className="m-0 font-heading text-sm leading-snug font-medium tracking-tight text-[#d8decf]">
              Authentication infrastructure for every application.
            </p>
          </div>
        </div>

        <div className="relative z-10 text-xs tracking-wide text-zinc-500">
          <span>{footerText}</span>
        </div>
      </aside>

      <section
        className={`relative flex flex-col justify-between bg-[#111113] ${
          compact ? 'p-6 lg:p-8' : 'p-6 sm:p-10 lg:p-14'
        }`}
      >
        <div className="flex min-h-6 justify-end">
          {topActionLabel && topActionHref ? (
            <Button size="sm" href={topActionHref}>
              {topActionLabel}
            </Button>
          ) : topActionLabel && onTopAction ? (
            <Button size="sm" onClick={onTopAction}>
              {topActionLabel}
            </Button>
          ) : null}
        </div>

        <div className="mx-auto my-6 flex w-full max-w-110 flex-1 flex-col justify-center lg:my-0">
          {children}
        </div>
      </section>
    </div>
  );
}
