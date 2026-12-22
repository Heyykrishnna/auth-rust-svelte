import type { ReactNode } from 'react';
import Link from 'next/link';
import { SignetLogo } from '$lib/components/SignetLogo';
import { AccessCard } from './AccessCard';
import { WorkspaceShowcase } from './WorkspaceShowcase';

export default function WorkspaceAccessLayout({ children }: { children: ReactNode }) {
  return (
    <main className="grid h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-hidden bg-brand-surface font-sans text-white scheme-dark [--font-heading:landing-manrope,system-ui,sans-serif] [--font-sans:landing-inter,system-ui,sans-serif] lg:grid-cols-2">
      <div className="relative z-10 grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)_auto] bg-brand-surface-card lg:rounded-r-4xl">
        <div className="flex h-14 items-center px-4 sm:h-16 sm:px-8">
          <Link
            href="/"
            className="group inline-flex min-h-11 items-center gap-2 rounded text-[13px] text-zinc-400 transition-colors hover:text-white"
          >
            <svg
              className="size-4 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:group-hover:-translate-x-0.5"
              aria-hidden="true"
              viewBox="0 0 24 24"
              stroke="currentColor"
              fill="none"
              strokeWidth="1.7"
            >
              <path d="M20 12H4m7-7-7 7 7 7" />
            </svg>
            Back to Signet
          </Link>
        </div>
        <div className="@container-size overflow-y-auto overscroll-contain px-4 [overflow-anchor:none] sm:px-8">
          <AccessCard>
            <Link
              href="/"
              className="mb-6 block w-fit rounded [@media(max-height:740px)]:mb-3"
              aria-label="Signet home"
            >
              <SignetLogo height={20} />
            </Link>
            {children}
          </AccessCard>
        </div>
      </div>
      <WorkspaceShowcase />
    </main>
  );
}
