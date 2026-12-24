'use client';

import {
  columnTopology,
  placement,
  useCapabilityCanvas,
  verticalNeighbor
} from './useCapabilityCanvas';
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

const partnerSlots = [1, 0, 3, 2, 5, 4] as const;
const leftFlankSlots = [5, 4, 0, 1, 3, 2] as const;
const rightFlankSlots = [2, 3, 5, 4, 1, 0] as const;

function GhostTile({
  slot,
  position
}: {
  slot: number;
  position: 'above' | 'below' | 'left' | 'right';
}) {
  const scene = scenes[slot];
  const example = scene.example ? examples[scene.example] : examples.sessions;
  return (
    <div
      aria-hidden="true"
      className={clsx(
        'pointer-events-none absolute hidden rounded-2xl border border-zinc-200/80 bg-white/80 p-5 text-zinc-700 opacity-30 shadow-xs',
        position === 'above' && 'inset-x-0 bottom-full mb-4 sm:group-data-[ghost=above]/col:block',
        position === 'below' && 'inset-x-0 top-full mt-4 sm:group-data-[ghost=below]/col:block',
        position === 'left' &&
          'inset-y-6 right-full mr-4 w-full sm:group-data-[flank=left]/col:block',
        position === 'right' &&
          'inset-y-6 left-full ml-4 w-full sm:group-data-[flank=right]/col:block'
      )}
    >
      <div className="mb-3.5 flex items-center gap-2 font-heading text-sm font-semibold text-zinc-900">
        <SignetMark size={16} className="shrink-0 text-blue-600" />
        {scene.title}
      </div>
      {example.labels.map((key, n) => (
        <div
          key={key}
          className="flex justify-between border-t border-zinc-200/70 py-2.5 text-xs text-zinc-600"
        >
          <span>{key}</span>
          <span className="font-mono text-zinc-500">{example.stages[0][n + 2]}</span>
        </div>
      ))}
    </div>
  );
}

const option =
  'flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-[11px] font-medium text-zinc-600 transition-colors duration-200 min-[360px]:text-xs hover:text-zinc-950 focus-visible:outline-blue-600 aria-pressed:text-zinc-950 sm:gap-2 sm:px-4 sm:text-sm';
const dot =
  'hidden size-1.5 shrink-0 rounded-full bg-zinc-300 transition-[background-color,transform] duration-200 in-aria-pressed:scale-125 in-aria-pressed:bg-blue-600 sm:inline-block';
const positions = ['translate-x-0', 'translate-x-full', 'translate-x-[200%]'];

export function CapabilitySection() {
  const { index, select, bindings } = useCapabilityCanvas();
  const group = Math.floor(index / 2);
  return (
    <section
      id="capabilities"
      aria-label="Core Capabilities"
      className="scroll-mt-16 overflow-clip py-12 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 font-mono text-[11px] font-medium tracking-wide text-zinc-600 uppercase">
            <span className="size-1.5 rounded-full bg-blue-600" aria-hidden="true" />
            Core Capabilities
          </p>
          <h2 className="mt-4 font-heading text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.03em] text-balance text-zinc-900">
            Everything you need for application auth.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-pretty text-zinc-600 sm:text-base">
            Interactive flows for hosted SSO, Rust password verification, JWKS key rotation, and
            outbox webhooks.
          </p>
        </div>
        <div
          className="relative isolate mt-8 rounded-[26px] border border-zinc-200/90 bg-zinc-100/90 p-1 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_22px_50px_-28px_rgba(15,23,42,0.16)] sm:mt-10 sm:p-1.5"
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
                'absolute inset-y-0 -z-10 w-1/3 rounded-[18px] bg-white shadow-xs ring-1 ring-black/6 motion-safe:transition-transform motion-safe:duration-420 motion-safe:ease-modal-enter',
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
                <span aria-hidden="true" className={dot} />
                <span
                  aria-hidden="true"
                  className="hidden font-mono text-[10px] text-zinc-400 tabular-nums lg:inline"
                >
                  0{i + 1}
                </span>
                <span>{name}</span>
              </button>
            ))}
          </div>
          <div className="relative isolate overflow-hidden rounded-[20px] border border-zinc-200/70 bg-zinc-50/90">
            <div
              {...bindings}
              className="relative isolate grid cursor-grab touch-pan-y touch-pinch-zoom items-center justify-items-center overflow-clip px-3 py-8 select-none active:cursor-grabbing sm:mask-y-from-[calc(100%-44px)] sm:mask-y-to-100% sm:mask-x-from-[calc(100%-18px)] sm:mask-x-to-100% sm:px-6 sm:py-14"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-10 w-[88%] max-w-140 opacity-50"
              >
                <CapabilityPattern />
              </div>
              {scenes.map(({ title, description, example }, i) => {
                const topology = columnTopology(i);
                return (
                  <div
                    key={title}
                    data-column={i}
                    data-ghost={topology.ghost}
                    data-flank={topology.flank}
                    style={placement(i)}
                    className="group/col relative col-start-1 row-start-1 grid w-full max-w-lg items-center self-stretch"
                  >
                    <GhostTile slot={partnerSlots[i]} position="above" />
                    <GhostTile slot={partnerSlots[i]} position="below" />
                    <GhostTile slot={leftFlankSlots[i]} position="left" />
                    <GhostTile slot={rightFlankSlots[i]} position="right" />
                    <article
                      inert={index !== i}
                      data-active={index === i}
                      className="group relative flex flex-col self-stretch overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-sm transition-[border-color,box-shadow] duration-300 ease-out data-[active=true]:border-zinc-300/90 data-[active=true]:shadow-[0_24px_48px_-24px_rgba(15,23,42,0.18),0_2px_6px_rgba(0,0,0,0.04)]"
                    >
                      <div className="px-4 pt-4 pb-3 sm:px-6 sm:pt-6">
                        <h3 className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight text-zinc-950 sm:text-xl">
                          <SignetMark size={19} className="shrink-0 text-blue-600" />
                          <span>{title}</span>
                        </h3>
                        <p className="mt-1.5 text-xs leading-5 text-pretty text-zinc-600 sm:min-h-10 sm:text-[13px]">
                          {description}
                        </p>
                      </div>
                      {example ? (
                        <PreviewFlows name={example} active={index === i} />
                      ) : (
                        <SignInPreview active={index === i} />
                      )}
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
                  </div>
                );
              })}
            </div>
            <div className="relative flex flex-col items-center gap-2.5 border-t border-zinc-200/70 bg-white/75 px-3 py-3 sm:px-5 sm:py-4">
              <div className="relative flex w-full items-center justify-center gap-2">
                <div
                  role="group"
                  aria-label="Capability previews"
                  className="relative isolate grid w-full max-w-88 min-w-0 grid-cols-2 rounded-2xl border border-zinc-200/90 bg-zinc-100 p-1"
                >
                  <div
                    aria-hidden="true"
                    className={clsx(
                      'absolute inset-y-1 left-1 -z-10 w-[calc(50%-4px)] rounded-xl bg-white shadow-xs ring-1 ring-black/6 motion-safe:transition-transform motion-safe:duration-380 motion-safe:ease-modal-enter',
                      positions[index % 2]
                    )}
                  />
                  {scenes.slice(group * 2, group * 2 + 2).map(({ name }, i) => (
                    <button
                      key={i}
                      type="button"
                      className={option}
                      aria-pressed={index % 2 === i}
                      onClick={(e) => select(group * 2 + i, e.detail === 0)}
                    >
                      <span aria-hidden="true" className={dot} />
                      <span>{name}</span>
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
                      'group/nav grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-zinc-200/80 bg-white text-zinc-600 shadow-2xs transition-[color,background-color,border-color,scale] duration-150 ease-out hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950 focus-visible:outline-blue-600 motion-safe:active:scale-95 sm:absolute sm:size-11',
                      step === 1 ? 'sm:right-0' : 'order-first sm:left-0'
                    )}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className={clsx(
                        'size-4.5 motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out',
                        step === 1
                          ? 'motion-safe:group-hover/nav:translate-x-0.5'
                          : 'motion-safe:group-hover/nav:-translate-x-0.5'
                      )}
                      aria-hidden="true"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d={step === 1 ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6'} />
                    </svg>
                  </button>
                ))}
              </div>
              <div
                role="group"
                aria-label="All capabilities"
                className="flex items-center justify-center gap-1.5"
              >
                {scenes.map((scene, i) => {
                  const isActive = index === i;
                  const sameGroup = Math.floor(i / 2) === group;
                  return (
                    <button
                      key={scene.title}
                      type="button"
                      aria-label={`Jump to ${scene.title}`}
                      aria-current={isActive ? 'step' : undefined}
                      onClick={(e) => select(i, e.detail === 0)}
                      className="flex h-6 cursor-pointer items-center px-0.5 focus-visible:outline-blue-600"
                    >
                      <span
                        className={clsx(
                          'block h-1.5 rounded-full motion-safe:transition-[width,background-color] motion-safe:duration-300 motion-safe:ease-modal-enter',
                          isActive
                            ? 'w-6 bg-blue-600'
                            : sameGroup
                              ? 'w-2 bg-zinc-400/75 hover:bg-zinc-500'
                              : 'w-1.5 bg-zinc-300 hover:bg-zinc-400'
                        )}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
