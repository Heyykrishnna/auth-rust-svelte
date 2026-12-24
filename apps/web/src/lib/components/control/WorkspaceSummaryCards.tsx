import type { ReactNode } from 'react';
import type { ApplicationWithEnvironmentsDto } from '$lib/api/types';

export function Highlight({ children }: { children: ReactNode }) {
  return (
    <article className="relative isolate flex min-w-0 flex-col justify-between gap-5 overflow-hidden rounded-xl border border-action-hover/25 bg-action p-4 text-action-ink shadow-xs sm:p-5">
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-full"
        viewBox="0 0 400 200"
        preserveAspectRatio="xMaxYMid slice"
        fill="none"
        stroke="currentColor"
        strokeWidth=".8"
      >
        <circle cx="349" cy="-18" r="125" opacity=".4" />
        <circle cx="349" cy="-18" r="85" opacity=".24" />
        <circle cx="285" cy="247" r="158" opacity=".48" />
        <circle cx="285" cy="247" r="124" opacity=".18" />
        <g fill="currentColor" stroke="none">
          <circle cx="249" cy="57" r="3" />
          <circle cx="285" cy="89" r="3" />
          <circle cx="373" cy="175" r="2.5" />
        </g>
      </svg>
      {children}
    </article>
  );
}

export function WorkspaceSummaryCards({ apps }: { apps: ApplicationWithEnvironmentsDto[] }) {
  const environments = apps.flatMap((app) => app.environments);
  const production = environments.filter((env) => env.kind === 'production').length;
  const development = environments.length - production;
  const active = apps.filter((app) => app.application.status === 'active').length;
  return (
    <section
      aria-label="Workspace overview"
      className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]"
    >
      <Highlight>
        <h2 className="text-sm font-medium text-action-ink/85">Total applications</h2>
        <div>
          <p className="font-heading text-4xl leading-none font-semibold tracking-tight text-action-ink tabular-nums sm:text-[2.625rem]">
            {apps.length.toLocaleString()}
          </p>
          <p className="mt-2 text-xs font-medium text-action-ink/80">
            {active.toLocaleString()} active · {(apps.length - active).toLocaleString()} inactive
          </p>
        </div>
      </Highlight>
      <article className="flex min-w-0 flex-col justify-between gap-5 rounded-xl border border-brand-border bg-brand-surface-card p-4 shadow-2xs sm:p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-medium text-brand-text-secondary">Environments</h2>
          <p className="font-heading text-3xl leading-none font-semibold tracking-tight text-brand-text-primary tabular-nums sm:text-4xl">
            {environments.length.toLocaleString()}
          </p>
        </div>
        <div className="grid gap-3">
          <div aria-hidden="true" className="flex h-2 gap-1 overflow-hidden rounded-full">
            {development > 0 && (
              <div className="rounded-full bg-action" style={{ flex: development }} />
            )}
            {production > 0 && (
              <div className="rounded-full bg-orange-400" style={{ flex: production }} />
            )}
            {!environments.length && <div className="w-full bg-brand-surface-alt" />}
          </div>
          <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-brand-text-secondary sm:text-sm">
            {(
              [
                ['Development', development, 'bg-action'],
                ['Production', production, 'bg-orange-400']
              ] as const
            ).map(([label, value, color]) => (
              <div key={label} className="flex items-center gap-2">
                <dt className="flex items-center gap-2">
                  <span className={`size-2 rounded-full ${color}`} />
                  {label}
                </dt>
                <dd className="font-semibold text-brand-text-primary tabular-nums">
                  {value.toLocaleString()}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </article>
    </section>
  );
}
