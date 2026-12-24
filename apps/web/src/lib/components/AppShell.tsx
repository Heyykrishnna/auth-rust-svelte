'use client';

import { usePathname } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import type { AuthUser, DeveloperProfile } from '$lib/api/types';
import { initAuth, InitialAuthContext, syncServerUser } from '$lib/stores/auth';
import { InitialDeveloperContext, syncServerDeveloper } from '$lib/stores/control';
import { Navbar } from './Navbar';
import { Toast } from './Toast';

export function AppShell({
  initialUser,
  initialDeveloper = null,
  children
}: {
  initialUser: AuthUser | null;
  initialDeveloper?: DeveloperProfile | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const isLandingRoute = pathname === '/';
  const isFullBleedRoute =
    isLandingRoute ||
    pathname.startsWith('/control') ||
    pathname.startsWith('/portal') ||
    pathname === '/login' ||
    pathname === '/register';

  useEffect(() => {
    syncServerUser(initialUser);
    if (!isFullBleedRoute) void initAuth();
  }, [initialUser, isFullBleedRoute]);

  useEffect(() => {
    syncServerDeveloper(initialDeveloper);
  }, [initialDeveloper]);

  return (
    <InitialAuthContext.Provider value={initialUser}>
      <InitialDeveloperContext.Provider value={initialDeveloper}>
        {isLandingRoute ? (
          <div className="min-h-dvh w-full bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-zinc-900 scheme-light">
            {children}
          </div>
        ) : isFullBleedRoute ? (
          <div className="min-h-dvh w-full bg-brand-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-brand-text-primary">
            {children}
          </div>
        ) : (
          <div className="relative z-10 flex min-h-dvh flex-col bg-brand-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-brand-text-primary">
            <Navbar initialUser={initialUser} />
            <main className="flex flex-1 flex-col">{children}</main>
            <footer className="border-t border-brand-border bg-brand-surface px-6 py-5 text-center text-xs text-brand-text-subtle">
              <div className="mx-auto max-w-7xl">
                <p className="m-0 text-brand-text-subtle">
                  Signet — Authentication infrastructure for every application.
                </p>
              </div>
            </footer>
          </div>
        )}
        <Toast monochrome={pathname.startsWith('/control')} />
      </InitialDeveloperContext.Provider>
    </InitialAuthContext.Provider>
  );
}
