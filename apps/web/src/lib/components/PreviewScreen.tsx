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
    <div className="flex min-h-56 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 text-xs text-zinc-900">
      {section && (
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-zinc-200 bg-white px-3 text-[11px] font-medium">
          <Icon name="team" />
          <span>Studio</span>
          <span className="text-zinc-600">/</span>
          <span className="truncate text-zinc-600">{section}</span>
          <span className="ml-auto grid size-6 shrink-0 place-items-center rounded-full bg-blue-50 text-[10px] text-blue-700">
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
              'group/screen col-start-1 row-start-1 grid min-w-0 content-center gap-2 p-3 transition-opacity duration-150 motion-safe:transition-[opacity,translate,scale] motion-safe:ease-out sm:p-4',
              i === step
                ? 'opacity-100 motion-safe:duration-[260ms]'
                : 'pointer-events-none opacity-0 motion-safe:scale-[0.98]',
              i < step && 'motion-safe:-translate-x-3',
              i > step && 'motion-safe:translate-x-3'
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
    <div className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 shadow-xs motion-safe:translate-y-1 motion-safe:transition-transform motion-safe:duration-[250ms] motion-safe:ease-out motion-safe:group-data-[open=true]/screen:translate-y-0 motion-safe:group-data-[open=true]/screen:nth-2:delay-75 motion-safe:group-data-[open=true]/screen:nth-3:delay-150">
      <span
        className={clsx(
          'shrink-0',
          icon === 'alert'
            ? 'text-amber-600'
            : icon === 'check'
              ? 'text-emerald-600'
              : 'text-zinc-600'
        )}
      >
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1 wrap-anywhere">
        <div className="font-medium">{title}</div>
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
      className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2 text-xs font-medium text-blue-700 transition-colors duration-150 hover:bg-blue-100 focus-visible:outline-blue-600 motion-safe:active:scale-[0.98]"
    >
      {children}
      <span aria-hidden="true">→</span>
    </button>
  );
}

export function CodeEntry() {
  return (
    <div
      className="mx-auto grid w-full max-w-64 grid-cols-6 gap-1 py-1"
      aria-label="Example authenticator code"
    >
      {Array.from('482916', (digit, i) => (
        <div
          key={i}
          className="grid h-10 place-items-center rounded-md border border-zinc-200 bg-white font-mono text-base shadow-xs"
        >
          <span
            className={clsx(
              'motion-safe:translate-y-1 motion-safe:opacity-0 motion-safe:transition-[opacity,translate] motion-safe:duration-150 motion-safe:ease-out motion-safe:group-data-[open=true]/screen:translate-y-0 motion-safe:group-data-[open=true]/screen:opacity-100',
              ['delay-75', 'delay-150', 'delay-200', 'delay-300', 'delay-[375ms]', 'delay-[450ms]'][
                i
              ]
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
    <div className="grid grid-cols-[1fr_1.2fr_1fr] items-center gap-1 py-2 text-center text-[11px] font-medium">
      <div>
        <span className="mx-auto mb-1 grid size-10 place-items-center rounded-xl border border-zinc-200 bg-white shadow-xs">
          <Icon name={left} />
        </span>
        {from}
      </div>
      <div aria-hidden="true" className="relative mb-5 h-px bg-zinc-300">
        <span className="absolute inset-0 origin-left scale-x-0 bg-blue-600 group-data-[open=true]/screen:scale-x-100 motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-out">
          <span className="absolute -top-1 right-0 size-2 rounded-full bg-blue-600 ring-4 ring-blue-100" />
        </span>
      </div>
      <div>
        <span className="mx-auto mb-1 grid size-10 place-items-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600">
          <Icon name={right} />
        </span>
        {to}
      </div>
    </div>
  );
}

export function Workspace({ name = 'Studio', role = 'Member' }: { name?: string; role?: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2 font-semibold">
        <span>{name}</span>
        <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
          <Icon name="check" /> Connected
        </span>
      </div>
      <div className="flex items-center gap-3 p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-50 font-medium text-blue-700">
          AM
        </span>
        <div className="min-w-0">
          <p className="text-[13px] leading-5 font-semibold text-zinc-950">Alex Morgan</p>
          <p className="truncate text-xs leading-4 text-zinc-600">alex@example.com</p>
        </div>
      </div>
      <div className="flex justify-between bg-zinc-50 px-3 py-2 text-[11px]">
        <span>Workspace role</span>
        <span className="font-medium">{role}</span>
      </div>
    </div>
  );
}
