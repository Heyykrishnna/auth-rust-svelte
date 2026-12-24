'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Button } from '$lib/components/Button';
import { CopyButton } from '$lib/components/CopyButton';
import { Modal } from '$lib/components/Modal';
import { addToast } from '$lib/components/Toast';
import { workspaceAuthHref } from '$lib/control/navigation';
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
  const isLoginRoute = pathname.startsWith('/control/login');

  if (isLoginRoute) return children;
  return (
    <div
      data-control-theme=""
      className="min-h-dvh bg-brand-surface font-sans text-brand-text-primary scheme-light"
    >
      <WorkspaceSession>{children}</WorkspaceSession>
    </div>
  );
}

function WorkspaceSession({ children }: { children: ReactNode }) {
  const router = useRouter();
  const controlState = useControlStore();
  const [attempt, setAttempt] = useState(0);
  const [initializing, setInitializing] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    async function run() {
      try {
        const developer = await controlApi.me();
        if (!active) return;
        const workspaces = await controlApi.listWorkspaces();
        if (!active) return;
        setDeveloper(developer);
        setWorkspaces(workspaces);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          setDeveloper(null);
          router.replace(
            workspaceAuthHref('signin', window.location.pathname + window.location.search)
          );
          return;
        }
        setLoadError(err instanceof Error ? err.message : 'Could not load your workspaces.');
      }
      setInitializing(false);
    }
    void run();
    return () => {
      active = false;
    };
  }, [attempt, router]);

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
      {initializing ? (
        <div className="grid min-h-dvh place-items-center bg-brand-surface text-sm text-brand-text-secondary">
          <span role="status" className="flex items-center gap-3">
            <span aria-hidden="true" className="spinner" />
            Loading your workspaces…
          </span>
        </div>
      ) : loadError ? (
        <div className="grid min-h-dvh content-center justify-items-center gap-4 bg-brand-surface p-6 text-brand-text-primary">
          <p role="alert">{loadError}</p>
          <Button
            onClick={() => {
              setLoadError('');
              setInitializing(true);
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : (
        children
      )}

      <div>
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

              <div className="flex flex-col gap-1.5 rounded-lg border border-brand-warning-border bg-[#0b0c0e] p-3.5">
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
