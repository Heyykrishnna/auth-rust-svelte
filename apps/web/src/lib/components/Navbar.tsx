'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatUserDisplayName, getUserInitials, isAdmin } from '$lib/auth/session';
import { logout, useAuthStore } from '$lib/stores/auth';
import type { AuthUser } from '$lib/api/types';
import { Badge } from './Badge';
import { Button } from './Button';
import { SignetLogo } from './SignetLogo';
import { addToast } from './Toast';

export function Navbar({ initialUser }: { initialUser?: AuthUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuthStore();
  const [loggingOut, setLoggingOut] = useState(false);

  const effectiveUser = auth.initialized ? auth.user : (initialUser ?? null);
  const authenticated = effectiveUser !== null;
  const adminUser = isAdmin(effectiveUser);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      addToast('Signed out successfully', 'info');
      router.push('/login');
    } finally {
      setLoggingOut(false);
    }
  }

  function isActive(path: string): boolean {
    return pathname === path || pathname.startsWith(`${path}/`);
  }

  function linkClass(active: boolean) {
    return `text-sm font-medium px-3 py-1.5 rounded-md transition-colors border no-underline ${
      active
        ? 'text-brand-text-primary bg-brand-surface-raised border-brand-border-hover'
        : 'text-brand-text-muted hover:text-brand-text-primary hover:bg-brand-surface-raised border-transparent'
    }`;
  }

  return (
    <header className="sticky top-0 z-50 border-b border-brand-border bg-brand-surface/95 backdrop-blur-md">
      <div className="mx-auto flex h-15 max-w-7xl items-center justify-between px-6">
        <Link
          href={authenticated ? '/dashboard' : '/'}
          className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-brand-text-primary no-underline"
          aria-label="Signet home"
        >
          <SignetLogo variant="light" height={24} />
        </Link>

        <nav className="flex items-center gap-1.5" aria-label="Main Navigation">
          {authenticated ? (
            <>
              <Link href="/dashboard" className={linkClass(isActive('/dashboard'))}>
                Dashboard
              </Link>
              <Link href="/settings" className={linkClass(isActive('/settings'))}>
                Settings
              </Link>
              <Link href="/control" className={linkClass(isActive('/control'))}>
                Control Plane
              </Link>
              {adminUser ? (
                <Link href="/admin" className={linkClass(isActive('/admin'))}>
                  Admin
                </Link>
              ) : null}
            </>
          ) : (
            <>
              <Link href="/" className={linkClass(pathname === '/')}>
                Overview
              </Link>
              <Link href="/control" className={linkClass(isActive('/control'))}>
                Control Plane
              </Link>
              <Link href="/login" className={linkClass(isActive('/login'))}>
                Sign In
              </Link>
              <Link href="/register" className={linkClass(isActive('/register'))}>
                Create Account
              </Link>
            </>
          )}
        </nav>

        <div className="flex items-center gap-3">
          {authenticated && effectiveUser ? (
            <>
              <div className="flex items-center gap-2.5 rounded-full border border-brand-border bg-brand-surface-card py-1 pr-2.5 pl-1">
                <div
                  className="flex size-7 items-center justify-center rounded-full bg-brand-lime font-heading text-xs font-bold text-brand-lime-ink select-none"
                  title={effectiveUser.email}
                >
                  {getUserInitials(effectiveUser)}
                </div>
                <div className="hidden items-center gap-2 md:flex">
                  <span className="max-w-35 truncate text-xs font-medium text-brand-text-primary">
                    {formatUserDisplayName(effectiveUser)}
                  </span>
                  <Badge variant="neutral" size="sm">
                    {adminUser ? 'Admin' : 'User'}
                  </Badge>
                </div>
              </div>

              <Button
                variant="danger"
                size="sm"
                onClick={() => void handleLogout()}
                loading={loggingOut}
                disabled={loggingOut}
              >
                Sign Out
              </Button>
            </>
          ) : (
            <Button size="sm" href="/control/login">
              Console
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
