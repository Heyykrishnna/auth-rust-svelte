'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { ApplicationWithEnvironmentsDto, WorkspaceSummary } from '$lib/api/types';
import { Button } from '$lib/components/Button';
import { workspaceHref, type WorkspaceView } from '$lib/control/navigation';
import { canMutateEnvironment } from '$lib/control/permissions';
import { useControlStore } from '$lib/stores/control';
import { AccountSecurityPanel } from './AccountSecurityPanel';
import {
  AccountMenu,
  ApplicationsNavGroup,
  ControlIcon,
  WorkspaceSwitcher
} from './ControlSidebarShell';
import { WorkspaceApplications } from './WorkspaceApplications';
import { WorkspaceSettings } from './WorkspaceSettings';
import { WorkspaceTeam } from './WorkspaceTeam';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger
} from '../ui/Sidebar';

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
  { view: 'applications', label: 'Applications', icon: 'overview' },
  { view: 'team', label: 'Team', icon: 'team' },
  { view: 'settings', label: 'Settings', icon: 'settings' }
  // { view: 'security', label: 'Account security', icon: 'security' }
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

  const canCreateApp = Boolean(workspace && canMutateEnvironment(workspace.role));

  return (
    <SidebarProvider>
      <Sidebar label="Workspace navigation">
        <SidebarHeader>
          <WorkspaceSwitcher
            workspace={workspace}
            workspaces={control.workspaces}
            onSelect={(id) => router.push(workspaceHref(id, view))}
            onCreateWorkspace={onCreateWorkspace}
          />
        </SidebarHeader>

        <SidebarContent label="Workspace">
          {workspace ? (
            <>
              <SidebarGroup>
                <SidebarGroupLabel>Workspace</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {LINKS.map((link) => (
                      <SidebarMenuItem key={link.view}>
                        <SidebarMenuButton
                          href={workspaceHref(workspace.id, link.view)}
                          isActive={view === link.view}
                        >
                          <ControlIcon name={link.icon} />
                          <span>{link.label}</span>
                        </SidebarMenuButton>
                        {link.view === 'applications' && apps.length > 0 ? (
                          <SidebarMenuBadge>{apps.length}</SidebarMenuBadge>
                        ) : null}
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
              <SidebarSeparator variant="dotted" />
            </>
          ) : null}

          <ApplicationsNavGroup
            workspaceId={workspace?.id}
            apps={apps}
            canCreate={canCreateApp}
            onCreateApplication={onCreateApplication}
          />
        </SidebarContent>

        {control.developer ? (
          <SidebarFooter>
            <SidebarSeparator />
            <AccountMenu
              developer={control.developer}
              workspaceId={workspace?.id}
              onSignOut={onSignOut}
              signingOut={signingOut}
            />
          </SidebarFooter>
        ) : null}
      </Sidebar>

      <SidebarInset>
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-brand-border bg-brand-surface-card px-4 sm:px-5">
          <SidebarTrigger className="-ml-1" />
          <span aria-hidden="true" className="h-4 w-px bg-brand-border" />
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbLink href={workspaceHref(workspace?.id)}>
                  {workspace?.name ?? 'Developer Console'}
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{TITLES[view]}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </header>

        <main className="grid min-h-0 w-full min-w-0 flex-1 grid-cols-1 content-start gap-4 overflow-y-auto overscroll-y-contain px-4 py-4 sm:gap-5 sm:px-5 sm:py-5">
          <div
            key={view}
            className="grid w-full min-w-0 grid-cols-1 gap-4 motion-safe:animate-[control-view-enter_220ms_var(--ease-disclosure)_both] sm:gap-5"
          >
            {view === 'security' ? (
              <AccountSecurityPanel />
            ) : workspace && control.developer ? (
              <div key={workspace.id} className="grid w-full min-w-0 grid-cols-1 gap-4 sm:gap-5">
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
      </SidebarInset>
    </SidebarProvider>
  );
}
