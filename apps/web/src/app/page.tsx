import { IdentityArtwork } from '$lib/components/IdentityArtwork';
import { Button } from '$lib/components/Button';
import Link from 'next/link';

const features = [
  {
    icon: '01',
    title: 'Low-Latency Core',
    description: 'Validate tokens with a Rust API built for asynchronous requests.'
  },
  {
    icon: '02',
    title: 'Security First',
    description:
      'Argon2id password hashing, ES256 JWKS signing, refresh rotation, and rate limiting.'
  },
  {
    icon: '03',
    title: 'OIDC & Social SSO',
    description: 'Centralized OIDC provider with PKCE S256 and upstream Google and GitHub login.'
  },
  {
    icon: '04',
    title: 'Service Sync',
    description:
      'Transactional outbox, HMAC-signed webhooks, JIT claims, and cursor reconciliation.'
  },
  {
    icon: '05',
    title: 'Kubernetes Native',
    description: 'Kustomize overlays, HPA, PDB, and Argo CD GitOps deployment out of the box.'
  },
  {
    icon: '06',
    title: 'Session Management',
    description: 'Environment-isolated sessions with refresh token rotation and instant revocation.'
  }
];

const techStack = [
  'Rust / Axum',
  'Next.js 16',
  'PostgreSQL',
  'Redis',
  'Kubernetes',
  'OpenTelemetry'
];

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-5 sm:px-6">
      <section className="grid items-center gap-10 border-b border-brand-border py-12 sm:py-20 lg:grid-cols-[1.15fr_1fr] lg:py-24">
        <div>
          <h1 className="text-[clamp(2.5rem,5vw,4.75rem)] leading-[1.04] font-medium tracking-tight">
            Authentication for
            <br />
            every application.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-brand-text-secondary">
            Manage sign-in, sessions and access across your applications. Keep development and
            production separate in one workspace.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <Button href="/control/login?mode=signup">Create workspace</Button>
            <Link href="/control" className="rounded text-sm font-medium hover:underline">
              Open workspace →
            </Link>
          </div>
        </div>
        <div className="flex justify-center lg:justify-end">
          <IdentityArtwork />
        </div>
      </section>
      <section
        aria-label="Platform capabilities"
        className="grid gap-x-10 gap-y-8 py-12 sm:grid-cols-2 lg:grid-cols-3"
      >
        {features.map((feature) => (
          <article key={feature.icon}>
            <h2 className="flex items-center gap-3 text-base font-semibold">
              <span className="font-mono text-xs font-normal text-brand-text-muted">
                {feature.icon}
              </span>
              {feature.title}
            </h2>
            <p className="mt-2 text-sm leading-6 text-brand-text-secondary">
              {feature.description}
            </p>
          </article>
        ))}
      </section>
      <ul className="flex flex-wrap justify-between gap-5 border-t border-brand-border py-8 text-sm text-brand-text-muted">
        {techStack.map((tech) => (
          <li key={tech}>{tech}</li>
        ))}
      </ul>
    </div>
  );
}
