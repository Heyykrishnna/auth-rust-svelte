import Link from 'next/link';
import { CapabilitySection } from '$lib/components/CapabilitySection';
import { IdentityFlow } from '$lib/components/IdentityFlow';
import { SecuritySection } from '$lib/components/SecuritySection';
import { StackSection } from '$lib/components/StackSection';
import { SignetLogo } from '$lib/components/SignetLogo';

const feedbackRowOne = [
  {
    quote:
      'Keeping development and production users in separate environments inside one workspace saved us from building custom multi-tenant isolation.',
    author: 'Elena Rostova',
    role: 'Platform Lead',
    initials: 'ER',
    tone: 'light' as const
  },
  {
    quote:
      'Zero-downtime ES256 key rotation and ETag-cached JWKS meant we rolled out key updates across services without dropping a single active session.',
    author: 'Marcus Klein',
    role: 'Staff Security Engineer',
    initials: 'MK',
    tone: 'accent' as const
  },
  {
    quote:
      'Having PKCE S256, hosted sign-in, and refresh reuse detection out of the box let our product team ship OIDC SSO in an afternoon.',
    author: 'Ananya Patel',
    role: 'Backend Architect',
    initials: 'AP',
    tone: 'light' as const
  }
];

const feedbackRowTwo = [
  {
    quote:
      'Transactional outbox webhooks with HMAC-SHA256 signatures and DLQ replay gave us reliable user sync without polling.',
    author: 'David Lindqvist',
    role: 'Infrastructure Engineer',
    initials: 'DL',
    tone: 'light' as const
  },
  {
    quote:
      'Cursor-based reconciliation via /v1/backend kept our internal user directory and app memberships consistent across retries.',
    author: 'Sofia Chen',
    role: 'Principal Systems Engineer',
    initials: 'SC',
    tone: 'dark' as const
  },
  {
    quote:
      'Everything runs cleanly in minimal Alpine containers with OpenTelemetry traces, Prometheus metrics, and Helm overlays ready to deploy.',
    author: 'Noah Okafor',
    role: 'DevOps Lead',
    initials: 'NO',
    tone: 'light' as const
  }
];

const faqs = [
  {
    question: 'How are development and production environments separated?',
    answer:
      'Every application provisions distinct development and production environments with separate publishable keys, secret keys, app users, sessions, organizations, and webhook deliveries.'
  },
  {
    question: 'How does signing key rotation work without breaking active tokens?',
    answer:
      'Private ES256 keys are envelope-encrypted at rest. Rotating creates a new active key while keeping retiring public keys in /.well-known/jwks.json until existing tokens expire.'
  },
  {
    question: 'How do consuming applications authenticate users via OIDC?',
    answer:
      'Applications initiate an /oauth2/authorize request with PKCE S256 to launch the hosted portal transaction, then exchange the authorization code for signed tokens.'
  },
  {
    question: 'Can Signet run inside our own infrastructure?',
    answer:
      'Yes. Both the Rust API, webhook worker, and Next.js control plane ship as minimal Alpine container images with Docker Compose, Helm charts, and Kustomize overlays.'
  }
];

function JsonLine({
  indent = 0,
  keyName,
  value,
  valueTone = 'string',
  comma = true
}: {
  indent?: number;
  keyName?: string;
  value: string;
  valueTone?: 'string' | 'bool' | 'brace';
  comma?: boolean;
}) {
  const padding = '  '.repeat(indent);
  const valueClass =
    valueTone === 'bool'
      ? 'text-sky-600'
      : valueTone === 'brace'
        ? 'text-zinc-400'
        : 'text-amber-700';

  return (
    <span className="block whitespace-pre">
      <span className="text-zinc-400">{padding}</span>
      {keyName ? (
        <>
          <span className="text-emerald-700">&quot;{keyName}&quot;</span>
          <span className="text-zinc-400">: </span>
        </>
      ) : null}
      <span className={valueClass}>{value}</span>
      {comma ? <span className="text-zinc-400">,</span> : null}
    </span>
  );
}

function StarRating({ tone }: { tone: 'light' | 'accent' | 'dark' }) {
  const colorClass =
    tone === 'accent' ? 'text-white/95' : tone === 'dark' ? 'text-[#3b96ff]' : 'text-[#0070f3]';

  return (
    <div aria-label="5 out of 5 rating" className={`flex items-center gap-1 ${colorClass}`}>
      {Array.from({ length: 5 }, (_, index) => (
        <svg
          key={index}
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="currentColor"
          className="size-3.5"
        >
          <path d="M8 1.5l1.9 3.85 4.25.62-3.07 3 .72 4.23L8 11.2l-3.8 2 .72-4.23-3.07-3 4.25-.62L8 1.5z" />
        </svg>
      ))}
    </div>
  );
}

function SubtleStripePattern({ id }: { id: string }) {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full text-zinc-900/5"
    >
      <defs>
        <pattern
          id={id}
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-45)"
        >
          <line x1="0" y1="0" x2="0" y2="10" stroke="currentColor" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

function FeedbackCard({
  quote,
  author,
  role,
  initials,
  tone
}: {
  quote: string;
  author: string;
  role: string;
  initials: string;
  tone: 'light' | 'accent' | 'dark';
}) {
  const cardClass =
    tone === 'accent'
      ? 'border-[#0055c9] bg-[#0070f3] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
      : tone === 'dark'
        ? 'border-zinc-800 bg-zinc-900 text-white'
        : 'border-zinc-200/90 bg-zinc-100/80 text-zinc-900';

  const quoteClass = tone === 'light' ? 'text-zinc-600' : 'text-white/90';
  const roleClass =
    tone === 'accent' ? 'text-white/75' : tone === 'dark' ? 'text-zinc-400' : 'text-zinc-500';
  const avatarClass =
    tone === 'accent'
      ? 'bg-white/20 text-white'
      : tone === 'dark'
        ? 'bg-zinc-800 text-zinc-100'
        : 'bg-zinc-900 text-white';

  return (
    <article
      className={`flex min-h-62 flex-col justify-between rounded-2xl border p-6 sm:p-7 ${cardClass}`}
    >
      <div>
        <StarRating tone={tone} />
        <p className={`mt-5 text-[15px] leading-[1.6] ${quoteClass}`}>{quote}</p>
      </div>
      <div className="mt-8 flex items-center gap-3">
        <span
          aria-hidden="true"
          className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold tracking-tight ${avatarClass}`}
        >
          {initials}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{author}</p>
          <p className={`truncate text-xs ${roleClass}`}>{role}</p>
        </div>
      </div>
    </article>
  );
}

export default function HomePage() {
  return (
    <div
      id="top"
      className="min-h-dvh w-full bg-white font-sans text-zinc-900 [--font-heading:landing-manrope,system-ui,sans-serif] [--font-mono:landing-jetbrains-mono,monospace] [--font-sans:landing-inter,system-ui,sans-serif]"
    >
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link
            href="/"
            aria-label="Signet home"
            className="inline-flex items-center rounded focus-visible:outline-[#0070f3]"
          >
            <SignetLogo variant="dark" height={20} />
          </Link>

          <div className="flex items-center justify-end gap-4">
            <Link
              href="/control/login"
              className="hidden text-[13px] font-medium text-zinc-500 transition-colors duration-150 ease-out hover:text-zinc-900 focus-visible:outline-[#0070f3] md:inline-block"
            >
              Sign In
            </Link>
            <Link
              href="/control/login?mode=signup"
              className="inline-flex h-9 items-center justify-center rounded-[10px] border border-[#005dd1] bg-[#0070f3] px-3.5 text-[13px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_1px_2px_rgba(0,0,0,0.06)] transition-[background-color,scale] duration-150 ease-out hover:bg-[#0062d6] focus-visible:outline-[#0070f3] motion-safe:active:scale-97"
            >
              Start Building
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="overflow-hidden pt-10 sm:pt-16">
          <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
            <p className="text-[13px] font-medium tracking-tight text-zinc-500">
              Identity Infrastructure For Developers
            </p>
            <h1 className="mx-auto mt-5 max-w-3xl font-heading text-[clamp(1.625rem,8vw,2.25rem)] leading-[1.06] font-medium tracking-[-0.035em] text-balance text-zinc-800 sm:text-[clamp(2.25rem,5.4vw,4.15rem)]">
              Identity infrastructure
              <br />
              built for modern apps.
            </h1>
            <p className="mx-auto mt-5 max-w-md text-[15px] leading-[1.6] text-zinc-500 sm:text-base">
              One workspace. Isolated development and production environments with OIDC, sessions,
              and webhooks included.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/control/login?mode=signup"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-[#005dd1] bg-[#0070f3] px-4 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_1px_2px_rgba(0,0,0,0.08)] transition-[background-color,scale] duration-150 ease-out hover:bg-[#0062d6] focus-visible:outline-[#0070f3] motion-safe:active:scale-97"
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
                className="inline-flex h-10 items-center justify-center rounded-[10px] border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[background-color,border-color,scale] duration-150 ease-out hover:border-zinc-300 hover:bg-zinc-50 focus-visible:outline-[#0070f3] motion-safe:active:scale-97"
              >
                Open Control Plane
              </Link>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="relative mx-auto mt-10 w-full max-w-360 px-4 pt-2 pb-10 sm:mt-12 sm:pb-16"
          >
            <div className="grid grid-cols-1 items-center justify-items-center md:grid-cols-[1fr_auto_1fr] md:gap-8">
              <pre className="hidden justify-self-start overflow-hidden font-mono text-[11.5px] leading-[1.65] opacity-40 select-none md:block">
                <code>
                  <JsonLine value="{" valueTone="brace" comma={false} />
                  <JsonLine indent={1} keyName="id" value='"sess_8f3a2b1c9d4e5f60"' />
                  <JsonLine indent={1} keyName="object" value='"app_session"' />
                  <JsonLine indent={1} keyName="status" value='"active"' />
                  <JsonLine indent={1} keyName="environment" value='"production"' />
                  <JsonLine indent={1} keyName="algorithm" value='"ES256"' />
                  <JsonLine indent={1} keyName="kid" value='"key_2026_12_01"' />
                  <JsonLine indent={1} keyName="pkce" value='"S256"' />
                  <JsonLine indent={1} keyName="claims" value="{" valueTone="brace" comma={false} />
                  <JsonLine indent={2} keyName="email_verified" value="true" valueTone="bool" />
                  <JsonLine indent={2} keyName="mfa_verified" value="true" valueTone="bool" />
                  <JsonLine indent={2} keyName="refresh_rotation" value="true" valueTone="bool" />
                  <JsonLine
                    indent={2}
                    keyName="reuse_detection"
                    value="true"
                    valueTone="bool"
                    comma={false}
                  />
                  <JsonLine indent={1} value="}" valueTone="brace" />
                  <JsonLine indent={1} keyName="user" value="{" valueTone="brace" comma={false} />
                  <JsonLine indent={2} keyName="id" value='"usr_71f0e93c25b"' />
                  <JsonLine indent={2} keyName="organization" value='"org_acme_prod"' />
                  <JsonLine indent={2} keyName="role" value='"admin"' />
                  <JsonLine
                    indent={2}
                    keyName="issued_at"
                    value='"2026-12-21T09:12:44Z"'
                    comma={false}
                  />
                  <JsonLine indent={1} value="}" valueTone="brace" comma={false} />
                  <JsonLine value="}" valueTone="brace" comma={false} />
                </code>
              </pre>

              <div className="flex w-full min-w-0 items-center justify-center gap-3 select-none sm:gap-7">
                <span className="font-sans text-[88px] leading-none font-extralight text-zinc-200 sm:text-[116px]">
                  &#123;
                </span>
                <div className="relative flex h-43 w-65 min-w-0 items-center justify-start rounded-[20px] border border-[#0055c9] bg-[#0070f3] p-6 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.38),inset_0_-2px_0_rgba(0,0,0,0.16),0_22px_45px_-16px_rgba(0,112,243,0.35)] sm:h-49 sm:w-74.5 sm:p-7">
                  <svg
                    viewBox="0 0 68 50"
                    fill="none"
                    className="h-12 w-16 text-white sm:h-14 sm:w-20"
                  >
                    <path
                      d="M4 12a8 8 0 0 1 8-8h34.5a8 8 0 0 1 5.8 2.5l9.4 9.9a8 8 0 0 1 2.3 5.6V38a8 8 0 0 1-8 8H12a8 8 0 0 1-8-8V12Z"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <rect
                      x="15"
                      y="13"
                      width="30"
                      height="24"
                      rx="4"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <path
                      d="M4 20h11M4 30h11M45 20h19M45 30h19M25 4v9M35 4v9M25 37v9M35 37v9"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <span className="font-sans text-[88px] leading-none font-extralight text-zinc-200 sm:text-[116px]">
                  &#125;
                </span>
              </div>

              <pre className="hidden justify-self-end overflow-hidden text-right font-mono text-[11.5px] leading-[1.65] opacity-40 select-none md:block">
                <code>
                  <JsonLine value="{" valueTone="brace" comma={false} />
                  <JsonLine indent={1} keyName="id" value='"env_2c7d9e04a1b8f3e6"' />
                  <JsonLine indent={1} keyName="object" value='"environment"' />
                  <JsonLine indent={1} keyName="kind" value='"development"' />
                  <JsonLine indent={1} keyName="publishable_key" value='"pk_dev_94c18e2a"' />
                  <JsonLine indent={1} keyName="issuer" value='"https://auth.northwind.io"' />
                  <JsonLine
                    indent={1}
                    keyName="policies"
                    value="{"
                    valueTone="brace"
                    comma={false}
                  />
                  <JsonLine indent={2} keyName="require_mfa" value="true" valueTone="bool" />
                  <JsonLine indent={2} keyName="invite_only" value="false" valueTone="bool" />
                  <JsonLine indent={2} keyName="oauth_pkce" value="true" valueTone="bool" />
                  <JsonLine
                    indent={2}
                    keyName="cors_strict"
                    value="true"
                    valueTone="bool"
                    comma={false}
                  />
                  <JsonLine indent={1} value="}" valueTone="brace" />
                  <JsonLine
                    indent={1}
                    keyName="webhook"
                    value="{"
                    valueTone="brace"
                    comma={false}
                  />
                  <JsonLine indent={2} keyName="event" value='"user.created"' />
                  <JsonLine indent={2} keyName="signing" value='"hmac-sha256"' />
                  <JsonLine indent={2} keyName="outbox" value='"transactional"' />
                  <JsonLine
                    indent={2}
                    keyName="endpoint"
                    value='"https://hooks.northwind.io/auth"'
                    comma={false}
                  />
                  <JsonLine indent={1} value="}" valueTone="brace" comma={false} />
                  <JsonLine value="}" valueTone="brace" comma={false} />
                </code>
              </pre>
            </div>
          </div>
        </section>

        <CapabilitySection />

        <StackSection />
        <SecuritySection />
        <IdentityFlow />
        <section id="feedback" className="scroll-mt-16 py-10 sm:py-16">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <h2 className="mx-auto max-w-xl text-center font-heading text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.03em] text-balance text-zinc-900">
              See why teams
              <br />
              build with Signet
            </h2>

            <div className="mt-8 grid gap-4 sm:mt-10 md:grid-cols-3">
              {feedbackRowOne.map((item) => (
                <FeedbackCard key={item.author} {...item} />
              ))}
            </div>

            <div className="mt-4 grid overflow-hidden rounded-2xl border border-zinc-200/90 bg-zinc-100/80 md:grid-cols-[0.95fr_1.05fr]">
              <div className="relative aspect-square w-full overflow-hidden border-b border-zinc-200/80 bg-zinc-200 md:border-r md:border-b-0">
                <img
                  src="/images/Security.jpg"
                  alt="Isolated server infrastructure for development and production authentication keys"
                  width={1080}
                  height={1080}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover object-center"
                />
              </div>

              <div className="relative flex flex-col items-center justify-center overflow-hidden p-8 text-center sm:p-12">
                <SubtleStripePattern id="security-isolation-stripes" />
                <div className="relative z-10 inline-flex items-center gap-2 text-xs font-medium tracking-tight text-zinc-500">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    className="size-4 text-[#0070f3]"
                  >
                    <path
                      d="M8 1.75 13 4v4.1c0 2.95-2.1 5.45-5 6.15-2.9-.7-5-3.2-5-6.15V4l5-2.25Z"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Security &amp; Isolation
                </div>
                <p className="relative z-10 mt-4 max-w-md font-heading text-[clamp(1.45rem,2.5vw,2.05rem)] leading-[1.16] font-medium tracking-[-0.03em] text-zinc-900">
                  &ldquo;Separate Keys Without Separate Auth Stacks&rdquo;
                </p>
                <p className="relative z-10 mt-5 text-xs font-medium text-zinc-500">
                  Argon2id · ES256 JWKS · PostgreSQL RLS
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {feedbackRowTwo.map((item) => (
                <FeedbackCard key={item.author} {...item} />
              ))}
            </div>

            <div className="mt-4 grid overflow-hidden rounded-2xl border border-zinc-200/90 bg-zinc-100/80 md:grid-cols-[0.95fr_1.05fr]">
              <div className="relative aspect-square w-full overflow-hidden border-b border-zinc-200/80 bg-zinc-200 md:border-r md:border-b-0">
                <img
                  src="/images/Developer.jpg"
                  alt="Developer control plane and API integration environment"
                  width={1080}
                  height={1080}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover object-center"
                />
              </div>

              <div className="relative flex flex-col items-center justify-center overflow-hidden p-8 text-center sm:p-12">
                <SubtleStripePattern id="control-plane-stripes" />
                <p className="relative z-10 inline-flex items-center gap-2 text-xs font-medium tracking-tight text-zinc-500">
                  Developer Control Plane
                </p>
                <p className="relative z-10 mt-4 max-w-md font-heading text-[clamp(1.45rem,2.5vw,2.05rem)] leading-[1.16] font-medium tracking-[-0.03em] text-zinc-900">
                  &ldquo;One Console For Every App, Environment, And Delivery Log&rdquo;
                </p>
              </div>
            </div>
          </div>
        </section>
<section id="faq" className="scroll-mt-16 py-10 sm:py-16">
          <div className="mx-auto max-w-2xl px-5 sm:px-8">
            <h2 className="text-center font-heading text-[clamp(1.75rem,3.4vw,2.25rem)] leading-[1.12] font-medium tracking-[-0.03em] text-zinc-900">
              Questions
            </h2>
            <div className="mt-8 divide-y divide-zinc-200 border-y border-zinc-200 sm:mt-10">
              {faqs.map((item) => (
                <details key={item.question} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-zinc-900 focus-visible:outline-[#0070f3] sm:text-base">
                    <span>{item.question}</span>
                    <span
                      aria-hidden="true"
                      className="shrink-0 font-mono text-base font-normal text-zinc-400 transition-transform duration-150 ease-out group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-6 text-zinc-500">{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-zinc-200/80 py-16 sm:py-20">
          <div className="mx-auto max-w-xl px-5 text-center sm:px-8">
            <h2 className="font-heading text-[clamp(1.75rem,3.4vw,2.4rem)] leading-[1.1] font-medium tracking-[-0.03em] text-zinc-900">
              Start with a clean workspace.
            </h2>
            <p className="mt-3 text-sm leading-6 text-zinc-500 sm:text-base">
              Create your developer account, register an application, and keep development and
              production keys apart from day one.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/control/login?mode=signup"
                className="inline-flex h-10 items-center justify-center rounded-[10px] border border-[#005dd1] bg-[#0070f3] px-4 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_1px_2px_rgba(0,0,0,0.08)] transition-[background-color,scale] duration-150 ease-out hover:bg-[#0062d6] focus-visible:outline-[#0070f3] motion-safe:active:scale-97"
              >
                Create Workspace
              </Link>
              <Link
                href="/control/login"
                className="inline-flex h-10 items-center justify-center rounded-[10px] border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[background-color,border-color,scale] duration-150 ease-out hover:border-zinc-300 hover:bg-zinc-50 focus-visible:outline-[#0070f3] motion-safe:active:scale-97"
              >
                Sign In
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200/80 bg-white py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-xs text-zinc-400 sm:flex-row sm:px-8">
          <div className="flex items-center gap-3">
            <SignetLogo variant="dark" height={16} />
            <span>Authentication infrastructure for every application.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link
              href="/control"
              className="text-zinc-500 transition-colors hover:text-zinc-900 focus-visible:outline-[#0070f3]"
            >
              Control Plane
            </Link>
            <Link
              href="/control/login"
              className="text-zinc-500 transition-colors hover:text-zinc-900 focus-visible:outline-[#0070f3]"
            >
              Sign In
            </Link>
            <a
              href="#capabilities"
              className="text-zinc-500 transition-colors hover:text-zinc-900 focus-visible:outline-[#0070f3]"
            >
              Capabilities
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
