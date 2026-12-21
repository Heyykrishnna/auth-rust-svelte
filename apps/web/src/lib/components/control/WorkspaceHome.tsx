'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { ApplicationWithEnvironmentsDto, WorkspaceSummary } from '$lib/api/types';
import { Button } from '$lib/components/Button';
import { Dropdown } from '$lib/components/Dropdown';
import { SignetMark } from '$lib/components/SignetMark';
import { workspaceHref, type WorkspaceView } from '$lib/control/navigation';
import { getInitials } from '$lib/control/permissions';
import { useControlStore } from '$lib/stores/control';
import { AccountSecurityPanel } from './AccountSecurityPanel';
import { WorkspaceApplications } from './WorkspaceApplications';
import { WorkspaceAvatar } from './WorkspaceAvatar';
import { WorkspaceSettings } from './WorkspaceSettings';
import { WorkspaceTeam } from './WorkspaceTeam';

interface WorkspaceHomeProps {
  workspace?: WorkspaceSummary;
  view: WorkspaceView;
  apps: ApplicationWithEnvironmentsDto[];
  loadingApplications: boolean;
  applicationsError: string;
  missingWorkspace: boolean;
  unavailableApp: boolean;
  onRetryApplications: () => void;
  onCreateWorkspace: () => void;
  onCreateApplication: () => void;
  onWorkspaceUpdated: (workspace: WorkspaceSummary) => void;
  onSignOut: () => void;
  signingOut: boolean;
}

const LINKS = [
  {
    view: 'applications',
    label: 'Applications',
    icon: 'M104 48H56a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16V64a16 16 0 0 0-16-16zm96 0h-48a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16V64a16 16 0 0 0-16-16zm-96 96H56a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16v-48a16 16 0 0 0-16-16zm96 0h-48a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16v-48a16 16 0 0 0-16-16z'
  },
  {
    view: 'team',
    label: 'Team',
    icon: 'M168 112a40 40 0 1 0-40-40 40 40 0 0 0 40 40zm48 16h-11.8a55.8 55.8 0 0 1-72.4 0H120a48 48 0 0 0-48 48v8a8 8 0 0 0 8 8h176a8 8 0 0 0 8-8v-8a48 48 0 0 0-48-48zm-128-16a40 40 0 1 0-40-40 40 40 0 0 0 40 40zm24 64v-8a48 48 0 0 0-18.47-37.74 55.8 55.8 0 0 1-21.53 4.24H60a48 48 0 0 0-48 48v8a8 8 0 0 0 8 8h84a8 8 0 0 0 8-8z'
  },
  {
    view: 'settings',
    label: 'Settings',
    icon: 'M224 80h-40V64a8 8 0 0 0-16 0v48a8 8 0 0 0 16 0V96h40a8 8 0 0 0 0-16zm-80 8H32a8 8 0 0 0 0 16h112a8 8 0 0 0 0-16zm80 80h-88a8 8 0 0 0 0 16h88a8 8 0 0 0 0-16zm-112-24a8 8 0 0 0-8 8v16H32a8 8 0 0 0 0 16h72v16a8 8 0 0 0 16 0v-48a8 8 0 0 0-8-8z'
  },
  {
    view: 'security',
    label: 'Account Security',
    icon: 'M208 40H48a16 16 0 0 0-16 16v56c0 68.66 43.15 111.41 92.42 126.78a12 12 0 0 0 7.16 0C180.85 223.41 224 180.66 224 112V56a16 16 0 0 0-16-16z'
  }
] as const;

const TITLES: Record<WorkspaceView, string> = {
  applications: 'Applications',
  team: 'Team',
  settings: 'Settings',
  security: 'Account security'
};

export function WorkspaceHome({
  workspace,
  view,
  apps,
  loadingApplications,
  applicationsError,
  missingWorkspace,
  unavailableApp,
  onRetryApplications,
  onCreateWorkspace,
  onCreateApplication,
  onWorkspaceUpdated,
  onSignOut,
  signingOut
}: WorkspaceHomeProps) {
  const router = useRouter();
  const control = useControlStore();

  useEffect(() => {
    document.title = `${TITLES[view]} · ${workspace?.name ?? 'Workspace'} · Signet`;
  }, [view, workspace?.name]);

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-brand-surface text-brand-text-primary lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="flex min-w-0 flex-col gap-5 border-b border-brand-border bg-brand-surface p-4 lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-b-0">
        <div className="flex min-w-0 items-center justify-between gap-3 px-[0.35rem]">
          <Link
            href={workspaceHref(workspace?.id)}
            className="inline-flex items-center gap-[0.55rem] rounded font-display text-2xl font-semibold tracking-tight text-white no-underline focus-visible:outline-2 focus-visible:outline-brand-lime"
            aria-label="Signet workspace applications"
          >
            <SignetMark size={20} className="shrink-0 text-white" />
            <span>Signet</span>
          </Link>
          {control.developer ? (
            <div className="lg:hidden">
              <Button variant="secondary" size="sm" loading={signingOut} onClick={onSignOut}>
                Sign out
              </Button>
            </div>
          ) : null}
        </div>

        <div className="grid min-w-0 gap-1.5">
          <span className="font-mono text-[11px] tracking-widest text-brand-text-muted uppercase">
            Workspace
          </span>
          <div className="flex min-w-0 items-center gap-2">
            <Dropdown
              label="Workspace selector"
              options={control.workspaces.map(({ id, name }) => ({
                value: id,
                label: name
              }))}
              value={workspace?.id ?? ''}
              placeholder="Select workspace"
              className="min-w-0 flex-1"
              onChange={(id) => {
                router.push(workspaceHref(id, view));
              }}
            />
            <button
              type="button"
              className="inline-grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg border-0 bg-transparent p-0 text-xl leading-none font-light text-brand-text-secondary transition-colors hover:bg-brand-surface-raised hover:text-white focus-visible:outline-2 focus-visible:outline-action-focus"
              aria-label="Create workspace"
              title="Create workspace"
              onClick={onCreateWorkspace}
            >
              <span className="text-xl leading-none font-light" aria-hidden="true">
                +
              </span>
            </button>
          </div>
        </div>

        {workspace ? (
          <nav
            className="flex min-w-0 flex-wrap gap-1 border-t border-brand-border py-2 lg:grid lg:py-4"
            aria-label="Workspace navigation"
          >
            {LINKS.map((link) => (
              <Link
                key={link.view}
                href={workspaceHref(workspace.id, link.view)}
                aria-current={view === link.view ? 'page' : undefined}
                className="inline-flex min-w-0 items-center gap-2 rounded-lg border border-transparent px-2.5 py-2 text-sm font-medium text-brand-text-secondary no-underline transition-colors duration-200 ease-out hover:bg-brand-surface-raised hover:text-brand-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-lime aria-[current=page]:border-brand-border-hover aria-[current=page]:bg-brand-surface-alt aria-[current=page]:text-white sm:gap-2.5 sm:px-3"
              >
                <svg
                  className="size-4 shrink-0"
                  viewBox="0 0 256 256"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d={link.icon} />
                </svg>
                {link.label}
              </Link>
            ))}
          </nav>
        ) : null}

        {control.developer ? (
          <div className="mt-auto hidden min-w-0 gap-3 border-t border-brand-border pt-4 lg:grid">
            <Link
              href={workspaceHref(workspace?.id, 'security')}
              aria-current={view === 'security' ? 'page' : undefined}
              className="flex min-w-0 items-center gap-2.5 rounded-md text-brand-text-primary no-underline hover:text-brand-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-lime"
            >
              <span
                className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-surface-alt text-xs font-semibold"
                aria-hidden="true"
              >
                {getInitials(control.developer.display_name, control.developer.email)}
              </span>
              <span className="grid min-w-0">
                <span className="truncate text-sm font-medium">
                  {control.developer.display_name || 'Developer account'}
                </span>
                <span className="text-xs text-brand-text-secondary">Account security</span>
              </span>
            </Link>
            <Button variant="secondary" size="sm" loading={signingOut} onClick={onSignOut} full>
              Sign out
            </Button>
          </div>
        ) : null}
      </aside>

      <div className="min-w-0 bg-brand-surface-input lg:my-2 lg:me-2 lg:rounded-2xl lg:border lg:border-brand-border">
        <header className="border-b border-brand-border">
          <div className="flex min-h-16 w-full items-center justify-between gap-3 px-4 text-sm sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              {workspace ? (
                <WorkspaceAvatar workspace={workspace} className="size-7 rounded-md text-[10px]" />
              ) : null}
              <span className="min-w-0 truncate font-medium">
                {workspace?.name ?? 'Developer Console'}
              </span>
            </div>
            {workspace ? (
              <span className="shrink-0 text-xs text-brand-text-secondary capitalize">
                {workspace.role}
              </span>
            ) : null}
            {control.developer ? (
              <Link
                href={workspaceHref(workspace?.id, 'security')}
                className="shrink-0 rounded text-xs text-brand-text-secondary no-underline hover:text-brand-lime focus-visible:outline-2 focus-visible:outline-brand-lime lg:hidden"
              >
                Account security
              </Link>
            ) : null}
          </div>
        </header>

        <main className="grid w-full gap-5 px-4 py-6 sm:gap-6 sm:px-6 sm:py-9 lg:px-8">
          <div key={view} className="grid w-full gap-5 sm:gap-6">
            {view === 'security' ? (
              <AccountSecurityPanel />
            ) : workspace && control.developer ? (
              <div key={workspace.id} className="grid w-full gap-5 sm:gap-6">
                {view === 'team' ? (
                  <WorkspaceTeam
                    workspace={workspace}
                    currentDeveloperId={control.developer.id}
                    onWorkspaceUpdated={onWorkspaceUpdated}
                  />
                ) : view === 'settings' ? (
                  <WorkspaceSettings workspace={workspace} onUpdated={onWorkspaceUpdated} />
                ) : (
                  <WorkspaceApplications
                    workspace={workspace}
                    apps={apps}
                    loading={loadingApplications}
                    error={applicationsError}
                    unavailableApp={unavailableApp}
                    onRetry={onRetryApplications}
                    onCreate={onCreateApplication}
                  />
                )}
              </div>
            ) : (
              <div className="grid justify-items-start gap-3 task-surface p-6 sm:p-8">
                <h1 className="font-display text-2xl font-bold">
                  {missingWorkspace ? 'Workspace unavailable' : 'Create a workspace'}
                </h1>
                <p className="text-sm text-brand-text-secondary">
                  {missingWorkspace
                    ? 'Select a workspace you have access to.'
                    : 'A workspace brings your applications and team together.'}
                </p>
                {missingWorkspace && control.workspaces.length > 0 ? (
                  <Button href="/control">Go to my workspace</Button>
                ) : (
                  <Button onClick={onCreateWorkspace}>Create workspace</Button>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
