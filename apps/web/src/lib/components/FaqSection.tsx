import { DottedAccordion, type DottedAccordionItem } from '@/components/ui/dotted-accordion';

const faqs: DottedAccordionItem[] = [
  {
    title: 'What is Signet?',
    description:
      'Signet is self-hostable authentication infrastructure built on Rust, Axum, PostgreSQL, Redis, and a Next.js control plane. It gives every application isolated user directories, OIDC and OAuth2 flows, session security, and signed webhooks out of the box.'
  },
  {
    title: 'What features does Signet include?',
    description:
      'Signet includes authorization-code OIDC with PKCE S256, Google and GitHub social sign-in, TOTP authenticator MFA with backup codes, refresh-token reuse detection, envelope-encrypted ES256 JWKS rotation, outbox webhooks, and organization RBAC.'
  },
  {
    title: "What's the best way to add authentication with Signet?",
    description:
      'Register an application in the Signet Control Plane to generate isolated development and production keys, then wire @secure-auth/next, @secure-auth/react, or @secure-auth/svelte into your app using the hosted /oauth2/authorize portal flow.'
  },
  {
    title: 'How does Signet handle signing keys and environment isolation?',
    description:
      'Each application separates development and production keys, users, sessions, organizations, and delivery logs with strict PostgreSQL RLS. Private ES256 keys are envelope-encrypted at rest and rotate smoothly while keeping retiring keys in /.well-known/jwks.json.'
  },
  {
    title: 'Can Signet run inside our own infrastructure?',
    description:
      'Yes. The Rust API, webhook worker, and Next.js control plane ship as minimal Alpine container images with Docker Compose, Helm charts, Kustomize overlays, OpenTelemetry traces, and Prometheus /metrics endpoints ready for private deployments.'
  },
  {
    title: 'Can Signet support B2B SaaS teams and multi-tenant organizations?',
    description:
      'Yes. Signet models workspaces, per-environment organizations, custom roles, permissions, and membership assignments natively, and keeps downstream services synced via /v1/backend cursor reconciliation and HMAC-SHA256 webhooks.'
  }
];

export function FaqSection() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-16 py-12 sm:py-20">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-8 px-5 sm:px-8 lg:grid-cols-[0.78fr_1.22fr] lg:gap-14">
        <div className="lg:pt-1">
          <h2
            id="faq-title"
            className="max-w-[14ch] font-heading text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.03em] text-balance text-zinc-900"
          >
            Frequently asked questions
          </h2>
        </div>

        <DottedAccordion items={faqs} defaultIndex={null} />
      </div>
    </section>
  );
}
