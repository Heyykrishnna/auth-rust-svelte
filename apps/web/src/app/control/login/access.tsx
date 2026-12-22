import type { ReactNode } from 'react';
import { Button } from '$lib/components/Button';

export const field =
  'h-11 w-full min-w-0 rounded-lg border border-zinc-800 bg-zinc-900/80 px-3 text-base text-white outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-zinc-400 hover:border-zinc-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 sm:text-sm';
export const heading = 'font-heading text-[22px] leading-7 font-semibold tracking-tight text-white';
export const intro =
  'mt-1 mb-6 [@media(max-height:740px)]:mb-3 text-pretty text-[13px] leading-5 text-zinc-400';
export const quiet =
  'rounded text-[13px] font-medium text-blue-400 transition-colors hover:text-blue-300 hover:underline';
export const enter =
  'motion-safe:transition-[opacity,translate] motion-safe:delay-75 motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:translate-y-1 motion-safe:starting:opacity-0';

export function Submit({ loading, children }: { loading: boolean; children: ReactNode }) {
  return (
    <Button
      full
      type="submit"
      loading={loading}
      className="group mt-1 min-h-11 rounded-lg! border-blue-700! shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_3px_rgba(0,0,0,0.14)]"
    >
      {children}
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        className="size-4 motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out motion-safe:group-hover:translate-x-0.5"
      >
        <path d="M3 10h14m-6-6 6 6-6 6" />
      </svg>
    </Button>
  );
}
export function SwitchMode({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 text-center text-[13px] leading-5 text-zinc-400 [@media(max-height:740px)]:mt-3">
      {children}
    </div>
  );
}
