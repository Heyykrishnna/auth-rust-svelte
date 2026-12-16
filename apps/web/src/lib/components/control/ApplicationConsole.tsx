'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Dropdown } from '$lib/components/Dropdown';
import { workspaceHref } from '$lib/control/navigation';
import { SignetMark } from '$lib/components/SignetMark';
import { addToast } from '$lib/components/Toast';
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
  canMutateEnvironment,
  getInitials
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
  onCreateApplication: () => void;
  onSignOut: () => void;
  onRefreshApplications: () => Promise<void>;
}

export function ApplicationConsole({
  onCreateApplication,
  onSignOut,
  onRefreshApplications
}: ApplicationConsoleProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const controlState = useControlStore();

  const appId = controlState.activeApplication?.application.id;
  const environmentKind = controlState.selectedEnvKind;
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileCloseButtonRef = useRef<HTMLButtonElement | null>(null);

  const [overview, setOverview] = useState<EnvironmentOverviewDto | null>(null);
  const [providers, setProviders] = useState<OAuthProviderConfigDto[]>([]);
  const [credentials, setCredentials] = useState<CredentialSummaryDto[]>([]);
  const [domains, setDomains] = useState<ApplicationDomainDto[]>([]);
  const [loadingEnv, setLoadingEnv] = useState(false);

  const activeRole = controlState.activeWorkspace?.role ?? 'viewer';
  const allowMutate = canMutateEnvironment(activeRole);
  const allowPolicyEdit = canEditEnvironmentSettings(activeRole);
  const allowDeleteApp = canDeleteApplication(activeRole);

  const requestedSection = searchParams.get('section');
  const activeSection: SectionId =
    (Object.keys(sectionTitles) as SectionId[]).find((section) => section === requestedSection) ??
    'overview';

  const environmentRequestRef = useRef(0);

  const loadActiveEnvironmentData = useCallback(async () => {
    const request = ++environmentRequestRef.current;
    if (!appId) {
      setOverview(null);
      setProviders([]);
      setCredentials([]);
      setDomains([]);
      return;
    }
    setLoadingEnv(true);
    try {
      const [ov, prov, creds, doms] = await Promise.all([
        controlApi.getOverview(appId, environmentKind),
        controlApi.listOAuthProviders(appId, environmentKind),
        controlApi.listCredentials(appId, environmentKind),
        controlApi.listDomains(appId, environmentKind)
      ]);
      if (request !== environmentRequestRef.current) return;
      setOverview(ov);
      setProviders(prov);
      setCredentials(creds);
      setDomains(doms);
    } catch (err) {
      if (request !== environmentRequestRef.current) return;
      addToast(err instanceof Error ? err.message : 'Failed to load environment state', 'error');
    } finally {
      if (request === environmentRequestRef.current) setLoadingEnv(false);
    }
  }, [appId, environmentKind]);

  useEffect(() => {
    let active = true;
    const request = ++environmentRequestRef.current;

    async function run() {
      if (!appId) {
        setOverview(null);
        setProviders([]);
        setCredentials([]);
        setDomains([]);
        return;
      }
      setLoadingEnv(true);
      try {
        const [ov, prov, creds, doms] = await Promise.all([
          controlApi.getOverview(appId, environmentKind),
          controlApi.listOAuthProviders(appId, environmentKind),
          controlApi.listCredentials(appId, environmentKind),
          controlApi.listDomains(appId, environmentKind)
        ]);
        if (!active || request !== environmentRequestRef.current) return;
        setOverview(ov);
        setProviders(prov);
        setCredentials(creds);
        setDomains(doms);
      } catch (err) {
        if (!active || request !== environmentRequestRef.current) return;
        addToast(err instanceof Error ? err.message : 'Failed to load environment state', 'error');
      } finally {
        if (active && request === environmentRequestRef.current) setLoadingEnv(false);
      }
    }

    void run();
    return () => {
      active = false;
      environmentRequestRef.current += 1;
    };
  }, [appId, environmentKind]);

  useEffect(() => {
    document.title = `${sectionTitles[activeSection]} — Signet Control Plane`;
  }, [activeSection]);

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    mobileCloseButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileSidebarOpen(false);
        mobileMenuButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileSidebarOpen]);

  async function refreshWorkspaceApplications() {
    await onRefreshApplications();
    await loadActiveEnvironmentData();
  }

  async function handleAppDeleted() {
    await onRefreshApplications();
    router.push(workspaceHref(controlState.activeWorkspace?.id));
  }

  function openSidebar() {
    setMobileSidebarOpen(true);
  }

  function closeSidebar() {
    setMobileSidebarOpen(false);
    mobileMenuButtonRef.current?.focus();
  }

  function selectNav(section: SectionId) {
    router.push(workspaceHref(controlState.activeWorkspace?.id, 'applications', appId, section));
    if (mobileSidebarOpen) closeSidebar();
  }

  const navItemClass = (section: SectionId) =>
    `flex w-full cursor-pointer items-center gap-2.5 rounded-md border px-2.5 py-2 text-left text-[0.84rem] font-medium transition-colors duration-200 ${
      activeSection === section
        ? 'border-brand-border-hover bg-brand-surface-alt text-white'
        : 'border-transparent bg-transparent text-brand-text-secondary hover:bg-brand-surface-raised hover:text-brand-text-primary'
    }`;

  return (
    <div className="workspace-theme grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-brand-surface text-brand-text-primary min-[961px]:grid-cols-[15rem_minmax(0,1fr)]">
      <button
        type="button"
        className={`fixed inset-0 z-40 bg-black/60 transition-opacity duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] min-[961px]:hidden ${
          mobileSidebarOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-label="Dismiss navigation"
        onClick={closeSidebar}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-66 flex-col gap-5 overflow-y-auto overscroll-contain border-r border-brand-border bg-brand-surface-card p-4 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] min-[961px]:sticky min-[961px]:top-0 min-[961px]:z-30 min-[961px]:h-dvh min-[961px]:w-auto min-[961px]:translate-x-0 ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Control Plane navigation"
      >
        <div className="flex items-center justify-between px-1.5">
          <Link
            className="flex items-center gap-2 rounded text-[0.95rem] font-semibold text-white focus-visible:outline-2 focus-visible:outline-brand-lime"
            href={workspaceHref(controlState.activeWorkspace?.id)}
            aria-label="Signet workspace applications"
          >
            <SignetMark size={20} className="brand-icon" />
            <span>Signet</span>
          </Link>
          <button
            type="button"
            ref={mobileCloseButtonRef}
            className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold min-[961px]:hidden"
            onClick={closeSidebar}
            aria-label="Close sidebar"
          >
            Close
          </button>
        </div>

        <div className="flex flex-col gap-3 border-b border-brand-border pb-4">
          <div className="grid min-w-0 gap-1.5">
            <span className="text-xs font-medium text-brand-text-secondary">Workspace</span>
            <Dropdown
              label="Workspace selector"
              value={controlState.activeWorkspace?.id ?? ''}
              options={controlState.workspaces.map((ws) => ({
                value: ws.id,
                label: ws.name
              }))}
              placeholder="No workspaces"
              onChange={(workspaceId) => {
                router.push(workspaceHref(workspaceId));
              }}
              className="w-full"
            />
          </div>

          <div className="flex min-w-0 items-end gap-2">
            <div className="grid min-w-0 flex-1 gap-1.5">
              <span className="text-xs font-medium text-brand-text-secondary">Application</span>
              <Dropdown
                label="Application selector"
                value={controlState.activeApplication?.application.id ?? ''}
                options={controlState.applications.map(({ application }) => ({
                  value: application.id,
                  label: application.name
                }))}
                placeholder="No applications"
                onChange={(nextAppId) => {
                  router.push(
                    workspaceHref(
                      controlState.activeWorkspace?.id,
                      'applications',
                      nextAppId,
                      activeSection
                    )
                  );
                  if (mobileSidebarOpen) closeSidebar();
                }}
                className="w-full"
              />
            </div>
            {allowMutate && (
              <button
                type="button"
                className="inline-grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg border-0 bg-transparent p-0 text-xl leading-none font-light text-brand-text-secondary transition-colors hover:bg-brand-surface-raised hover:text-white focus-visible:outline-2 focus-visible:outline-action-focus"
                title="Create application"
                aria-label="Create application"
                onClick={onCreateApplication}
              >
                <span aria-hidden="true">+</span>
              </button>
            )}
          </div>

          <div
            className="grid grid-cols-2 rounded-md border border-brand-border bg-brand-surface p-0.5"
            role="group"
            aria-label="Environment switcher"
          >
            <button
              type="button"
              className={`cursor-pointer rounded border-0 px-1.5 py-1.5 text-[0.74rem] font-medium transition-colors duration-200 ${
                controlState.selectedEnvKind === 'development'
                  ? 'bg-[#202020] text-[#c9c9c9]'
                  : 'bg-transparent text-brand-text-secondary'
              }`}
              aria-pressed={controlState.selectedEnvKind === 'development'}
              onClick={() => selectEnvironmentKind('development')}
            >
              Development
            </button>
            <button
              type="button"
              className={`cursor-pointer rounded border-0 px-1.5 py-1.5 text-[0.74rem] font-medium transition-colors duration-200 ${
                controlState.selectedEnvKind === 'production'
                  ? 'bg-[#1f1f1f] text-[#b8b8b8]'
                  : 'bg-transparent text-brand-text-secondary'
              }`}
              aria-pressed={controlState.selectedEnvKind === 'production'}
              onClick={() => selectEnvironmentKind('production')}
            >
              Production
            </button>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-4" aria-label="Dashboard sections">
          <div className="flex flex-col gap-0.5">
            <span className="px-2 pb-1 text-[0.66rem] tracking-widest text-brand-text-secondary uppercase">
              Workspace
            </span>
            <button
              type="button"
              className={navItemClass('overview')}
              onClick={() => selectNav('overview')}
            >
              <svg
                className="size-4 shrink-0"
                viewBox="0 0 256 256"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M104 48H56a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16V64a16 16 0 0 0-16-16zm96 0h-48a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16V64a16 16 0 0 0-16-16zm-96 96H56a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16v-48a16 16 0 0 0-16-16zm96 0h-48a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16v-48a16 16 0 0 0-16-16z" />
              </svg>
              Overview
            </button>
            <button
              type="button"
              className={navItemClass('analytics')}
              onClick={() => selectNav('analytics')}
            >
              <svg
                className="size-4 shrink-0"
                viewBox="0 0 256 256"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M224 200h-8V40a16 16 0 0 0-16-16h-32a16 16 0 0 0-16 16v160h-16V88a16 16 0 0 0-16-16h-32a16 16 0 0 0-16 16v112H56V128a16 16 0 0 0-16-16H24a8 8 0 0 0 0 16h8v72H24a8 8 0 0 0 0 16h200a8 8 0 0 0 0-16z" />
              </svg>
              Analytics
            </button>
            <button
              type="button"
              className={navItemClass('auth')}
              onClick={() => selectNav('auth')}
            >
              <svg
                className="size-4 shrink-0"
                viewBox="0 0 256 256"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M208 80h-32V56a48 48 0 0 0-96 0v24H48a16 16 0 0 0-16 16v112a16 16 0 0 0 16 16h160a16 16 0 0 0 16-16V96a16 16 0 0 0-16-16zm-80 84a12 12 0 1 1 12-12 12 12 0 0 1-12 12zm32-84H96V56a32 32 0 0 1 64 0z" />
              </svg>
              Auth &amp; SSO
            </button>
            <button
              type="button"
              className={navItemClass('keys')}
              onClick={() => selectNav('keys')}
            >
              <svg
                className="size-4 shrink-0"
                viewBox="0 0 256 256"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M208 80a64 64 0 0 0-104.5 49.38l-65.15 65.15A16 16 0 0 0 33.72 206l16 16A16 16 0 0 0 61 226.34l19.31-19.31a4 4 0 0 0 0-5.66l-7.31-7.31a4 4 0 0 1 0-5.66l18.34-18.34a4 4 0 0 1 5.66 0l7.31 7.31a4 4 0 0 0 5.66 0l16.41-16.41A64 64 0 1 0 208 80zm-40 40a16 16 0 1 1 16-16 16 16 0 0 1-16 16z" />
              </svg>
              Keys &amp; Domains
            </button>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="px-2 pb-1 text-[0.66rem] tracking-widest text-brand-text-secondary uppercase">
              Directory
            </span>
            <button
              type="button"
              className={navItemClass('users')}
              onClick={() => selectNav('users')}
            >
              <svg
                className="size-4 shrink-0"
                viewBox="0 0 256 256"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M168 112a40 40 0 1 0-40-40 40 40 0 0 0 40 40zm48 16h-11.8a55.8 55.8 0 0 1-72.4 0H120a48 48 0 0 0-48 48v8a8 8 0 0 0 8 8h176a8 8 0 0 0 8-8v-8a48 48 0 0 0-48-48zm-128-16a40 40 0 1 0-40-40 40 40 0 0 0 40 40zm24 64v-8a48 48 0 0 0-18.47-37.74 55.8 55.8 0 0 1-21.53 4.24H60a48 48 0 0 0-48 48v8a8 8 0 0 0 8 8h84a8 8 0 0 0 8-8z" />
              </svg>
              Users
              {overview && overview.total_users > 0 && (
                <span className="ml-auto rounded bg-brand-surface-card px-1.5 py-0.5 font-mono text-[0.7rem] text-brand-text-secondary">
                  {overview.total_users}
                </span>
              )}
            </button>
            <button
              type="button"
              className={navItemClass('organizations')}
              onClick={() => selectNav('organizations')}
            >
              <svg
                className="size-4 shrink-0"
                viewBox="0 0 256 256"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M200 152h-24a16 16 0 0 0-16 16v8h-24v-40h16a16 16 0 0 0 16-16V64a16 16 0 0 0-16-16h-48a16 16 0 0 0-16 16v56a16 16 0 0 0 16 16h16v40H96v-8a16 16 0 0 0-16-16H56a16 16 0 0 0-16 16v48a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16v-8h88v8a16 16 0 0 0 16 16h48a16 16 0 0 0 16-16v-48a16 16 0 0 0-16-16zm-96-88h48v56h-48zm-48 144H56v-48h48zm144 0h-48v-48h48z" />
              </svg>
              Organizations
            </button>
            <button
              type="button"
              className={navItemClass('webhooks')}
              onClick={() => selectNav('webhooks')}
            >
              <svg
                className="size-4 shrink-0"
                viewBox="0 0 256 256"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M215.79 108.92A8 8 0 0 0 208 104h-64V24a8 8 0 0 0-13.66-5.66l-96 96A8 8 0 0 0 40 128h64v80a8 8 0 0 0 13.66 5.66l96-96a8 8 0 0 0 2.13-8.74z" />
              </svg>
              Webhooks &amp; Sync
            </button>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="px-2 pb-1 text-[0.66rem] tracking-widest text-brand-text-secondary uppercase">
              Security
            </span>
            <button
              type="button"
              className={navItemClass('roles')}
              onClick={() => selectNav('roles')}
            >
              <svg
                className="size-4 shrink-0"
                viewBox="0 0 256 256"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M208 40H48a16 16 0 0 0-16 16v56c0 68.66 43.15 111.41 92.42 126.78a12 12 0 0 0 7.16 0C180.85 223.41 224 180.66 224 112V56a16 16 0 0 0-16-16zm-36.69 77.66l-56 56a8 8 0 0 1-11.32 0l-24-24a8 8 0 0 1 11.32-11.32L110 156.69l50.34-50.35a8 8 0 0 1 11.32 11.32z" />
              </svg>
              Roles &amp; Permissions
            </button>
            <button
              type="button"
              className={navItemClass('audit')}
              onClick={() => selectNav('audit')}
            >
              <svg
                className="size-4 shrink-0"
                viewBox="0 0 256 256"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M200 32h-36.26a47.92 47.92 0 0 0-71.48 0H56a16 16 0 0 0-16 16v160a16 16 0 0 0 16 16h144a16 16 0 0 0 16-16V48a16 16 0 0 0-16-16zm-72 0a32 32 0 0 1 32 32H96a32 32 0 0 1 32-32zm32 128H96a8 8 0 0 1 0-16h64a8 8 0 0 1 0 16zm0-32H96a8 8 0 0 1 0-16h64a8 8 0 0 1 0 16z" />
              </svg>
              Audit Logs
            </button>
            <button
              type="button"
              className={navItemClass('security')}
              onClick={() => selectNav('security')}
            >
              <svg
                className="size-4 shrink-0"
                viewBox="0 0 256 256"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M208 40H48a16 16 0 0 0-16 16v56c0 68.66 43.15 111.41 92.42 126.78a12 12 0 0 0 7.16 0C180.85 223.41 224 180.66 224 112V56a16 16 0 0 0-16-16z" />
              </svg>
              Account Security
            </button>
          </div>
        </nav>

        <div className="flex flex-col gap-2.5 border-t border-brand-border pt-3.5">
          {controlState.developer && (
            <>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex size-[30px] shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-brand-surface">
                  {getInitials(controlState.developer.display_name, controlState.developer.email)}
                </span>
                <div className="flex min-w-0 flex-col">
                  <strong className="truncate text-xs text-brand-text-primary">
                    {controlState.developer.display_name || 'Developer'}
                  </strong>
                  <span className="truncate text-[0.7rem] text-brand-text-secondary">
                    {controlState.developer.email}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="inline-flex min-h-8 shrink-0 danger-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                onClick={onSignOut}
              >
                Sign out
              </button>
            </>
          )}
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-brand-border bg-brand-surface/95 backdrop-blur">
          <div className="flex min-h-14 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                ref={mobileMenuButtonRef}
                type="button"
                className="inline-flex min-h-8 shrink-0 action-button items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold min-[961px]:hidden"
                onClick={openSidebar}
                aria-label="Open navigation menu"
                aria-expanded={mobileSidebarOpen}
              >
                Menu
              </button>
              <nav className="flex min-w-0 items-center gap-2 text-sm" aria-label="Current section">
                <Link
                  className="truncate rounded text-brand-text-secondary hover:text-brand-text-primary focus-visible:outline-2 focus-visible:outline-brand-lime"
                  href={workspaceHref(controlState.activeWorkspace?.id)}
                >
                  {controlState.activeWorkspace?.name ?? 'Workspace'}
                </Link>
                <span className="text-brand-text-muted" aria-hidden="true">
                  /
                </span>
                {controlState.activeApplication && (
                  <>
                    <span className="hidden truncate text-brand-text-secondary md:inline">
                      {controlState.activeApplication.application.name}
                    </span>
                    <span className="hidden text-brand-text-muted md:inline" aria-hidden="true">
                      /
                    </span>
                  </>
                )}
                <span
                  className="min-w-0 truncate font-medium text-brand-text-primary"
                  aria-current="page"
                >
                  {sectionTitles[activeSection]}
                </span>
              </nav>
            </div>

            {controlState.activeApplication && (
              <div className="flex shrink-0 items-center gap-2 text-xs text-brand-text-secondary">
                <span
                  className={`size-1.5 rounded-full ${
                    controlState.selectedEnvKind === 'production'
                      ? 'bg-brand-success'
                      : 'bg-brand-warning'
                  }`}
                  aria-hidden="true"
                />
                {controlState.selectedEnvKind === 'production' ? 'Production' : 'Development'}
              </div>
            )}
          </div>
        </header>

        <main className="grid w-full min-w-0 grid-cols-1 gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-7 lg:px-8">
          {!allowMutate && (
            <div
              className="rounded-lg border border-[#3d3d3d] bg-[#202020] px-4 py-2.5 text-xs text-[#c9c9c9]"
              role="status"
            >
              Read-only access: your workspace role is <strong>{activeRole}</strong>. Contact a
              workspace admin to perform mutations.
            </div>
          )}

          <div
            key={activeSection}
            className="grid w-full min-w-0 panel-transition grid-cols-1 gap-5 sm:gap-6"
          >
            {!controlState.activeApplication || !controlState.activeEnvironment ? (
              <SectionHeader
                title={sectionTitles[activeSection]}
                description="This application has no available environments."
              />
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
      </div>
    </div>
  );
}
