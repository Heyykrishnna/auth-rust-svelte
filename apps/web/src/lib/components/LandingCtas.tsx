'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { subscribeControlAuthChannel, useResolvedDeveloper } from '$lib/stores/control';

export function LandingHeaderCtas() {
  const developer = useResolvedDeveloper();

  useEffect(() => {
    return subscribeControlAuthChannel(() => {});
  }, []);

  if (developer) {
    return (
      <div className="flex items-center justify-end gap-4">
        <Link
          href="/control"
          className="inline-flex h-9 items-center justify-center rounded-[10px] border border-control-button-edge bg-control-button px-3.5 text-[13px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_1px_2px_rgba(0,0,0,0.06)] transition-[background-color,scale] duration-150 ease-out hover:bg-control-button-hover focus-visible:outline-control-button motion-safe:active:scale-97"
        >
          Open Control Plane
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end gap-4">
      <Link
        href="/control/login"
        prefetch={false}
        className="hidden text-[13px] font-medium text-zinc-600 transition-colors duration-150 ease-out hover:text-zinc-900 focus-visible:outline-control-button md:inline-block"
      >
        Sign In
      </Link>
      <Link
        href="/control/login?mode=signup"
        prefetch={false}
        className="inline-flex h-9 items-center justify-center rounded-[10px] border border-control-button-edge bg-control-button px-3.5 text-[13px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_1px_2px_rgba(0,0,0,0.06)] transition-[background-color,scale] duration-150 ease-out hover:bg-control-button-hover focus-visible:outline-control-button motion-safe:active:scale-97"
      >
        Start Building
      </Link>
    </div>
  );
}

export function LandingHeroCtas() {
  const developer = useResolvedDeveloper();

  useEffect(() => {
    return subscribeControlAuthChannel(() => {});
  }, []);

  if (developer) {
    return (
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/control"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-control-button-edge bg-control-button px-4 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_1px_2px_rgba(0,0,0,0.08)] transition-[background-color,scale] duration-150 ease-out hover:bg-control-button-hover focus-visible:outline-control-button motion-safe:active:scale-97"
        >
          Open Control Plane
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className="size-3.5">
            <path
              d="M3.5 4.5 7 8l-3.5 3.5M8.5 11.5h4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
        <Link
          href="/control?view=security"
          className="inline-flex h-10 items-center justify-center rounded-[10px] border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[background-color,border-color,scale] duration-150 ease-out hover:border-zinc-300 hover:bg-zinc-50 focus-visible:outline-control-button motion-safe:active:scale-97"
        >
          Account Security
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
      <Link
        href="/control/login?mode=signup"
        prefetch={false}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-control-button-edge bg-control-button px-4 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_1px_2px_rgba(0,0,0,0.08)] transition-[background-color,scale] duration-150 ease-out hover:bg-control-button-hover focus-visible:outline-control-button motion-safe:active:scale-97"
      >
        Start Building
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className="size-3.5">
          <path
            d="M3.5 4.5 7 8l-3.5 3.5M8.5 11.5h4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </Link>
      <Link
        href="/control"
        className="inline-flex h-10 items-center justify-center rounded-[10px] border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[background-color,border-color,scale] duration-150 ease-out hover:border-zinc-300 hover:bg-zinc-50 focus-visible:outline-control-button motion-safe:active:scale-97"
      >
        Open Control Plane
      </Link>
    </div>
  );
}
