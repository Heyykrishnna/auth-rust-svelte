'use client';

import type {
  ApplicationWithEnvironmentsDto,
  DeveloperProfile,
  WorkspaceSummary
} from '$lib/api/types';
import { useState } from 'react';
import { SignetMark } from '$lib/components/SignetMark';
import { workspaceHref } from '$lib/control/navigation';
import { getInitials } from '$lib/control/permissions';
import { cn } from '$lib/utils';
import { WorkspaceAvatar, workspaceLogoSrc } from './WorkspaceAvatar';
import {
  SidebarDropdown,
  SidebarDropdownContent,
  SidebarDropdownItem,
  SidebarDropdownLabel,
  SidebarDropdownSeparator,
  SidebarDropdownTrigger,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem
} from '../ui/Sidebar';

export function ControlIcon({
  name,
  className
}: {
  name:
    | 'overview'
    | 'analytics'
    | 'lock'
    | 'key'
    | 'users'
    | 'org'
    | 'webhook'
    | 'shield'
    | 'audit'
    | 'settings'
    | 'folder'
    | 'plus'
    | 'chevrons'
    | 'check'
    | 'more'
    | 'logout'
    | 'team'
    | 'security';
  className?: string;
}) {
  const common = {
    'aria-hidden': true as const,
    className: cn('size-4 shrink-0', className),
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const
  };

  switch (name) {
    case 'overview':
      return (
        <svg {...common}>
          <rect width="7" height="9" x="3" y="3" rx="1" />
          <rect width="7" height="5" x="14" y="3" rx="1" />
          <rect width="7" height="9" x="14" y="12" rx="1" />
          <rect width="7" height="5" x="3" y="16" rx="1" />
        </svg>
      );
    case 'analytics':
      return (
        <svg {...common}>
          <path d="M3 3v18h18" />
          <path d="M18 17V9" />
          <path d="M13 17V5" />
          <path d="M8 17v-3" />
        </svg>
      );
    case 'lock':
      return (
        <svg {...common}>
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      );
    case 'key':
      return (
        <svg {...common}>
          <path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" />
          <path d="m21 2-9.6 9.6" />
          <circle cx="7.5" cy="15.5" r="5.5" />
        </svg>
      );
    case 'users':
    case 'team':
      return (
        <svg {...common}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'org':
      return (
        <svg {...common}>
          <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" />
          <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" />
          <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />
        </svg>
      );
    case 'webhook':
      return (
        <svg {...common}>
          <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
          <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
          <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
          <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
        </svg>
      );
    case 'shield':
    case 'security':
      return (
        <svg {...common}>
          <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
        </svg>
      );
    case 'audit':
      return (
        <svg {...common}>
          <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
          <path d="M14 2v4a2 2 0 0 0 2 2h4" />
          <path d="M10 9H8" />
          <path d="M16 13H8" />
          <path d="M16 17H8" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...common}>
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case 'folder':
      return (
        <svg {...common}>
          <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
        </svg>
      );
    case 'plus':
      return (
        <svg {...common}>
          <path d="M5 12h14" />
          <path d="M12 5v14" />
        </svg>
      );
    case 'chevrons':
      return (
        <svg {...common}>
          <path d="m7 15 5 5 5-5" />
          <path d="m7 9 5-5 5 5" />
        </svg>
      );
    case 'check':
      return (
        <svg {...common}>
          <path d="M20 6 9 17l-5-5" />
        </svg>
      );
    case 'more':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="1" />
          <circle cx="19" cy="12" r="1" />
          <circle cx="5" cy="12" r="1" />
        </svg>
      );
    case 'logout':
      return (
        <svg {...common}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" x2="9" y1="12" y2="12" />
        </svg>
      );
  }
}

export function BrandMark({ size = 'sm', className }: { size?: 'sm' | 'lg'; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center bg-control-button text-white shadow-2xs',
        size === 'lg' ? 'size-8 rounded-lg' : 'size-6 rounded-md',
        className
      )}
    >
      <SignetMark size={size === 'lg' ? 16 : 14} className="text-white" />
    </span>
  );
}

function WorkspaceLogoMark({ workspace }: { workspace?: WorkspaceSummary }) {
  const [failedSource, setFailedSource] = useState<string | undefined>(undefined);
  const source = workspaceLogoSrc(workspace);

  if (source && source !== failedSource) {
    return (
      <img
        key={source}
        src={source}
        alt=""
        aria-hidden="true"
        className="size-8 shrink-0 rounded-lg object-contain"
        onError={() => setFailedSource(source)}
      />
    );
  }

  return <BrandMark size="lg" />;
}

export function WorkspaceSwitcher({
  workspace,
  workspaces,
  onSelect,
  onCreateWorkspace
}: {
  workspace?: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
  onSelect: (workspaceId: string) => void;
  onCreateWorkspace?: () => void;
}) {
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarDropdown>
          <SidebarDropdownTrigger>
            <WorkspaceLogoMark workspace={workspace} />
            <span className="grid min-w-0 flex-1 text-left leading-tight">
              <span className="truncate text-sm font-medium text-brand-text-primary">
                {workspace?.name ?? 'Signet'}
              </span>
              <span className="truncate text-xs text-brand-text-secondary capitalize">
                {workspace ? `${workspace.role} plan` : 'Developer console'}
              </span>
            </span>
            <ControlIcon name="chevrons" className="ml-auto size-4 opacity-60" />
          </SidebarDropdownTrigger>

          <SidebarDropdownContent side="bottom" align="start">
            <SidebarDropdownLabel>Workspaces</SidebarDropdownLabel>
            {workspaces.length === 0 ? (
              <div className="px-2 py-1.5 text-xs text-brand-text-secondary">No workspaces yet</div>
            ) : (
              workspaces.map((item) => (
                <SidebarDropdownItem key={item.id} onSelect={() => onSelect(item.id)}>
                  <WorkspaceAvatar workspace={item} className="size-6 rounded-md text-[10px]" />
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  {item.id === workspace?.id ? (
                    <ControlIcon name="check" className="ml-auto size-3.5 text-control-button" />
                  ) : null}
                </SidebarDropdownItem>
              ))
            )}
            {onCreateWorkspace ? (
              <>
                <SidebarDropdownSeparator />
                <SidebarDropdownItem onSelect={onCreateWorkspace}>
                  <ControlIcon name="plus" />
                  <span>New workspace</span>
                </SidebarDropdownItem>
              </>
            ) : null}
          </SidebarDropdownContent>
        </SidebarDropdown>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

export function ApplicationsNavGroup({
  workspaceId,
  apps,
  activeAppId,
  canCreate,
  onCreateApplication
}: {
  workspaceId?: string;
  apps: ApplicationWithEnvironmentsDto[];
  activeAppId?: string;
  canCreate: boolean;
  onCreateApplication: () => void;
}) {
  if (!workspaceId) return null;

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Applications</SidebarGroupLabel>
      {canCreate ? (
        <SidebarGroupAction
          aria-label="New application"
          title="New application"
          onClick={onCreateApplication}
        >
          <ControlIcon name="plus" />
          <span className="sr-only">New application</span>
        </SidebarGroupAction>
      ) : null}
      <SidebarGroupContent>
        <SidebarMenu>
          {apps.length === 0 ? (
            <li className="px-2.5 py-1.5 text-xs text-brand-text-muted">No applications yet</li>
          ) : (
            apps.map(({ application }) => (
              <SidebarMenuItem key={application.id}>
                <SidebarMenuButton
                  href={workspaceHref(workspaceId, 'applications', application.id)}
                  isActive={activeAppId === application.id}
                >
                  <ControlIcon name="folder" />
                  <span className="truncate">{application.name}</span>
                </SidebarMenuButton>
                <SidebarDropdown className="static">
                  <SidebarDropdownTrigger
                    variant="action"
                    aria-label={`Actions for ${application.name}`}
                  >
                    <ControlIcon name="more" />
                  </SidebarDropdownTrigger>
                  <SidebarDropdownContent side="bottom" align="end" className="min-w-44">
                    <SidebarDropdownItem
                      href={workspaceHref(workspaceId, 'applications', application.id, 'overview')}
                    >
                      <ControlIcon name="overview" />
                      <span>Overview</span>
                    </SidebarDropdownItem>
                    <SidebarDropdownItem
                      href={workspaceHref(workspaceId, 'applications', application.id, 'auth')}
                    >
                      <ControlIcon name="lock" />
                      <span>Auth &amp; SSO</span>
                    </SidebarDropdownItem>
                    <SidebarDropdownItem
                      href={workspaceHref(workspaceId, 'applications', application.id, 'keys')}
                    >
                      <ControlIcon name="key" />
                      <span>API Keys</span>
                    </SidebarDropdownItem>
                    <SidebarDropdownSeparator />
                    <SidebarDropdownItem
                      href={workspaceHref(workspaceId, 'applications', application.id, 'users')}
                    >
                      <ControlIcon name="users" />
                      <span>Users</span>
                    </SidebarDropdownItem>
                  </SidebarDropdownContent>
                </SidebarDropdown>
              </SidebarMenuItem>
            ))
          )}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function AccountMenu({
  developer,
  workspaceId,
  onNavigateSecurity,
  onSignOut,
  signingOut
}: {
  developer: DeveloperProfile;
  workspaceId?: string;
  onNavigateSecurity?: () => void;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  const displayName = developer.display_name || 'Developer account';
  const initials = getInitials(developer.display_name, developer.email);

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarDropdown>
          <SidebarDropdownTrigger>
            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-lime-soft font-heading text-xs font-semibold text-brand-lime"
            >
              {initials}
            </span>
            <span className="grid min-w-0 flex-1 text-left leading-tight">
              <span className="truncate text-sm font-medium text-brand-text-primary">
                {displayName}
              </span>
              <span className="truncate text-xs text-brand-text-secondary">{developer.email}</span>
            </span>
            <ControlIcon name="more" className="ml-auto size-4 opacity-60" />
          </SidebarDropdownTrigger>

          <SidebarDropdownContent side="right" align="end">
            <SidebarDropdownLabel>{displayName}</SidebarDropdownLabel>
            <SidebarDropdownSeparator />
            {onNavigateSecurity ? (
              <SidebarDropdownItem onSelect={onNavigateSecurity}>
                <ControlIcon name="security" />
                <span>Account security</span>
              </SidebarDropdownItem>
            ) : (
              <SidebarDropdownItem href={workspaceHref(workspaceId, 'security')}>
                <ControlIcon name="security" />
                <span>Account security</span>
              </SidebarDropdownItem>
            )}
            {workspaceId ? (
              <>
                <SidebarDropdownItem href={workspaceHref(workspaceId, 'team')}>
                  <ControlIcon name="team" />
                  <span>Workspace team</span>
                </SidebarDropdownItem>
                <SidebarDropdownItem href={workspaceHref(workspaceId, 'settings')}>
                  <ControlIcon name="settings" />
                  <span>Workspace settings</span>
                </SidebarDropdownItem>
              </>
            ) : null}
            <SidebarDropdownSeparator />
            <SidebarDropdownItem disabled={signingOut} tone="danger" onSelect={onSignOut}>
              <ControlIcon name="logout" />
              <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </SidebarDropdownItem>
          </SidebarDropdownContent>
        </SidebarDropdown>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
