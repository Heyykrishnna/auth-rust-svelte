'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Button } from '$lib/components/Button';
import { CopyButton } from '$lib/components/CopyButton';
import { Modal } from '$lib/components/Modal';
import { addToast } from '$lib/components/Toast';
import { controlApi } from '$lib/api/control';
import { ApiError } from '$lib/api/client';
import {
  dismissOneTimeSecret,
  setDeveloper,
  setWorkspaces,
  useControlStore
} from '$lib/stores/control';

export default function ControlLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const controlState = useControlStore();
  const isLoginRoute = pathname.startsWith('/control/login');

  const [initializing, setInitializing] = useState(!isLoginRoute);
  const [loadError, setLoadError] = useState('');

  const hydrateControlPlane = useCallback(async () => {
    setInitializing(true);
    setLoadError('');
    try {
      const [developer, workspaces] = await Promise.all([
        controlApi.me(),
        controlApi.listWorkspaces()
      ]);
      setDeveloper(developer);
      setWorkspaces(workspaces);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setDeveloper(null);
        const search = typeof window !== 'undefined' ? window.location.search : '';
        const returnTo = `${pathname}${search}`;
        router.replace(`/control/login?${new URLSearchParams({ returnTo })}`);
      } else {
        setLoadError(err instanceof Error ? err.message : 'Could not load your workspaces.');
      }
    } finally {
      setInitializing(false);
    }
  }, [pathname, router]);

  useEffect(() => {
    if (isLoginRoute) return;
    let active = true;

    async function run() {
      setInitializing(true);
      setLoadError('');
      try {
        const [developer, workspaces] = await Promise.all([
          controlApi.me(),
          controlApi.listWorkspaces()
        ]);
        if (!active) return;
        setDeveloper(developer);
        setWorkspaces(workspaces);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          setDeveloper(null);
          const search = typeof window !== 'undefined' ? window.location.search : '';
          const returnTo = `${pathname}${search}`;
          router.replace(`/control/login?${new URLSearchParams({ returnTo })}`);
        } else {
          setLoadError(err instanceof Error ? err.message : 'Could not load your workspaces.');
        }
      } finally {
        if (active) setInitializing(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [isLoginRoute, pathname, router]);

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      addToast(`${label} copied to clipboard`, 'success');
    } catch {
      addToast('Copy failed — please select and copy manually', 'warning');
    }
  }

  return (
    <>
      {isLoginRoute ? (
        <div className="workspace-theme">{children}</div>
      ) : initializing ? (
        <div className="flex min-h-screen items-center justify-center bg-[#0b0c0e] text-sm text-zinc-400">
          <span role="status">Loading your workspaces…</span>
        </div>
      ) : loadError ? (
        <div className="workspace-theme grid min-h-dvh content-center justify-items-center gap-4 bg-brand-surface p-6 text-brand-text-primary">
          <p role="alert">{loadError}</p>
          <Button onClick={() => void hydrateControlPlane()}>Try again</Button>
        </div>
      ) : (
        children
      )}

      <div className="workspace-theme">
        <Modal
          open={controlState.revealedSecret !== null}
          title={controlState.revealedSecret?.title ?? 'One-Time Secret Key'}
          description="Copy and store this secret now. For security, it will never be displayed again after closing this dialog."
          confirmText="I Have Saved This Secret"
          cancelText="Close"
          onConfirm={dismissOneTimeSecret}
          onCancel={dismissOneTimeSecret}
        >
          {controlState.revealedSecret && (
            <div className="mt-4 flex flex-col gap-3.5">
              {controlState.revealedSecret.publishableKey && (
                <div className="flex flex-col gap-1.5 rounded-lg border border-[#23262e] bg-[#0b0c0e] p-3.5">
                  <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                    Publishable Key
                  </span>
                  <div className="flex items-center justify-between gap-2.5">
                    <code className="font-mono text-xs break-all text-white">
                      {controlState.revealedSecret.publishableKey}
                    </code>
                    <CopyButton
                      label="Copy publishable key"
                      onClick={() =>
                        void copyText(
                          controlState.revealedSecret?.publishableKey ?? '',
                          'Publishable key'
                        )
                      }
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-1.5 rounded-lg border border-[#4b3d18] bg-[#0b0c0e] p-3.5">
                <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                  Secret Value (Shown Once)
                </span>
                <div className="flex items-center justify-between gap-2.5">
                  <code className="font-mono text-xs break-all text-white">
                    {controlState.revealedSecret.secretKey}
                  </code>
                  <CopyButton
                    label="Copy secret value"
                    onClick={() =>
                      void copyText(controlState.revealedSecret?.secretKey ?? '', 'Secret value')
                    }
                  />
                </div>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </>
  );
}
