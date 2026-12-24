'use client';

import { Button } from '../Button';
import { PanelError, PanelLoading } from './PanelLoading';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { workspaceHref } from '$lib/control/navigation';
import { SectionHeader } from '$lib/components/control/SectionHeader';
import { OverviewPanel } from '$lib/components/control/OverviewPanel';
import { AnalyticsPanel } from '$lib/components/control/AnalyticsPanel';
import { AuthConfigPanel } from '$lib/components/control/AuthConfigPanel';
import { UsersDirectoryPanel } from '$lib/components/control/UsersDirectoryPanel';
import { OrganizationsPanel } from '$lib/components/control/OrganizationsPanel';
import { RolesPermissionsPanel } from '$lib/components/control/RolesPermissionsPanel';
import { WebhooksPanel } from '$lib/components/control/WebhooksPanel';
import { KeysDomainsPanel } from '$lib/components/control/KeysDomainsPanel';
import { AuditLogsPanel } from '$lib/components/control/AuditLogsPanel';
import { AccountSecurityPanel } from '$lib/components/control/AccountSecurityPanel';
import { DeleteApplicationModal } from '$lib/components/control/DeleteApplicationModal';
import { EnvironmentSlider } from '$lib/components/control/EnvironmentSlider';
import { AccountMenu, ControlIcon, WorkspaceSwitcher } from './ControlSidebarShell';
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
import { controlApi } from '$lib/api/control';
import type {
  ApplicationDomainDto,
  CredentialSummaryDto,
  EnvironmentOverviewDto,
  OAuthProviderConfigDto
} from '$lib/api/types';
import {
  canDeleteApplication,
  canEditEnvironmentSettings,
  canMutateEnvironment
} from '$lib/control/permissions';
import { selectEnvironmentKind, useControlStore } from '$lib/stores/control';

type SectionId =
  | 'overview'
  | 'analytics'
  | 'auth'
  | 'keys'
  | 'users'
  | 'organizations'
  | 'roles'
  | 'webhooks'
  | 'audit'
  | 'security';

const sectionTitles: Record<SectionId, string> = {
  overview: 'Overview',
  analytics: 'Analytics',
  auth: 'Authentication & SSO',
  keys: 'API Keys & Domains',
  users: 'Users & Sessions',
  organizations: 'Organizations',
  roles: 'Roles & Permissions',
  webhooks: 'Webhooks & Sync',
  audit: 'Audit Logs',
  security: 'Account Security'
};

interface ApplicationConsoleProps {
  onCreateWorkspace?: () => void;
  onCreateApplication?: () => void;
  onSignOut: () => void;
  signingOut: boolean;
  onRefreshApplications: () => Promise<void>;
}

export function ApplicationConsole({
  onCreateWorkspace,
  onSignOut,
  signingOut,
  onRefreshApplications
}: ApplicationConsoleProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const controlState = useControlStore();

  const appId = controlState.activeApplication?.application.id;
  const environmentKind = controlState.selectedEnvKind;

  const [overview, setOverview] = useState<EnvironmentOverviewDto | null>(null);
  const [providers, setProviders] = useState<OAuthProviderConfigDto[]>([]);
  const [credentials, setCredentials] = useState<CredentialSummaryDto[]>([]);
  const [domains, setDomains] = useState<ApplicationDomainDto[]>([]);
  const [loadingEnv, setLoadingEnv] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const activeRole = controlState.activeWorkspace?.role ?? 'viewer';
  const allowMutate = canMutateEnvironment(activeRole);
  const allowPolicyEdit = canEditEnvironmentSettings(activeRole);
  const allowDeleteApp = canDeleteApplication(activeRole);

  const requestedSection = searchParams.get('section');
  const activeSection: SectionId =
    (Object.keys(sectionTitles) as SectionId[]).find((section) => section === requestedSection) ??
    'overview';

  const environmentRequestRef = useRef(0);

  const fetchEnvironment = useCallback(async () => {
    const request = ++environmentRequestRef.current;
    if (!appId) return;
    return Promise.all([
      controlApi.getOverview(appId, environmentKind),
      controlApi.listOAuthProviders(appId, environmentKind),
      controlApi.listCredentials(appId, environmentKind),
      controlApi.listDomains(appId, environmentKind)
    ])
      .then(([ov, prov, creds, doms]) => {
        if (request !== environmentRequestRef.current) return;
        setLoadError('');
        setOverview(ov);
        setProviders(prov);
        setCredentials(creds);
        setDomains(doms);
      })
      .catch((err: unknown) => {
        if (request !== environmentRequestRef.current) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load environment state');
      })
      .finally(() => {
        if (request === environmentRequestRef.current) setLoadingEnv(false);
      });
  }, [appId, environmentKind]);

  useEffect(() => {
    void fetchEnvironment();
    return () => {
      environmentRequestRef.current += 1;
    };
  }, [fetchEnvironment]);

  async function loadActiveEnvironmentData() {
    setLoadingEnv(true);
    setLoadError('');
    await fetchEnvironment();
  }

  useEffect(() => {
    document.title = `${sectionTitles[activeSection]} — Signet Control Plane`;
  }, [activeSection]);

  async function refreshWorkspaceApplications() {
    await onRefreshApplications();
    await loadActiveEnvironmentData();
  }

  async function handleAppDeleted() {
    await onRefreshApplications();
    router.push(workspaceHref(controlState.activeWorkspace?.id));
  }

  function selectNav(section: SectionId) {
    router.push(workspaceHref(controlState.activeWorkspace?.id, 'applications', appId, section));
  }

  return (
    <SidebarProvider>
      <Sidebar label="Control Plane navigation">
        <SidebarHeader>
          <WorkspaceSwitcher
            workspace={controlState.activeWorkspace ?? undefined}
            workspaces={controlState.workspaces}
            onSelect={(workspaceId) => router.push(workspaceHref(workspaceId))}
            onCreateWorkspace={onCreateWorkspace}
          />
          <EnvironmentSlider
            value={controlState.selectedEnvKind}
            onChange={selectEnvironmentKind}
          />
        </SidebarHeader>

        <SidebarContent label="Control Plane">
          <SidebarGroup>
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === 'overview'}
                    onClick={() => selectNav('overview')}
                  >
                    <ControlIcon name="overview" />
                    <span>Overview</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === 'analytics'}
                    onClick={() => selectNav('analytics')}
                  >
                    <ControlIcon name="analytics" />
                    <span>Analytics</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === 'auth'}
                    onClick={() => selectNav('auth')}
                  >
                    <ControlIcon name="lock" />
                    <span>Auth &amp; SSO</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === 'keys'}
                    onClick={() => selectNav('keys')}
                  >
                    <ControlIcon name="key" />
                    <span>Keys &amp; Domains</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarSeparator variant="dotted" />

          <SidebarGroup>
            <SidebarGroupLabel>Directory</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === 'users'}
                    onClick={() => selectNav('users')}
                  >
                    <ControlIcon name="users" />
                    <span>Users</span>
                  </SidebarMenuButton>
                  {overview && overview.total_users > 0 ? (
                    <SidebarMenuBadge>{overview.total_users}</SidebarMenuBadge>
                  ) : null}
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === 'organizations'}
                    onClick={() => selectNav('organizations')}
                  >
                    <ControlIcon name="org" />
                    <span>Organizations</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === 'webhooks'}
                    onClick={() => selectNav('webhooks')}
                  >
                    <ControlIcon name="webhook" />
                    <span>Webhooks &amp; Sync</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarSeparator variant="dotted" />

          <SidebarGroup>
            <SidebarGroupLabel>Security</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === 'roles'}
                    onClick={() => selectNav('roles')}
                  >
                    <ControlIcon name="shield" />
                    <span>Roles &amp; Permissions</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === 'audit'}
                    onClick={() => selectNav('audit')}
                  >
                    <ControlIcon name="audit" />
                    <span>Audit Logs</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={activeSection === 'security'}
                    onClick={() => selectNav('security')}
                  >
                    <ControlIcon name="security" />
                    <span>Account Security</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        {controlState.developer || (allowDeleteApp && controlState.activeApplication) ? (
          <SidebarFooter>
            {allowDeleteApp && controlState.activeApplication ? (
              <Button variant="danger" size="sm" full onClick={() => setDeleteModalOpen(true)}>
                Delete Application
              </Button>
            ) : null}
            {allowDeleteApp && controlState.activeApplication && controlState.developer ? (
              <SidebarSeparator />
            ) : null}
            {controlState.developer ? (
              <AccountMenu
                developer={controlState.developer}
                workspaceId={controlState.activeWorkspace?.id}
                onNavigateSecurity={() => selectNav('security')}
                onSignOut={onSignOut}
                signingOut={signingOut}
              />
            ) : null}
          </SidebarFooter>
        ) : null}
      </Sidebar>

      <SidebarInset>
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-brand-border bg-brand-surface-card px-4 sm:px-5">
          <SidebarTrigger className="-ml-1" />
          <span aria-hidden="true" className="h-4 w-px bg-brand-border" />
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem className="hidden min-w-0 sm:inline-flex">
                <BreadcrumbLink href={workspaceHref(controlState.activeWorkspace?.id)}>
                  {controlState.activeWorkspace?.name ?? 'Workspace'}
                </BreadcrumbLink>
              </BreadcrumbItem>
              {controlState.activeApplication ? (
                <>
                  <BreadcrumbSeparator className="hidden sm:inline-flex" />
                  <BreadcrumbItem className="hidden min-w-0 md:inline-flex">
                    <BreadcrumbLink
                      href={workspaceHref(
                        controlState.activeWorkspace?.id,
                        'applications',
                        controlState.activeApplication.application.id
                      )}
                    >
                      {controlState.activeApplication.application.name}
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                </>
              ) : null}
              <BreadcrumbSeparator className="hidden md:inline-flex" />
              <BreadcrumbItem>
                <BreadcrumbPage>{sectionTitles[activeSection]}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </header>

        <main className="grid min-h-0 w-full min-w-0 flex-1 grid-cols-1 content-start gap-4 overflow-y-auto overscroll-y-contain px-4 py-4 sm:gap-5 sm:px-5 sm:py-5">
          {!allowMutate && (
            <div
              className="rounded-lg border border-brand-warning-border bg-brand-warning-soft px-4 py-2.5 text-xs text-brand-warning-text"
              role="status"
            >
              Read-only access: your workspace role is <strong>{activeRole}</strong>. Contact a
              workspace admin to perform mutations.
            </div>
          )}

          <div
            key={activeSection + controlState.selectedEnvKind}
            className="grid w-full min-w-0 grid-cols-1 gap-4 motion-safe:animate-[control-view-enter_220ms_var(--ease-disclosure)_both] sm:gap-5"
          >
            {!controlState.activeApplication || !controlState.activeEnvironment ? (
              <SectionHeader
                title={sectionTitles[activeSection]}
                description="This application has no available environments."
              />
            ) : loadError && ['overview', 'auth', 'keys'].includes(activeSection) ? (
              <PanelError message={loadError} onRetry={() => void loadActiveEnvironmentData()} />
            ) : loadingEnv &&
              !overview &&
              (activeSection === 'auth' || activeSection === 'keys') ? (
              <PanelLoading label={'Loading ' + sectionTitles[activeSection]} />
            ) : activeSection === 'overview' ? (
              <OverviewPanel
                overview={overview}
                loading={loadingEnv}
                appName={controlState.activeApplication.application.name}
                appSlug={controlState.activeApplication.application.slug}
                environmentKind={controlState.selectedEnvKind}
                onRefresh={() => void loadActiveEnvironmentData()}
              />
            ) : activeSection === 'analytics' ? (
              <AnalyticsPanel
                appId={controlState.activeApplication.application.id}
                envKind={controlState.selectedEnvKind}
                canMutate={allowMutate}
                onNavigate={(target) => selectNav(target)}
              />
            ) : activeSection === 'auth' ? (
              <AuthConfigPanel
                appId={controlState.activeApplication.application.id}
                appName={controlState.activeApplication.application.name}
                envKind={controlState.selectedEnvKind}
                environment={controlState.activeEnvironment}
                providers={providers}
                canEditPolicies={allowPolicyEdit}
                canEditProviders={allowMutate}
                onSaved={refreshWorkspaceApplications}
              />
            ) : activeSection === 'users' ? (
              <UsersDirectoryPanel
                appId={controlState.activeApplication.application.id}
                envKind={controlState.selectedEnvKind}
                canMutate={allowMutate}
              />
            ) : activeSection === 'organizations' ? (
              <OrganizationsPanel
                appId={controlState.activeApplication.application.id}
                envKind={controlState.selectedEnvKind}
                canMutate={allowMutate}
              />
            ) : activeSection === 'roles' ? (
              <RolesPermissionsPanel
                appId={controlState.activeApplication.application.id}
                envKind={controlState.selectedEnvKind}
                canMutate={allowMutate}
              />
            ) : activeSection === 'webhooks' ? (
              <WebhooksPanel
                appId={controlState.activeApplication.application.id}
                envKind={controlState.selectedEnvKind}
                canMutate={allowMutate}
              />
            ) : activeSection === 'keys' ? (
              <KeysDomainsPanel
                appId={controlState.activeApplication.application.id}
                appName={controlState.activeApplication.application.name}
                envKind={controlState.selectedEnvKind}
                credentials={credentials}
                domains={domains}
                canMutate={allowMutate}
                canDeleteApp={allowDeleteApp}
                onReload={loadActiveEnvironmentData}
                onAppDeleted={handleAppDeleted}
              />
            ) : activeSection === 'audit' ? (
              <AuditLogsPanel
                appId={controlState.activeApplication.application.id}
                envKind={controlState.selectedEnvKind}
              />
            ) : (
              <AccountSecurityPanel />
            )}
          </div>
        </main>
      </SidebarInset>

      {allowDeleteApp && controlState.activeApplication ? (
        <DeleteApplicationModal
          open={deleteModalOpen}
          appId={controlState.activeApplication.application.id}
          appName={controlState.activeApplication.application.name}
          onDeleted={handleAppDeleted}
          onClose={() => setDeleteModalOpen(false)}
        />
      ) : null}
    </SidebarProvider>
  );
}
