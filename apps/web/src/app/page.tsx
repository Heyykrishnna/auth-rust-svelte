'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Badge } from '$lib/components/Badge';
import { Button } from '$lib/components/Button';
import { useResolvedAuth } from '$lib/stores/auth';

const features = [
  {
    icon: '01',
    title: 'Low-Latency Core',
    description: 'Rust-powered auth API with sub-millisecond token validation and async I/O.'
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
  { icon: 'RS', name: 'Rust / Axum' },
  { icon: 'NX', name: 'Next.js 16' },
  { icon: 'PG', name: 'PostgreSQL' },
  { icon: 'RD', name: 'Redis' },
  { icon: 'K8', name: 'Kubernetes' },
  { icon: 'OT', name: 'OpenTelemetry' }
];

export default function HomePage() {
  const router = useRouter();
  const authState = useResolvedAuth();

  useEffect(() => {
    if (authState.initialized && authState.isAuthenticated) {
      router.replace('/dashboard');
    }
  }, [authState.initialized, authState.isAuthenticated, router]);

  return (
    <div className="mx-auto max-w-7xl px-6">
      <section className="pt-16 pb-12 text-center">
        <div className="mb-6 flex justify-center">
          <Badge variant="purple" dot>
            Signet Identity Platform
          </Badge>
        </div>

        <h1 className="mb-6 font-heading text-4xl leading-[1.1] font-bold tracking-tight text-brand-text-primary sm:text-6xl lg:text-7xl">
          Authentication
          <br />
          <span className="text-brand-lime">infrastructure for every application.</span>
        </h1>

        <p className="mx-auto mb-8 max-w-2xl font-sans text-lg leading-relaxed text-brand-text-secondary">
          Signet delivers high-performance, developer-first authentication infrastructure built on
          Rust (Axum), Next.js, PostgreSQL, and Redis. Centralized OIDC, cryptographic ES256 JWKS
          signing, transactional outbox webhooks, and developer control plane.
        </p>

        <div className="mb-12 flex flex-wrap justify-center gap-4">
          <Button href="/register" size="lg">
            Get Started with Signet →
          </Button>
          <Button href="/login" size="lg">
            Sign In
          </Button>
        </div>

        <div className="inline-flex items-center gap-6 rounded-full border border-brand-border bg-brand-surface-card/80 px-6 py-3 backdrop-blur-md sm:gap-8 sm:px-8">
          <div className="flex flex-col items-center gap-0.5">
            <span className="font-mono text-lg font-bold text-brand-lime-soft">~2ms</span>
            <span className="text-[11px] font-medium tracking-wider text-brand-text-subtle uppercase">
              Token Verification
            </span>
          </div>
          <div className="h-8 w-px bg-brand-border" />
          <div className="flex flex-col items-center gap-0.5">
            <span className="font-mono text-lg font-bold text-brand-lime-soft">ES256</span>
            <span className="text-[11px] font-medium tracking-wider text-brand-text-subtle uppercase">
              JWKS Cryptography
            </span>
          </div>
          <div className="h-8 w-px bg-brand-border" />
          <div className="flex flex-col items-center gap-0.5">
            <span className="font-mono text-lg font-bold text-brand-lime-soft">100%</span>
            <span className="text-[11px] font-medium tracking-wider text-brand-text-subtle uppercase">
              Isolated Tenancy
            </span>
          </div>
        </div>

        <div className="mx-auto mt-12 max-w-5xl overflow-hidden task-surface p-2 shadow-2xl">
          <img
            src="/brand/signet-platform.webp"
            alt="Signet authentication infrastructure platform overview"
            className="block h-auto w-full rounded-lg select-none"
            loading="eager"
          />
        </div>
      </section>

      <section className="mb-16 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {features.map((feature) => (
          <div
            key={feature.icon}
            className="task-surface p-6 transition-all duration-200 hover:-translate-y-1 hover:border-brand-border-hover"
          >
            <div className="mb-4 font-mono text-2xl font-bold text-brand-lime">{feature.icon}</div>
            <h3 className="mb-2 font-heading text-lg font-semibold text-brand-text-primary">
              {feature.title}
            </h3>
            <p className="m-0 text-sm leading-relaxed text-brand-text-secondary">
              {feature.description}
            </p>
          </div>
        ))}
      </section>

      <section className="pb-16 text-center">
        <p className="mb-6 text-xs font-medium tracking-widest text-brand-text-subtle uppercase">
          Built with precision for production
        </p>
        <div className="flex flex-wrap justify-center gap-8">
          {techStack.map((tech) => (
            <div
              key={tech.icon}
              className="flex items-center gap-2 text-sm font-medium text-brand-text-muted"
            >
              <span className="font-mono text-base font-bold text-brand-lime">{tech.icon}</span>
              <span>{tech.name}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
