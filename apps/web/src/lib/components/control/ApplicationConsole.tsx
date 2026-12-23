'use client';

import { Button } from '../Button';
import { PanelError, PanelLoading } from './PanelLoading';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Dropdown } from '$lib/components/Dropdown';
import { workspaceHref } from '$lib/control/navigation';
import { SidebarNav } from './SidebarNav';
import { SignetMark } from '$lib/components/SignetMark';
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
  signingOut: boolean;
  onRefreshApplications: () => Promise<void>;
}

export function ApplicationConsole({
  onCreateApplication,
  onSignOut,
  signingOut,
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
  const [loadingEnv, setLoadingEnv] = useState(true);
  const [loadError, setLoadError] = useState('');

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

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const desktop = window.matchMedia('(min-width: 961px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setMobileSidebarOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    mobileCloseButtonRef.current?.focus({ preventScroll: true });
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.querySelector('dialog[open]')
      ) {
        setMobileSidebarOpen(false);
        requestAnimationFrame(() => mobileMenuButtonRef.current?.focus());
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      desktop.removeEventListener('change', closeOnDesktop);
      document.body.style.overflow = overflow;
    };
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
    requestAnimationFrame(() => mobileMenuButtonRef.current?.focus());
  }

  function selectNav(section: SectionId) {
    router.push(workspaceHref(controlState.activeWorkspace?.id, 'applications', appId, section));
    if (mobileSidebarOpen) closeSidebar();
  }

  const navItemClass =
    'flex w-full min-h-10 cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2 text-start text-sm font-medium text-brand-text-secondary transition-colors duration-150 not-aria-[current=page]:hover:bg-brand-surface-raised not-aria-[current=page]:hover:text-brand-text-primary aria-[current=page]:font-semibold aria-[current=page]:text-brand-lime';

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-brand-surface text-brand-text-primary min-[961px]:grid-cols-[16rem_minmax(0,1fr)]">
      <button
        type="button"
        className={`fixed inset-0 z-40 bg-slate-950/40 transition-opacity duration-200 ease-out min-[961px]:hidden ${
          mobileSidebarOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        tabIndex={-1}
        aria-hidden="true"
        aria-label="Dismiss navigation"
        onClick={closeSidebar}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[90vw] flex-col gap-5 overflow-y-auto overscroll-contain border-r border-brand-border bg-brand-surface-card px-4 py-5 transition-[translate,visibility] duration-[280ms] ease-disclosure motion-reduce:transition-none min-[961px]:sticky min-[961px]:top-0 min-[961px]:z-30 min-[961px]:h-dvh min-[961px]:w-auto min-[961px]:translate-x-0 ${
          mobileSidebarOpen
            ? 'visible translate-x-0 shadow-2xl'
            : '-translate-x-full max-[961px]:invisible'
        }`}
        aria-label="Control Plane navigation"
      >
        <div className="flex items-center justify-between px-1.5">
          <Link
            className="flex items-center gap-2 rounded font-heading text-xl font-extrabold tracking-tight text-brand-text-primary focus-visible:outline-2 focus-visible:outline-brand-lime"
            href={workspaceHref(controlState.activeWorkspace?.id)}
            aria-label="Signet workspace applications"
          >
            <SignetMark size={25} className="text-action" />
            <span>Signet</span>
          </Link>
          <button
            type="button"
            ref={mobileCloseButtonRef}
            className="inline-grid size-10 shrink-0 cursor-pointer place-items-center rounded-[10px] border border-brand-border-hover bg-brand-surface-card text-brand-text-secondary shadow-xs transition-colors hover:bg-brand-surface-raised hover:text-brand-text-primary min-[961px]:hidden"
            onClick={closeSidebar}
            aria-label="Close sidebar"
          >
            <svg
              aria-hidden="true"
              className="size-4"
              viewBox="0 0 20 20"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <path d="m4 4 12 12M4 16 16 4" />
            </svg>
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
                className="inline-grid size-10 shrink-0 cursor-pointer place-items-center rounded-[10px] border border-brand-border-hover bg-brand-surface-card p-0 text-xl leading-none font-normal text-brand-text-secondary shadow-xs transition-colors hover:bg-brand-lime-soft hover:text-brand-lime focus-visible:outline-2 focus-visible:outline-action-focus motion-safe:active:scale-97"
                title="Create application"
                aria-label="Create application"
                onClick={() => {
                  if (mobileSidebarOpen) setMobileSidebarOpen(false);
                  onCreateApplication();
                }}
              >
                <span aria-hidden="true">+</span>
              </button>
            )}
          </div>

          <div
            className="grid grid-cols-2 rounded-xl border border-brand-border bg-brand-surface p-1"
            role="group"
            aria-label="Environment switcher"
          >
            <button
              type="button"
              className={`cursor-pointer rounded-lg border-0 px-1.5 py-2 text-[0.74rem] font-medium transition-colors duration-200 ${
                controlState.selectedEnvKind === 'development'
                  ? 'bg-brand-surface-card text-brand-lime shadow-sm'
                  : 'bg-transparent text-brand-text-secondary'
              }`}
              aria-pressed={controlState.selectedEnvKind === 'development'}
              onClick={() => selectEnvironmentKind('development')}
            >
              Development
            </button>
            <button
              type="button"
              className={`cursor-pointer rounded-lg border-0 px-1.5 py-2 text-[0.74rem] font-medium transition-colors duration-200 ${
                controlState.selectedEnvKind === 'production'
                  ? 'bg-brand-surface-card text-brand-lime shadow-sm'
                  : 'bg-transparent text-brand-text-secondary'
              }`}
              aria-pressed={controlState.selectedEnvKind === 'production'}
              onClick={() => selectEnvironmentKind('production')}
            >
              Production
            </button>
          </div>
        </div>

        <SidebarNav
          active={activeSection}
          className="flex flex-1 flex-col gap-5"
          label="Dashboard sections"
        >
          <div className="flex flex-col gap-0.5">
            <span className="px-2 pb-1 font-mono text-[11px] tracking-widest text-brand-text-secondary uppercase">
              Workspace
            </span>
            <button
              type="button"
              className={navItemClass}
              aria-current={activeSection === 'overview' ? 'page' : undefined}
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
              className={navItemClass}
              aria-current={activeSection === 'analytics' ? 'page' : undefined}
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
              className={navItemClass}
              aria-current={activeSection === 'auth' ? 'page' : undefined}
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
              className={navItemClass}
              aria-current={activeSection === 'keys' ? 'page' : undefined}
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
            <span className="px-2 pb-1 font-mono text-[11px] tracking-widest text-brand-text-secondary uppercase">
              Directory
            </span>
            <button
              type="button"
              className={navItemClass}
              aria-current={activeSection === 'users' ? 'page' : undefined}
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
              className={navItemClass}
              aria-current={activeSection === 'organizations' ? 'page' : undefined}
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
              className={navItemClass}
              aria-current={activeSection === 'webhooks' ? 'page' : undefined}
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
            <span className="px-2 pb-1 font-mono text-[11px] tracking-widest text-brand-text-secondary uppercase">
              Security
            </span>
            <button
              type="button"
              className={navItemClass}
              aria-current={activeSection === 'roles' ? 'page' : undefined}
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
              className={navItemClass}
              aria-current={activeSection === 'audit' ? 'page' : undefined}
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
              className={navItemClass}
              aria-current={activeSection === 'security' ? 'page' : undefined}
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
        </SidebarNav>

        <div className="flex flex-col gap-2.5 border-t border-brand-border pt-3.5">
          {controlState.developer && (
            <>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex size-[30px] shrink-0 items-center justify-center rounded-full bg-brand-lime-soft text-xs font-semibold text-brand-lime">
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
              <Button variant="secondary" size="sm" loading={signingOut} onClick={onSignOut}>
                Sign out
              </Button>
            </>
          )}
        </div>
      </aside>

      <div inert={mobileSidebarOpen} className="min-w-0 bg-brand-surface">
        <header className="sticky top-0 z-30 border-b border-brand-border bg-brand-surface-card">
          <div className="flex min-h-16 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                ref={mobileMenuButtonRef}
                type="button"
                className="inline-grid size-10 shrink-0 cursor-pointer place-items-center rounded-[10px] border border-brand-border-hover bg-brand-surface-card text-brand-text-secondary shadow-xs transition-colors hover:bg-brand-surface-raised hover:text-brand-text-primary min-[961px]:hidden"
                onClick={openSidebar}
                aria-label="Open navigation menu"
                aria-expanded={mobileSidebarOpen}
              >
                <svg
                  aria-hidden="true"
                  className="size-5"
                  viewBox="0 0 20 20"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                >
                  <path d="M3 5h14M3 10h14M3 15h14" />
                </svg>
              </button>
              <nav className="flex min-w-0 items-center gap-2 text-sm" aria-label="Current section">
                <Link
                  className="hidden truncate rounded text-brand-text-secondary hover:text-brand-text-primary focus-visible:outline-2 focus-visible:outline-brand-lime sm:inline"
                  href={workspaceHref(controlState.activeWorkspace?.id)}
                >
                  {controlState.activeWorkspace?.name ?? 'Workspace'}
                </Link>
                <span className="hidden text-brand-text-muted sm:inline" aria-hidden="true">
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
                  className="min-w-0 font-medium text-brand-text-primary sm:truncate"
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

        <main className="mx-auto grid w-full max-w-7xl min-w-0 grid-cols-1 gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-7 lg:px-8">
          {!allowMutate && (
            <div
              className="rounded-lg border border-brand-warning-border bg-brand-warning-soft px-4 py-2.5 text-xs text-brand-warning-text"
              role="status"
            >
              Read-only access: your workspace role is <strong>{activeRole}</strong>. Contact a
              workspace admin to perform mutations.
            </div>
          )}

          <div key={activeSection} className="grid w-full min-w-0 grid-cols-1 gap-5 sm:gap-6">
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
      </div>
    </div>
  );
}
