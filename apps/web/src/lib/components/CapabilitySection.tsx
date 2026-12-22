import { OverflowDrawing } from './isometric/OverflowDrawing';
import { clsx } from 'clsx';
import { CapabilityPattern } from './CapabilityPattern';
import { PreviewCard } from './PreviewCard';
import { SignInPreview } from './SignInPreview';

import { PreviewSequence, SequenceCard } from './PreviewSequence';

const heading =
  'font-heading text-xl font-semibold tracking-tight text-balance text-zinc-900 xl:text-2xl';
const description = 'mt-2 text-sm leading-6 text-zinc-600';
const compact = 'flex flex-col justify-between gap-6';
const wide =
  'grid content-between gap-6 lg:col-span-2 lg:grid-cols-[0.9fr_1.1fr] lg:content-center lg:items-center';
const lift =
  'motion-safe:transition-transform motion-safe:duration-[280ms] motion-safe:ease-out motion-safe:group-data-[active=true]:-translate-y-1';

function Change({ before, after }: { before: string; after: string }) {
  return (
    <span className="inline-grid">
      <span className="col-start-1 row-start-1 transition-opacity duration-200 group-data-[active=true]:opacity-0">
        {before}
      </span>
      <span className="col-start-1 row-start-1 opacity-0 transition-[opacity,translate] duration-[250ms] ease-out group-data-[active=true]:opacity-100 motion-safe:translate-y-1 motion-safe:group-data-[active=true]:translate-y-0 motion-safe:group-data-[active=true]:delay-75">
        {after}
      </span>
    </span>
  );
}

function SigningKeys() {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        'mx-auto w-full max-w-75 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm',
        lift
      )}
    >
      <p className="text-center text-[11px] font-medium text-zinc-500">Signing key rotation</p>
      <div className="mt-3 space-y-1 font-mono text-xs">
        {[
          ['key_01', 'revoked', 'revoked'],
          ['key_02', 'active', 'retiring'],
          ['key_03', 'pending', 'active']
        ].map(([name, before, after]) => (
          <div
            key={name}
            className={clsx(
              'flex items-center justify-between rounded-lg px-2.5 py-2 transition-colors duration-[250ms]',
              before === 'active'
                ? 'bg-blue-50 text-blue-700 group-data-[active=true]:bg-transparent group-data-[active=true]:text-zinc-500'
                : 'text-zinc-500',
              after === 'active' &&
                'group-data-[active=true]:bg-blue-50 group-data-[active=true]:text-blue-700'
            )}
          >
            <span>{name}</span>
            {before === after ? before : <Change before={before} after={after} />}
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-xl bg-zinc-900 py-2 text-center text-xs font-medium text-white transition-colors duration-200 group-data-[active=true]:bg-blue-600">
        <Change before="Rotate key" after="New key active" />
      </div>
    </div>
  );
}

function Events() {
  return (
    <div
      aria-hidden="true"
      className="space-y-2 rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm"
    >
      {[
        ['UC', 'user.created', 'motion-safe:group-data-[active=true]:delay-0'],
        ['SR', 'session.revoked', 'motion-safe:group-data-[active=true]:delay-75'],
        ['OR', 'org.role_updated', 'motion-safe:group-data-[active=true]:delay-150']
      ].map(([code, event, delay]) => (
        <div key={event} className="flex items-center gap-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-blue-50 font-mono text-[10px] font-semibold text-blue-600">
            {code}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-[11px] font-medium text-zinc-900">{event}</p>
            <p className="text-[10px] text-zinc-500">
              <Change before="Signed · HMAC-SHA256" after="Delivered · 200 OK" />
            </p>
          </div>
          <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={clsx(
              'size-5 shrink-0 text-blue-600 opacity-0 transition-[opacity,scale] duration-200 ease-out group-data-[active=true]:opacity-100 motion-safe:scale-90 motion-safe:group-data-[active=true]:scale-100',
              delay
            )}
          >
            <circle cx="10" cy="10" r="9" className="fill-blue-50" />
            <path
              d="m6 10 3 3 5-6"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      ))}
    </div>
  );
}

function Environments() {
  return (
    <div aria-hidden="true" className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
      {[
        [
          'ENV',
          'production',
          'border-blue-600 bg-blue-600 text-white group-data-[active=true]:border-zinc-200 group-data-[active=true]:bg-white group-data-[active=true]:text-zinc-900'
        ],
        [
          'ENV',
          'development',
          'border-zinc-200 bg-white text-zinc-900 group-data-[active=true]:border-blue-600 group-data-[active=true]:bg-blue-600 group-data-[active=true]:text-white'
        ],
        ['DB', 'Strict RLS', 'border-zinc-800 bg-zinc-900 text-white'],
        ['API', '/v1/client', 'border-zinc-200 bg-white text-zinc-900'],
        ['SYNC', '/v1/backend', 'border-zinc-200 bg-white text-zinc-900'],
        ['ADMIN', '/v1/control', 'border-zinc-200 bg-white text-zinc-900']
      ].map(([label, value, color]) => (
        <div
          key={value}
          className={clsx(
            'min-w-0 rounded-xl border p-2.5 shadow-sm transition-[color,background-color,border-color,translate] duration-[250ms] ease-out',
            color,
            value === 'development' && 'motion-safe:group-data-[active=true]:-translate-y-1'
          )}
        >
          <p className="font-mono text-[10px] text-inherit opacity-75">{label}</p>
          <p className="mt-1 font-heading text-xs font-semibold text-inherit">{value}</p>
        </div>
      ))}
    </div>
  );
}

export function CapabilitySection() {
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
        <PreviewSequence
          label="capability previews"
          className="relative isolate mt-8 grid grid-cols-1 gap-4 sm:mt-10 md:grid-cols-2 lg:auto-rows-[minmax(252px,auto)] lg:grid-cols-3"
        >
          <CapabilityPattern />
          <SequenceCard
            step={0}
            className={clsx(
              compact,
              'min-w-0 rounded-3xl border border-blue-100 bg-blue-50 p-5 sm:p-7 lg:row-span-2'
            )}
          >
            <div>
              <h3 className={heading}>OIDC &amp; Social SSO</h3>
              <p className={description}>
                Offer hosted sign-in with PKCE S256, Google, or GitHub and request only the access
                your app needs.
              </p>
            </div>
            <SignInPreview />
          </SequenceCard>
          <PreviewCard
            step={1}
            title="signing key rotation"
            className={clsx(wide, 'border-zinc-200 bg-zinc-100')}
          >
            <div>
              <h3 className={heading}>ES256 Signing &amp; JWKS</h3>
              <p className={description}>
                Rotate encrypted signing keys without downtime. Revoke old keys and publish public
                keys through ETag-cached JWKS.
              </p>
            </div>
            <SigningKeys />
          </PreviewCard>
          <PreviewCard
            step={2}
            title="password verification"
            className={clsx(compact, 'border-slate-200 bg-[#f4f7fb]')}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className={heading}>Rust Identity Core</h3>
                <OverflowDrawing name="server-icon" className={clsx(lift, 'size-10 shrink-0')} />
              </div>
              <p className={description}>
                An asynchronous Axum API with bounded Argon2id hashing and PostgreSQL row-level
                security.
              </p>
            </div>
            <div aria-hidden="true" className="relative">
              <div className={clsx('mx-auto h-3 w-4/5 rounded-t-xl bg-blue-500/25', lift)} />
              <div className="mx-auto -mt-1 h-3 w-[88%] rounded-t-xl bg-blue-500/65 motion-safe:transition-transform motion-safe:duration-[250ms] motion-safe:group-data-[active=true]:-translate-y-0.5" />
              <div className="relative -mt-1 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-white shadow-sm">
                <div className="flex items-center justify-between text-[11px] text-zinc-300">
                  <span>Rust / Axum</span>
                  <span className="font-mono text-blue-300">
                    <Change before="LOCKED" after="VERIFIED" />
                  </span>
                </div>
                <div className="mt-5 font-mono text-xl font-semibold tracking-tight">Argon2id</div>
                <div className="mt-3 h-1 overflow-hidden rounded bg-zinc-700">
                  <div className="h-full origin-left scale-x-25 bg-blue-400 transition-transform duration-[280ms] ease-out group-data-[active=true]:scale-x-100 motion-reduce:transition-none" />
                </div>
              </div>
            </div>
          </PreviewCard>
          <PreviewCard
            step={3}
            title="webhook delivery"
            className={clsx(compact, 'border-zinc-200 bg-zinc-50')}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className={heading}>Webhooks</h3>
                <OverflowDrawing name="network-icon" className={clsx(lift, 'size-10 shrink-0')} />
              </div>
              <p className={description}>
                Send signed events from a transactional outbox and replay failed deliveries from the
                dead-letter queue.
              </p>
            </div>
            <Events />
          </PreviewCard>
          <PreviewCard
            step={4}
            title="environment switching"
            className={clsx(wide, 'border-blue-100 bg-[#eef5ff]')}
          >
            <div>
              <h3 className={heading}>Environment Isolation</h3>
              <p className={description}>
                Isolate keys, users, roles, and organizations between development and production.
              </p>
            </div>
            <Environments />
          </PreviewCard>
          <PreviewCard
            step={5}
            title="session revocation"
            className={clsx(compact, 'border-slate-200 bg-slate-100')}
          >
            <div>
              <h3 className={heading}>Sessions &amp; MFA</h3>
              <p className={description}>
                Rotate refresh tokens, detect reuse, and revoke affected sessions immediately.
              </p>
            </div>
            <div
              aria-hidden="true"
              className="mx-auto -mb-5 w-full max-w-65 rounded-t-[26px] border border-b-0 border-zinc-800 bg-zinc-900 px-3.5 pt-3 pb-4 text-white sm:-mb-7"
            >
              <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                <span>09:41</span>
                <span className="h-2.5 w-12 rounded-full bg-zinc-950" />
                <span>TLS</span>
              </div>
              <div className={clsx('mt-3 rounded-xl bg-white p-3 text-zinc-900 shadow-sm', lift)}>
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  Session Guard<span className="font-mono text-[10px] text-blue-600">now</span>
                </div>
                <p className="mt-1 text-[11px] leading-4 text-zinc-600">
                  <Change
                    before="Session active. Refresh token rotated."
                    after="Token reuse detected. Session revoked."
                  />
                </p>
              </div>
            </div>
          </PreviewCard>
        </PreviewSequence>
      </div>
    </section>
  );
}
