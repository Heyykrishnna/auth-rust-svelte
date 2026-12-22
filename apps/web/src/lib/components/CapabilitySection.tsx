'use client';

import { placement, useCapabilityCanvas, verticalNeighbor } from './useCapabilityCanvas';
import { clsx } from 'clsx';
import { CapabilityPattern } from './CapabilityPattern';
import { SignInPreview } from './SignInPreview';
import { SignetMark } from './SignetMark';

const groups = ['Authentication', 'Identity core', 'Infrastructure'];
const scenes = [
  {
    name: 'Sign-in',
    title: 'OIDC & Social SSO',
    description:
      'Offer hosted sign-in with PKCE S256, Google, or GitHub. Request only the access your app needs.'
  },
  {
    name: 'Sessions & MFA',
    title: 'Sessions & MFA',
    description:
      'Verify sign-ins with a second factor and revoke sessions when a refresh token is reused.',
    rows: [
      ['Authenticator code', 'Verified'],
      ['Current device', 'Active'],
      ['Reused token', 'Revoked']
    ]
  },
  {
    name: 'Verification',
    title: 'Rust Identity Core',
    description:
      'Verify passwords with bounded Argon2id hashing in Axum. Keep user data separate with PostgreSQL row-level security.',
    rows: [
      ['Password', '••••••••••'],
      ['Argon2id', 'Verified'],
      ['Row-level security', 'Enforced']
    ]
  },
  {
    name: 'Signing keys',
    title: 'ES256 Signing & JWKS',
    description:
      'Rotate encrypted keys without downtime and publish public keys through ETag-cached JWKS.',
    rows: [
      ['key_01', 'Revoked'],
      ['key_02', 'Retiring'],
      ['key_03', 'Active']
    ]
  },
  {
    name: 'Environments',
    title: 'Environment Isolation',
    description:
      'Keep development and production keys, users, roles, and organizations separate for every app.',
    rows: [
      ['/v1/client', 'Client'],
      ['/v1/backend', 'Backend'],
      ['/v1/control', 'Admin']
    ]
  },
  {
    name: 'Webhooks',
    title: 'Webhooks',
    description:
      'Send signed events from a transactional outbox and replay failed deliveries from the dead-letter queue.',
    rows: [
      ['user.created', '200 OK'],
      ['session.revoked', '200 OK'],
      ['org.role_updated', '200 OK']
    ]
  }
];

const previous: Record<string, string> = {
  'Authenticator code': 'Checking',
  'Reused token': 'Detected',
  Argon2id: 'Hashing',
  key_02: 'Active',
  key_03: 'Pending',
  'user.created': 'Sending',
  'session.revoked': 'Sending',
  'org.role_updated': 'Sending'
};

function Status({ label, value }: { label: string; value: string }) {
  const initial = previous[label];
  if (!initial) return <span>{value}</span>;
  return (
    <span className="grid justify-items-end">
      <span
        aria-hidden="true"
        className="col-start-1 row-start-1 opacity-100 transition-opacity duration-200 group-data-[active=true]:opacity-0 motion-safe:group-data-[active=true]:delay-700"
      >
        {initial}
      </span>
      <span className="col-start-1 row-start-1 opacity-0 transition-opacity duration-200 group-data-[active=true]:opacity-100 motion-safe:group-data-[active=true]:delay-[850ms]">
        {value}
      </span>
    </span>
  );
}

function Records({ rows }: { rows: string[][] }) {
  return (
    <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 px-3 sm:px-4">
      {rows.map(([key, value], i) => (
        <div
          key={key}
          className={clsx(
            'flex min-h-13 items-center justify-between gap-1 text-[11px] text-zinc-700 motion-safe:translate-y-1 motion-safe:transition-[opacity,translate] motion-safe:duration-[400ms] motion-safe:ease-out motion-safe:group-data-[active=true]:translate-y-0 motion-safe:group-data-[active=true]:opacity-100 sm:text-sm',
            [
              'group-data-[active=true]:delay-100',
              'group-data-[active=true]:delay-200',
              'group-data-[active=true]:delay-300'
            ][i]
          )}
        >
          <span className="min-w-0 wrap-anywhere">{key}</span>
          <span
            className={clsx(
              'flex shrink-0 items-center gap-1.5 font-mono text-[10px] sm:text-xs',
              value === 'Revoked' || value === 'Retiring' ? 'text-zinc-500' : 'text-blue-600'
            )}
          >
            <Status label={key} value={value} />
            <span className="size-1.5 rounded-full bg-current" />
          </span>
        </div>
      ))}
    </div>
  );
}

function Neighbor({ slot, above }: { slot: number; above: boolean }) {
  const scene = scenes[1 + ((slot + (above ? 1 : 3)) % 5)];
  return (
    <div
      aria-hidden="true"
      className={clsx(
        'pointer-events-none absolute inset-x-0 hidden rounded-xl border border-zinc-200 bg-white p-5 text-zinc-800 opacity-20 shadow-sm sm:block',
        above ? 'bottom-full mb-4' : 'top-full mt-4'
      )}
    >
      <div className="mb-4 flex items-center gap-2 font-heading font-semibold">
        <SignetMark size={16} />
        {scene.title}
      </div>
      {scene.rows?.map(([key, value]) => (
        <div key={key} className="flex justify-between border-t border-zinc-200 py-3 text-xs">
          <span>{key}</span>
          <span className="font-mono">{value}</span>
        </div>
      ))}
    </div>
  );
}

const option =
  'flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-1 text-[10px] font-medium text-zinc-600 transition-colors min-[360px]:text-xs duration-200 hover:text-zinc-950 focus-visible:outline-blue-600 aria-pressed:text-zinc-950 sm:gap-2 sm:px-4 sm:text-sm';
const dot =
  'hidden size-2 rounded-full border border-zinc-300 transition-colors duration-200 in-aria-pressed:border-blue-600 in-aria-pressed:bg-blue-600 sm:block';
const positions = ['translate-x-0', 'translate-x-full', 'translate-x-[200%]'];

export function CapabilitySection() {
  const { index, select, bindings } = useCapabilityCanvas();
  const group = Math.floor(index / 2);
  return (
    <section
      id="capabilities"
      aria-label="Core Capabilities"
      className="scroll-mt-16 overflow-clip py-10 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <h2 className="mx-auto max-w-xl text-center font-heading text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.03em] text-balance text-zinc-900">
          Everything you need for application auth.
        </h2>
        <div
          className="relative isolate mt-8 rounded-3xl border border-zinc-200 bg-zinc-100 p-1 sm:mt-10 sm:p-1.5"
          onKeyDown={(e) => {
            const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
            if (vertical || e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault();
              if (e.target instanceof Element && e.target.closest('article'))
                e.currentTarget
                  .querySelector<HTMLButtonElement>('button[aria-pressed=true]')
                  ?.focus();
              select(
                vertical ? verticalNeighbor(index) : index + (e.key === 'ArrowRight' ? 1 : -1),
                true
              );
            }
          }}
        >
          <div
            role="group"
            aria-label="Capability categories"
            className="relative isolate mb-1 grid grid-cols-3 sm:mb-1.5"
          >
            <div
              aria-hidden="true"
              className={clsx(
                'absolute inset-y-0 -z-10 w-1/3 rounded-[18px] bg-white shadow-sm ring-1 ring-black/5 motion-safe:transition-transform motion-safe:duration-[420ms] motion-safe:ease-out',
                positions[group]
              )}
            />
            {groups.map((name, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={group === i}
                className={option}
                onClick={(e) => {
                  if (group !== i) select(i * 2, e.detail === 0);
                }}
              >
                <span className={dot} />
                {name}
              </button>
            ))}
          </div>
          <div className="relative isolate overflow-hidden rounded-[20px] bg-zinc-50">
            <div
              {...bindings}
              className="relative isolate grid cursor-grab touch-pan-y touch-pinch-zoom items-center justify-items-center overflow-clip px-3 py-9 select-none active:cursor-grabbing sm:mask-y-from-80% sm:mask-y-to-100% sm:mask-x-from-80% sm:mask-x-to-100% sm:py-16"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-14 w-[85%] max-w-125 opacity-40"
              >
                <CapabilityPattern />
              </div>
              {scenes.map(({ title, description, rows }, i) => (
                <div
                  key={title}
                  data-column={i}
                  style={placement(i)}
                  className="relative col-start-1 row-start-1 grid w-full max-w-115 items-center self-stretch"
                >
                  {[1, 3, 4].includes(i) && <Neighbor slot={i} above />}
                  {i >= 2 && (
                    <div
                      aria-hidden="true"
                      className={clsx(
                        'pointer-events-none absolute inset-y-0 hidden w-full sm:block',
                        i < 4 ? 'left-full ml-4' : 'right-full mr-4'
                      )}
                    >
                      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2">
                        <Neighbor slot={i} above />
                        <Neighbor slot={i + 1} above={false} />
                      </div>
                    </div>
                  )}
                  <article
                    inert={index !== i}
                    data-active={index === i}
                    className={clsx(
                      'group relative overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm transition-shadow duration-200 data-[active=true]:shadow-xl data-[active=true]:shadow-blue-950/10',
                      i === 0 || i === 4 ? 'sm:grid sm:grid-cols-[8rem_1fr]' : ''
                    )}
                  >
                    {(i === 0 || i === 4) && (
                      <div
                        aria-hidden="true"
                        className="hidden border-r border-zinc-200 bg-zinc-50 px-3 py-6 sm:block"
                      >
                        <div className="mb-7 flex items-center gap-2 px-1 font-heading font-semibold">
                          <SignetMark size={18} />
                          Signet
                        </div>
                        {['Overview', i === 0 ? 'Sign-in' : 'Environments', 'Security'].map(
                          (label, n) => (
                            <div
                              key={label}
                              className={clsx(
                                'mb-1 rounded-md px-1.5 py-2 text-xs',
                                n === 1
                                  ? 'bg-zinc-200/70 font-medium text-zinc-900'
                                  : 'text-zinc-500'
                              )}
                            >
                              {label}
                            </div>
                          )
                        )}
                      </div>
                    )}
                    <div className="min-w-0 p-4 sm:p-6">
                      <h3 className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight text-zinc-950 sm:text-xl">
                        <SignetMark
                          size={20}
                          className={clsx(
                            'shrink-0 text-blue-600',
                            (i === 0 || i === 4) && 'sm:hidden'
                          )}
                        />
                        {title}
                      </h3>
                      <p className="mt-2 mb-5 text-xs leading-5 text-pretty text-zinc-600 sm:text-[13px]">
                        {description}
                      </p>
                      {i === 4 && (
                        <div className="relative isolate mb-3 grid grid-cols-2 rounded-xl bg-zinc-100 p-1 text-center text-xs font-medium text-zinc-700">
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-1 left-1 -z-10 w-[calc(50%-4px)] rounded-lg bg-white shadow-sm group-data-[active=true]:translate-x-full motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out motion-safe:group-data-[active=true]:delay-500"
                          />
                          <span className="py-2">Development</span>
                          <span className="py-2">Production</span>
                        </div>
                      )}
                      {i === 2 && (
                        <div
                          aria-hidden="true"
                          className="mb-4 h-1 overflow-hidden rounded bg-zinc-100"
                        >
                          <div className="h-full origin-left scale-x-0 bg-blue-600 group-data-[active=true]:scale-x-100 motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-out motion-safe:group-data-[active=true]:delay-200" />
                        </div>
                      )}
                      {rows ? <Records rows={rows} /> : <SignInPreview />}
                    </div>
                  </article>
                  {index !== i && (
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={'Show ' + title}
                      onClick={() => select(i)}
                      className="absolute inset-0 cursor-pointer"
                    />
                  )}
                  {[0, 2, 5].includes(i) && <Neighbor slot={i} above={false} />}
                </div>
              ))}
            </div>
            <div className="relative flex items-center justify-center gap-1 px-2 pb-3 sm:pb-5">
              <div
                role="group"
                aria-label="Capability previews"
                className="relative isolate grid w-full max-w-84 min-w-0 grid-cols-2 rounded-2xl border border-zinc-200 bg-zinc-100 p-1"
              >
                <div
                  aria-hidden="true"
                  className={clsx(
                    'absolute inset-y-1 left-1 -z-10 w-[calc(50%-4px)] rounded-xl bg-white shadow-sm ring-1 ring-black/5 motion-safe:transition-transform motion-safe:duration-[380ms] motion-safe:ease-out',
                    positions[index % 2]
                  )}
                />
                {scenes.slice(group * 2, group * 2 + 2).map(({ name }, i) => (
                  <button
                    key={i}
                    type="button"
                    className={clsx(option, 'relative sm:pl-6')}
                    aria-pressed={index % 2 === i}
                    onClick={(e) => select(group * 2 + i, e.detail === 0)}
                  >
                    <span className={clsx(dot, 'absolute left-4')} />
                    {name}
                  </button>
                ))}
              </div>
              {[-1, 1].map((step) => (
                <button
                  key={step}
                  type="button"
                  aria-label={step === 1 ? 'Next capability' : 'Previous capability'}
                  onClick={(e) => select(index + step, e.detail === 0)}
                  className={clsx(
                    'grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-blue-600 sm:absolute',
                    step === 1 ? 'sm:right-4' : 'order-first sm:left-4'
                  )}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-5"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={step === 1 ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6'} />
                  </svg>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
