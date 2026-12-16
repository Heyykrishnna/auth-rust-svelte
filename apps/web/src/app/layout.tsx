import '@fontsource-variable/inter';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '$lib/components/AppShell';
import { getServerAuthUser } from '$lib/auth/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'Signet — Authentication Infrastructure for Every Application',
    template: '%s — Signet'
  },
  description:
    'Signet is high-performance authentication infrastructure built with Rust and Next.js. Cryptographic ES256 tokens, OIDC social SSO, and multi-tenant developer control plane.',
  icons: {
    icon: '/favicon.svg'
  }
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover'
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await getServerAuthUser();

  return (
    <html lang="en">
      <body className="min-h-screen bg-brand-surface text-brand-text-primary antialiased">
        <div className="app-bg" aria-hidden="true" />
        <AppShell initialUser={user}>{children}</AppShell>
      </body>
    </html>
  );
}
