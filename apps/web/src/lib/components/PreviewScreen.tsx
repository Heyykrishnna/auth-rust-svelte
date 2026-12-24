import type { ReactNode } from 'react';
import { clsx } from 'clsx';

const paths = {
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  key: 'M14 14a6 6 0 1 0-4-4l-7 7v4h4v-3h3l4-4ZM16 8h.1',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  check: 'M5 12l5 5 9-10',
  alert: 'M12 7v6m0 4h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  device: 'M3 4h18v13H3ZM8 21h8m-4-4v4',
  phone: 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1ZM11 18h2',
  server: 'M3 3h18v7H3zM3 14h18v7H3zM7 6.5h1M7 17.5h1',
  mail: 'M2 5h20v14H2zM2 5l10 8L22 5',
  code: 'm8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
  team: 'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M17 5a4 4 0 0 1 0 7m1 3q4 1 4 6'
};
type IconName = keyof typeof paths;
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      className="size-4 shrink-0"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Screen({
  step,
  children,
  section
}: {
  step: number;
  children: ReactNode[];
  section?: string;
}) {
  return (
    <div className="flex min-h-60 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200/90 bg-zinc-50/90 text-xs text-zinc-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
      {section && (
        <div className="flex h-9 shrink-0 items-center gap-2 border-b border-zinc-200/80 bg-white px-3 text-[11px] font-medium">
          <span aria-hidden="true" className="flex items-center gap-1 text-zinc-300">
            <span className="size-1.5 rounded-full bg-zinc-300" />
            <span className="size-1.5 rounded-full bg-zinc-300" />
          </span>
          <span className="h-3 w-px bg-zinc-200" aria-hidden="true" />
          <Icon name="team" />
          <span className="text-zinc-900">Studio</span>
          <span className="text-zinc-400">/</span>
          <span className="truncate text-zinc-600">{section}</span>
          <span className="ml-auto grid size-5.5 shrink-0 place-items-center rounded-full border border-blue-200/70 bg-blue-50 text-[10px] font-semibold text-blue-700">
            AM
          </span>
        </div>
      )}
      <div
        className="grid flex-1"
        data-preview-screen=""
        tabIndex={-1}
        role="group"
        aria-label={section ?? 'Sign-in preview'}
      >
        {children.map((child, i) => (
          <div
            key={i}
            inert={step !== i}
            aria-hidden={step !== i}
            data-open={step === i}
            className={clsx(
              'group/screen col-start-1 row-start-1 grid min-w-0 content-center gap-2 p-3 transition-opacity duration-150 motion-safe:transition-[opacity,translate,scale] sm:p-4',
              i === step
                ? 'opacity-100 motion-safe:duration-300 motion-safe:ease-modal-enter'
                : 'pointer-events-none opacity-0 motion-safe:scale-[0.97] motion-safe:duration-200 motion-safe:ease-out',
              i < step && 'motion-safe:-translate-x-3.5',
              i > step && 'motion-safe:translate-x-3.5'
            )}
          >
            {child}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Item({
  icon,
  title,
  detail,
  children
}: {
  icon: IconName;
  title: string;
  detail?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-2 shadow-2xs motion-safe:translate-y-1.5 motion-safe:opacity-0 motion-safe:transition-[opacity,translate] motion-safe:duration-250 motion-safe:ease-out motion-safe:group-data-[open=true]/screen:translate-y-0 motion-safe:group-data-[open=true]/screen:opacity-100 motion-safe:group-data-[open=true]/screen:nth-2:delay-65 motion-safe:group-data-[open=true]/screen:nth-3:delay-130 motion-safe:group-data-[open=true]/screen:nth-4:delay-195">
      <span
        className={clsx(
          'grid size-7 shrink-0 place-items-center rounded-md border',
          icon === 'alert'
            ? 'border-amber-200 bg-amber-50 text-amber-600'
            : icon === 'check'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-600'
              : 'border-zinc-200/80 bg-zinc-50 text-zinc-600'
        )}
      >
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1 wrap-anywhere">
        <div className="font-medium text-zinc-900">{title}</div>
        {detail && <div className="mt-0.5 text-xs leading-4 text-zinc-600">{detail}</div>}
      </div>
      {children}
    </div>
  );
}

export function Action({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(event) => {
        if (event.detail === 0)
          event.currentTarget
            .closest<HTMLElement>('[data-preview-screen]')
            ?.focus({ preventScroll: true });
        onClick();
      }}
      className="group/action flex min-h-10.5 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/90 px-3 text-xs font-medium text-blue-700 transition-[background-color,border-color,scale] duration-150 ease-out hover:border-blue-300 hover:bg-blue-100/80 focus-visible:outline-blue-600 motion-safe:active:scale-[0.98]"
    >
      {children}
      <span
        aria-hidden="true"
        className="motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out motion-safe:group-hover/action:translate-x-0.5"
      >
        →
      </span>
    </button>
  );
}

export function CodeEntry() {
  return (
    <div
      className="mx-auto grid w-full max-w-64 grid-cols-6 gap-1.5 py-1"
      aria-label="Example authenticator code"
    >
      {Array.from('482916', (digit, i) => (
        <div
          key={i}
          className="grid h-10 place-items-center rounded-lg border border-zinc-200 bg-white font-mono text-base font-medium text-zinc-900 shadow-2xs transition-colors duration-200 group-data-[open=true]/screen:border-blue-200/90"
        >
          <span
            className={clsx(
              'tabular-nums motion-safe:translate-y-1 motion-safe:scale-90 motion-safe:opacity-0 motion-safe:transition-[opacity,translate,scale] motion-safe:duration-200 motion-safe:ease-modal-enter motion-safe:group-data-[open=true]/screen:translate-y-0 motion-safe:group-data-[open=true]/screen:scale-100 motion-safe:group-data-[open=true]/screen:opacity-100',
              ['delay-75', 'delay-150', 'delay-200', 'delay-300', 'delay-375', 'delay-450'][i]
            )}
          >
            {digit}
          </span>
        </div>
      ))}
    </div>
  );
}

export function Transfer({
  from,
  to,
  left,
  right
}: {
  from: string;
  to: string;
  left: IconName;
  right: IconName;
}) {
  return (
    <div className="grid grid-cols-[1fr_1.3fr_1fr] items-center gap-1.5 py-2 text-center text-[11px] font-medium">
      <div>
        <span className="mx-auto mb-1.5 grid size-10 place-items-center rounded-xl border border-zinc-200 bg-white text-zinc-700 shadow-2xs">
          <Icon name={left} />
        </span>
        <span className="text-zinc-700">{from}</span>
      </div>
      <div
        aria-hidden="true"
        className="relative mb-5 h-0.5 overflow-hidden rounded-full bg-zinc-200"
      >
        <span className="absolute inset-0 origin-left scale-x-0 rounded-full bg-blue-600/85 group-data-[open=true]/screen:scale-x-100 motion-safe:transition-transform motion-safe:duration-600 motion-safe:ease-out">
          <span className="hidden h-full w-4 rounded-full bg-white/85 group-data-[open=true]/screen:block motion-safe:animate-[capability-pulse-travel_1.6s_ease-in-out_infinite] motion-reduce:hidden" />
        </span>
      </div>
      <div>
        <span className="mx-auto mb-1.5 grid size-10 place-items-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 shadow-2xs transition-shadow duration-500 group-data-[open=true]/screen:ring-4 group-data-[open=true]/screen:ring-blue-100/80">
          <Icon name={right} />
        </span>
        <span className="text-zinc-900">{to}</span>
      </div>
    </div>
  );
}

export function Workspace({ name = 'Studio', role = 'Member' }: { name?: string; role?: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-2xs motion-safe:translate-y-1.5 motion-safe:opacity-0 motion-safe:transition-[opacity,translate] motion-safe:duration-250 motion-safe:ease-out motion-safe:group-data-[open=true]/screen:translate-y-0 motion-safe:group-data-[open=true]/screen:opacity-100">
      <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2 font-semibold">
        <span>{name}</span>
        <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
          <Icon name="check" /> Connected
        </span>
      </div>
      <div className="flex items-center gap-3 p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full border border-blue-200/70 bg-blue-50 font-medium text-blue-700">
          AM
        </span>
        <div className="min-w-0">
          <p className="text-[13px] leading-5 font-semibold text-zinc-950">Alex Morgan</p>
          <p className="truncate text-xs leading-4 text-zinc-600">alex@example.com</p>
        </div>
      </div>
      <div className="flex justify-between border-t border-zinc-100 bg-zinc-50/70 px-3 py-2 text-[11px]">
        <span className="text-zinc-600">Workspace role</span>
        <span className="font-medium text-zinc-900">{role}</span>
      </div>
    </div>
  );
}
