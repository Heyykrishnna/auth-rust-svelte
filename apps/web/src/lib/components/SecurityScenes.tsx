import { clsx } from 'clsx';
import { SignetMark } from './SignetMark';

const reveal =
  'opacity-0 transition-[opacity,translate] duration-[280ms] ease-out group-data-[active=true]:opacity-100 motion-safe:translate-y-1.5 motion-safe:group-data-[active=true]:translate-y-0';
const hide = 'transition-opacity duration-200 group-data-[active=true]:opacity-0';
const panel = 'rounded-xl border border-zinc-200 bg-white shadow-sm';
const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round'
} as const;

function Status({ before, after }: { before: string; after: string }) {
  return (
    <span className="grid text-center text-xs font-medium text-zinc-600">
      <span className={clsx('col-start-1 row-start-1', hide)}>{before}</span>
      <span
        className={clsx(
          'col-start-1 row-start-1 text-blue-600 motion-safe:group-data-[active=true]:delay-100',
          reveal
        )}
      >
        {after}
      </span>
    </span>
  );
}

export function Authenticator() {
  return (
    <div className="flex w-full max-w-64 gap-1.5">
      {['delay-0', 'delay-75', 'delay-150', 'delay-[225ms]', 'delay-300', 'delay-[375ms]'].map(
        (delay, i) => (
          <div
            key={delay}
            className="relative flex h-12 flex-1 items-center justify-center rounded-lg border border-zinc-200 bg-white font-mono text-xl shadow-xs"
          >
            <span className={clsx('h-px w-2 bg-zinc-300', hide)} />
            <span
              className={clsx(
                'absolute inset-0 grid place-items-center rounded-lg bg-blue-400/10 text-blue-600 ring-1 ring-blue-400/50',
                'group-data-[active=false]:delay-0! motion-reduce:delay-0!',
                reveal,
                delay
              )}
            >
              {'729416'[i]}
            </span>
          </div>
        )
      )}
    </div>
  );
}

export function Sessions() {
  return (
    <div className={clsx(panel, 'relative mt-6 w-full max-w-60 px-4 pt-12 pb-4')}>
      <svg
        viewBox="0 0 112 72"
        className="absolute -top-9 left-1/2 w-28 -translate-x-1/2 text-slate-400"
        {...stroke}
      >
        <rect x="7" y="3" width="98" height="61" rx="5" className="fill-blue-50" />
        <path d="M1 64h110l-5 5H6Z" className="fill-slate-200" />
        <g transform="translate(45 22)" className={clsx('text-blue-600', hide)}>
          <SignetMark size={23} />
        </g>
        <path
          d="M49 31v-4a7 7 0 0 1 14 0v4m-17 0h20v15H46zM56 37v3"
          className={clsx('text-blue-600 motion-safe:group-data-[active=true]:delay-150', reveal)}
        />
      </svg>
      {['Device', 'Browser', 'Session'].map((label, index) => (
        <div
          key={label}
          className="flex items-center justify-between border-b border-zinc-100 py-2.5 text-xs text-zinc-500"
        >
          {label}
          {index === 2 ? (
            <Status before="Active" after="Ended" />
          ) : (
            <span className="text-zinc-900">{index === 0 ? 'MacBook Pro' : 'Chrome'}</span>
          )}
        </div>
      ))}
      <div className="mt-4 rounded-md border border-zinc-200 py-2 transition-colors duration-[280ms] group-data-[active=true]:border-blue-400/30 group-data-[active=true]:bg-blue-400/10">
        <Status before="Sign out device" after="Device signed out" />
      </div>
    </div>
  );
}

export function Recovery() {
  return (
    <svg viewBox="0 0 230 116" className="w-full max-w-56 text-slate-400" {...stroke}>
      <path d="M70 51l45-31 45 31v53H70Z" className="fill-blue-50" />
      <g className="text-blue-600 motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out motion-safe:group-data-[active=true]:-translate-y-6">
        <rect x="79" y="40" width="72" height="54" rx="5" className="fill-white stroke-slate-300" />
        <circle cx="106" cy="59" r="6" />
        <path d="M112 59h17m-4 0v5m-5-5v3" />
        <path d="M95 73h40" className="stroke-slate-300" />
      </g>
      <path d="M70 51l45 28 45-28v51q0 4-4 4H74q-4 0-4-4Z" className="fill-white" />
      <path d="M71 104l35-30m53 30-35-30" />
      <path
        d="M51 35h-9m17-12-7-7m127 19h9m-17-12 7-7"
        className={clsx('text-blue-600 motion-safe:group-data-[active=true]:delay-150', reveal)}
      />
    </svg>
  );
}

export function Protection() {
  const steps = ['Failed sign-in', 'Repeated attempts', 'Rate limit applied', 'Flagged for review'];
  return (
    <div className="relative w-full max-w-64 space-y-3 text-zinc-700">
      <div className="absolute inset-y-5 left-5 border-l border-dashed border-zinc-300" />
      {steps.map((step, i) => (
        <div
          key={step}
          className={clsx(
            'relative flex h-11 items-center gap-3 rounded-lg border border-zinc-200 bg-white pl-4 font-mono text-xs transition-[translate,opacity,color] duration-[280ms] ease-out group-data-[active=true]:opacity-100 motion-safe:group-data-[active=true]:translate-y-0',
            [
              'text-zinc-600',
              'opacity-85 motion-safe:-translate-y-1 motion-safe:group-data-[active=true]:delay-75',
              'opacity-70 motion-safe:-translate-y-2 motion-safe:group-data-[active=true]:delay-150',
              'opacity-55 group-data-[active=true]:text-amber-800 motion-safe:-translate-y-3 motion-safe:group-data-[active=true]:delay-[225ms]'
            ][i]
          )}
        >
          <span
            className={clsx(
              'size-2 rounded-full bg-zinc-300 transition-colors [transition-delay:inherit] duration-[280ms]',
              i === 3
                ? 'group-data-[active=true]:bg-amber-500'
                : 'group-data-[active=true]:bg-blue-500'
            )}
          />
          {step}
        </div>
      ))}
    </div>
  );
}

export function Passkey() {
  return (
    <div className="flex flex-col items-center gap-4">
      <svg
        viewBox="0 0 180 180"
        className="w-44 max-w-full overflow-visible text-slate-300"
        {...stroke}
      >
        {[66, 76, 86].map((radius, i) => (
          <circle
            key={radius}
            cx="90"
            cy="90"
            r={radius}
            className={clsx(
              'origin-center transition-[scale,stroke] duration-500 ease-out group-data-[active=true]:stroke-blue-400 motion-safe:group-data-[active=true]:scale-105',
              [
                'opacity-75',
                'opacity-45 motion-safe:group-data-[active=true]:delay-75',
                'opacity-20 motion-safe:group-data-[active=true]:delay-150'
              ][i]
            )}
          />
        ))}
        <circle cx="90" cy="90" r="54" className="fill-white" />
        <g strokeWidth="2.5" className={clsx('text-zinc-600', hide)}>
          <path d="M70 65q20-16 40 0M60 84c6-35 62-30 60 4M60 96l-1 9M66 112q3-8 3-23a21 21 0 1 1 42 0q0 18-4 27M76 117q3-13 3-28a11 11 0 0 1 22 0q0 17-4 32M90 88q0 20-4 33M120 98l-2 8" />
        </g>
        <path
          d="M70 90l14 14 27-29"
          strokeWidth="4"
          className={clsx('text-blue-600 motion-safe:group-data-[active=true]:delay-150', reveal)}
        />
      </svg>
      <Status before="Verify with passkey" after="Identity verified" />
    </div>
  );
}

export function TrustedBrowser() {
  return (
    <div className={clsx(panel, 'w-full max-w-48 overflow-hidden')}>
      <div className="flex gap-1.5 border-b border-zinc-200 p-3">
        {[1, 2, 3].map((i) => (
          <span key={i} className="size-1.5 rounded-full bg-zinc-300" />
        ))}
      </div>
      <div className="flex items-center justify-center gap-2 py-5">
        <svg
          viewBox="0 0 24 24"
          className="size-6 text-zinc-600 transition-colors duration-[280ms] group-data-[active=true]:text-blue-600 motion-safe:transition-[color,scale] motion-safe:duration-500 motion-safe:ease-out motion-safe:group-data-[active=true]:scale-110"
          {...stroke}
        >
          <path d="M12 2l9 4v5q0 7-9 11-9-4-9-11V6Z" />
          <path d="M8 12l3 3 5-6" className={reveal} />
        </svg>
        <Status before="New browser" after="Trusted for 30 days" />
      </div>
    </div>
  );
}
