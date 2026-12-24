import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { controlApi } from '$lib/api/control';
import {
  resetControlStore,
  selectApplication,
  selectWorkspace,
  setApplications,
  setDeveloper,
  setWorkspaces
} from '$lib/stores/control';
import { ApplicationConsole } from './ApplicationConsole';
import { WorkspaceHome } from './WorkspaceHome';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams(window.location.search)
}));

afterEach(() => {
  resetControlStore();
  pushMock.mockReset();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const timestamp = '2026-01-10T00:00:00Z';
const workspaces = [
  {
    id: 'ws_1',
    name: 'Signet Labs',
    slug: 'signet-labs',
    status: 'active',
    role: 'owner',
    created_at: timestamp
  },
  {
    id: 'ws_2',
    name: 'Acme Robotics',
    slug: 'acme-robotics',
    status: 'active',
    role: 'admin',
    created_at: timestamp
  }
];

const application = {
  id: 'app_1',
  workspace_id: 'ws_1',
  name: 'Checkout API',
  slug: 'checkout-api',
  status: 'active',
  metadata: {},
  created_at: timestamp,
  updated_at: timestamp
};

it('renders the inset workspace switcher, active nav badge, quick-add application, and account menu', () => {
  const onCreateWorkspace = vi.fn();
  const onCreateApplication = vi.fn();
  const onSignOut = vi.fn();

  setDeveloper({
    id: 'dev_1',
    email: 'ada@signet.dev',
    display_name: 'Ada Lovelace',
    email_verified: true,
    status: 'active',
    created_at: timestamp
  });
  setWorkspaces(workspaces);

  render(
    <WorkspaceHome
      workspace={workspaces[0]}
      view="applications"
      apps={[{ application, environments: [] }]}
      loadingApplications={false}
      applicationsError=""
      missingWorkspace={false}
      unavailableApp={false}
      onRetryApplications={vi.fn()}
      onCreateWorkspace={onCreateWorkspace}
      onCreateApplication={onCreateApplication}
      onWorkspaceUpdated={vi.fn()}
      onSignOut={onSignOut}
      signingOut={false}
    />
  );

  const sidebar = screen.getByRole('complementary', { name: 'Workspace navigation' });
  const wrapper = sidebar.parentElement;
  const main = screen.getByRole('main');
  expect(sidebar).toHaveAttribute('data-state', 'expanded');
  expect(wrapper).toHaveAttribute('data-state', 'expanded');
  expect(wrapper?.className).toContain('h-dvh');
  expect(wrapper?.className).toContain('overflow-hidden');
  expect(main.className).toContain('overflow-y-auto');
  expect(main.className).not.toContain('max-w-7xl');
  expect(screen.queryByRole('button', { name: 'New app' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'New workspace' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Toggle sidebar' }));
  expect(sidebar).toHaveAttribute('data-state', 'collapsed');
  expect(wrapper).toHaveAttribute('data-state', 'collapsed');
  fireEvent.click(screen.getByRole('button', { name: 'Toggle sidebar' }));
  expect(sidebar).toHaveAttribute('data-state', 'expanded');
  expect(wrapper).toHaveAttribute('data-state', 'expanded');

  const switcher = within(sidebar).getByRole('button', { name: /Signet Labs/i });
  fireEvent.click(switcher);
  const menu = screen.getByRole('menu');
  fireEvent.click(within(menu).getByRole('menuitem', { name: /Acme Robotics/i }));
  expect(pushMock).toHaveBeenCalledWith('/control?workspace=ws_2');

  fireEvent.click(switcher);
  fireEvent.click(
    within(screen.getByRole('menu')).getByRole('menuitem', { name: /New workspace/i })
  );
  expect(onCreateWorkspace).toHaveBeenCalledTimes(1);

  fireEvent.click(within(sidebar).getByRole('button', { name: 'New application' }));
  expect(onCreateApplication).toHaveBeenCalledTimes(1);

  const accountTrigger = within(sidebar).getByRole('button', { name: /Ada Lovelace/i });
  fireEvent.click(accountTrigger);
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: /Sign out/i }));
  expect(onSignOut).toHaveBeenCalledTimes(1);

  vi.useFakeTimers();
  try {
    fireEvent.click(switcher);
    const dropdown = screen.getByRole('menu');
    expect(dropdown).toHaveAttribute('data-open', 'true');
    fireEvent.keyDown(dropdown, { key: 'Escape' });
    expect(dropdown).toBeInTheDocument();
    expect(dropdown).toHaveAttribute('data-open', 'false');
    expect(dropdown).toHaveAttribute('inert');
    expect(dropdown).toHaveAttribute('aria-hidden', 'true');
    act(() => vi.advanceTimersByTime(260));
    expect(dropdown).not.toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

it('hides the Applications list from the sidebar when viewing an application console', async () => {
  vi.spyOn(controlApi, 'getOverview').mockResolvedValue({
    environment_id: 'env_dev',
    environment_kind: 'development',
    environment_slug: 'dev',
    total_users: 4,
    active_users: 4,
    suspended_users: 0,
    unverified_users: 0,
    new_users_7d: 1,
    active_sessions: 2,
    auth_success_24h: 12,
    auth_failure_24h: 0,
    auth_success_7d: 40,
    auth_failure_7d: 1,
    active_api_keys: 2,
    webhook_endpoints_active: 1,
    webhook_deliveries_succeeded_24h: 8,
    webhook_deliveries_failed_24h: 0,
    webhook_dead_letters: 0,
    issuer_url: 'https://auth.example.test',
    jwks_uri: 'https://auth.example.test/.well-known/jwks.json',
    publishable_key: 'pk_test_123',
    recent_events: []
  });
  vi.spyOn(controlApi, 'listOAuthProviders').mockResolvedValue([]);
  vi.spyOn(controlApi, 'listCredentials').mockResolvedValue([]);
  vi.spyOn(controlApi, 'listDomains').mockResolvedValue([]);

  setDeveloper({
    id: 'dev_1',
    email: 'ada@signet.dev',
    display_name: 'Ada Lovelace',
    email_verified: true,
    status: 'active',
    created_at: timestamp
  });
  setWorkspaces(workspaces);
  selectWorkspace('ws_1');
  setApplications([
    {
      application,
      environments: [
        {
          id: 'env_dev',
          application_id: application.id,
          kind: 'development',
          slug: 'dev',
          enrollment_policy: 'auto_join',
          session_ttl_secs: 900,
          access_token_ttl_secs: 300,
          require_email_verification: true,
          require_mfa: false,
          branding: {},
          settings: {},
          status: 'active',
          created_at: timestamp,
          updated_at: timestamp
        }
      ]
    }
  ]);
  selectApplication(application.id);

  render(
    <ApplicationConsole
      onCreateWorkspace={vi.fn()}
      onCreateApplication={vi.fn()}
      onSignOut={vi.fn()}
      signingOut={false}
      onRefreshApplications={vi.fn().mockResolvedValue(undefined)}
    />
  );

  const sidebar = screen.getByRole('complementary', { name: 'Control Plane navigation' });
  expect(within(sidebar).getAllByRole('separator').length).toBeGreaterThanOrEqual(3);
  expect(within(sidebar).queryByText('Applications')).not.toBeInTheDocument();
  expect(
    within(sidebar).queryByRole('button', { name: 'New application' })
  ).not.toBeInTheDocument();
  expect(within(sidebar).getByRole('button', { name: 'Overview' })).toBeInTheDocument();
  expect(within(sidebar).getByRole('group', { name: 'Environment switcher' })).toBeInTheDocument();
  expect(await within(sidebar).findByText('4')).toBeInTheDocument();

  const deleteAppSpy = vi.spyOn(controlApi, 'deleteApplication').mockResolvedValue(undefined);

  const sidebarDeleteButton = within(sidebar).getByRole('button', {
    name: 'Delete Application'
  });
  fireEvent.click(sidebarDeleteButton);

  const dialog = screen.getByRole('dialog', { name: 'Delete application' });
  expect(dialog).toBeInTheDocument();
  expect(deleteAppSpy).not.toHaveBeenCalled();

  const confirmButton = within(dialog).getByRole('button', { name: 'Delete application' });
  expect(confirmButton).toBeDisabled();

  fireEvent.change(within(dialog).getByRole('textbox'), {
    target: { value: application.name }
  });
  expect(confirmButton).toBeEnabled();

  fireEvent.click(confirmButton);

  await act(async () => {
    await Promise.resolve();
  });

  expect(deleteAppSpy).toHaveBeenCalledWith(application.id);
  expect(pushMock).toHaveBeenCalledWith('/control?workspace=ws_1');
});

it('hides Delete application in the sidebar for viewer role', () => {
  vi.spyOn(controlApi, 'getOverview').mockResolvedValue({
    environment_id: 'env_dev',
    environment_kind: 'development',
    environment_slug: 'dev',
    total_users: 0,
    active_users: 0,
    suspended_users: 0,
    unverified_users: 0,
    new_users_7d: 0,
    active_sessions: 0,
    auth_success_24h: 0,
    auth_failure_24h: 0,
    auth_success_7d: 0,
    auth_failure_7d: 0,
    active_api_keys: 0,
    webhook_endpoints_active: 0,
    webhook_deliveries_succeeded_24h: 0,
    webhook_deliveries_failed_24h: 0,
    webhook_dead_letters: 0,
    issuer_url: 'https://auth.example.test',
    jwks_uri: 'https://auth.example.test/.well-known/jwks.json',
    publishable_key: 'pk_test_123',
    recent_events: []
  });
  vi.spyOn(controlApi, 'listOAuthProviders').mockResolvedValue([]);
  vi.spyOn(controlApi, 'listCredentials').mockResolvedValue([]);
  vi.spyOn(controlApi, 'listDomains').mockResolvedValue([]);

  setDeveloper({
    id: 'dev_1',
    email: 'ada@signet.dev',
    display_name: 'Ada Lovelace',
    email_verified: true,
    status: 'active',
    created_at: timestamp
  });
  setWorkspaces([
    {
      ...workspaces[0],
      role: 'viewer'
    }
  ]);
  selectWorkspace('ws_1');
  setApplications([{ application, environments: [] }]);
  selectApplication(application.id);

  render(
    <ApplicationConsole
      onCreateWorkspace={vi.fn()}
      onCreateApplication={vi.fn()}
      onSignOut={vi.fn()}
      signingOut={false}
      onRefreshApplications={vi.fn().mockResolvedValue(undefined)}
    />
  );

  const sidebar = screen.getByRole('complementary', { name: 'Control Plane navigation' });
  expect(
    within(sidebar).queryByRole('button', { name: 'Delete Application' })
  ).not.toBeInTheDocument();
});

it('shows the bare workspace logo in the switcher when set and falls back to the Signet mark otherwise', () => {
  setDeveloper({
    id: 'dev_1',
    email: 'ada@signet.dev',
    display_name: 'Ada Lovelace',
    email_verified: true,
    status: 'active',
    created_at: timestamp
  });
  const logoWorkspace = {
    ...workspaces[0],
    logo_version: 'v1'
  };
  setWorkspaces([logoWorkspace, workspaces[1]]);

  const { rerender } = render(
    <WorkspaceHome
      workspace={logoWorkspace}
      view="applications"
      apps={[]}
      loadingApplications={false}
      applicationsError=""
      missingWorkspace={false}
      unavailableApp={false}
      onRetryApplications={vi.fn()}
      onCreateWorkspace={vi.fn()}
      onCreateApplication={vi.fn()}
      onWorkspaceUpdated={vi.fn()}
      onSignOut={vi.fn()}
      signingOut={false}
    />
  );

  const sidebar = screen.getByRole('complementary', { name: 'Workspace navigation' });
  const switcher = within(sidebar).getByRole('button', { name: /Signet Labs/i });
  const logo = switcher.querySelector('img');
  expect(logo).toHaveAttribute('src', '/v1/control/workspaces/ws_1/logo?v=v1');
  expect(logo?.className).not.toContain('bg-');
  expect(switcher.querySelector('svg[viewBox="0 0 24 24"]')).toBeInTheDocument();

  if (!logo) throw new Error('Expected workspace logo image');
  fireEvent.error(logo);
  expect(switcher.querySelector('img')).not.toBeInTheDocument();

  rerender(
    <WorkspaceHome
      workspace={workspaces[1]}
      view="applications"
      apps={[]}
      loadingApplications={false}
      applicationsError=""
      missingWorkspace={false}
      unavailableApp={false}
      onRetryApplications={vi.fn()}
      onCreateWorkspace={vi.fn()}
      onCreateApplication={vi.fn()}
      onWorkspaceUpdated={vi.fn()}
      onSignOut={vi.fn()}
      signingOut={false}
    />
  );

  const fallbackSwitcher = within(sidebar).getByRole('button', { name: /Acme Robotics/i });
  expect(fallbackSwitcher.querySelector('img')).not.toBeInTheDocument();
  expect(fallbackSwitcher.querySelector('span[aria-hidden="true"] svg')).toBeInTheDocument();
});
