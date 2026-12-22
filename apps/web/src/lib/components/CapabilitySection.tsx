'use client';

import { placement, useCapabilityCanvas, verticalNeighbor } from './useCapabilityCanvas';
import { clsx } from 'clsx';
import { CapabilityPattern } from './CapabilityPattern';
import { PreviewFlows, examples } from './PreviewFlows';
import { SignInPreview } from './SignInPreview';
import { SignetMark } from './SignetMark';

const groups = ['Authentication', 'Identity core', 'Infrastructure'];
const scenes = [
  {
    name: 'Sign-in',
    example: null,
    title: 'OIDC & Social SSO',
    description:
      'Offer hosted sign-in with PKCE S256, Google, or GitHub. Request only the access your app needs.'
  },
  {
    name: 'Sessions & MFA',
    title: 'Sessions & MFA',
    description:
      'Verify sign-ins with a second factor and revoke sessions when a refresh token is reused.',
    example: 'sessions'
  },
  {
    name: 'Verification',
    title: 'Rust Identity Core',
    description:
      'Verify passwords with bounded Argon2id hashing in Axum. Keep user data separate with PostgreSQL row-level security.',
    example: 'verification'
  },
  {
    name: 'Signing keys',
    title: 'ES256 Signing & JWKS',
    description:
      'Rotate encrypted keys without downtime and publish public keys through ETag-cached JWKS.',
    example: 'keys'
  },
  {
    name: 'Environments',
    title: 'Environment Isolation',
    description:
      'Keep development and production keys, users, roles, and organizations separate for every app.',
    example: 'environment'
  },
  {
    name: 'Webhooks',
    title: 'Webhooks',
    description:
      'Send signed events from a transactional outbox and replay failed deliveries from the dead-letter queue.',
    example: 'events'
  }
] as const;

function Neighbor({ slot, above }: { slot: number; above: boolean }) {
  const scene = scenes.slice(1)[(slot + (above ? 1 : 3)) % 5];
  if (!scene.example) return null;
  const example = examples[scene.example];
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
      {example.labels.map((key, n) => (
        <div key={key} className="flex justify-between border-t border-zinc-200 py-3 text-xs">
          <span>{key}</span>
          <span className="font-mono">{example.stages[0][n + 2]}</span>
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
              className="relative isolate grid cursor-grab touch-pan-y touch-pinch-zoom items-center justify-items-center overflow-clip px-3 py-9 select-none active:cursor-grabbing sm:mask-y-from-[calc(100%-40px)] sm:mask-y-to-100% sm:mask-x-from-[calc(100%-14px)] sm:mask-x-to-100% sm:py-16"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-14 w-[85%] max-w-125 opacity-40"
              >
                <CapabilityPattern />
              </div>
              {scenes.map(({ title, description, example }, i) => (
                <div
                  key={title}
                  data-column={i}
                  style={placement(i)}
                  className="relative col-start-1 row-start-1 grid w-full max-w-132 items-center self-stretch"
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
                      'group relative grid self-stretch overflow-hidden rounded-xl border border-zinc-200 bg-white pb-16 shadow-sm transition-shadow duration-200 data-[active=true]:shadow-xl data-[active=true]:shadow-blue-950/10',
                      i === 0 || i === 4 ? 'sm:grid sm:grid-cols-[7.5rem_1fr]' : ''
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
                        {['Preview', i === 0 ? 'Sign-in' : 'Environments'].map((label, n) => (
                          <div
                            key={label}
                            className={clsx(
                              'mb-1 rounded-md px-1.5 py-2 text-xs',
                              n === 1 ? 'bg-zinc-200/70 font-medium text-zinc-900' : 'text-zinc-600'
                            )}
                          >
                            {label}
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex min-w-0 flex-col px-4 pt-4 pb-3 sm:px-6 sm:pt-6">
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
                      <p className="mt-2 mb-4 text-xs leading-5 text-pretty text-zinc-600 sm:text-[13px]">
                        {description}
                      </p>
                      {example ? (
                        <PreviewFlows name={example} active={index === i} />
                      ) : (
                        <SignInPreview active={index === i} />
                      )}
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
                    'grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-blue-600 sm:absolute',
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
