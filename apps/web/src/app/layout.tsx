import '@fontsource-variable/inter';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '$lib/components/AppShell';
import { getServerDeveloper } from '$lib/auth/control-server';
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
  themeColor: '#0c0c0e',
  viewportFit: 'cover'
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [user, developer] = await Promise.all([getServerAuthUser(), getServerDeveloper()]);

  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        <AppShell initialUser={user} initialDeveloper={developer}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
