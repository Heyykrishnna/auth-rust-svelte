'use client';

import { usePathname } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import type { AuthUser } from '$lib/api/types';
import { initAuth, InitialAuthContext, syncServerUser } from '$lib/stores/auth';
import { Navbar } from './Navbar';
import { Toast } from './Toast';

export function AppShell({
  initialUser,
  children
}: {
  initialUser: AuthUser | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const isFullBleedRoute =
    pathname.startsWith('/control') ||
    pathname.startsWith('/portal') ||
    pathname === '/login' ||
    pathname === '/register';

  useEffect(() => {
    syncServerUser(initialUser);
    if (!isFullBleedRoute && pathname !== '/') void initAuth();
  }, [initialUser, isFullBleedRoute, pathname]);

  return (
    <InitialAuthContext.Provider value={initialUser}>
      {isFullBleedRoute ? (
        <div className="min-h-dvh w-full">{children}</div>
      ) : (
        <div className="relative z-10 flex min-h-dvh flex-col">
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
    </InitialAuthContext.Provider>
  );
}
