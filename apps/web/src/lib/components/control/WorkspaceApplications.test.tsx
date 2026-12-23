import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { WorkspaceApplications } from './WorkspaceApplications';

const timestamp = '2026-01-10T00:00:00Z';
const workspace = {
  id: 'workspace',
  name: 'Example',
  role: 'viewer',
  status: 'active',
  slug: 'example',
  created_at: timestamp
};
const application = {
  id: 'portal',
  workspace_id: workspace.id,
  name: 'Portal',
  slug: 'portal',
  status: 'active',
  metadata: {},
  created_at: timestamp,
  updated_at: timestamp
};
const environment = {
  id: 'production',
  application_id: application.id,
  kind: 'production',
  slug: 'prod',
  enrollment_policy: 'invite_only',
  session_ttl_secs: 900,
  access_token_ttl_secs: 300,
  require_email_verification: true,
  require_mfa: false,
  branding: {},
  settings: {},
  status: 'active',
  created_at: timestamp,
  updated_at: timestamp
} as const;

it('keeps the workspace totals independent of directory search and respects viewer access', () => {
  render(
    <WorkspaceApplications
      workspace={workspace}
      apps={[
        { application, environments: [environment] },
        {
          application: {
            ...application,
            id: 'other',
            name: 'Other',
            slug: 'other',
            status: 'disabled'
          },
          environments: []
        }
      ]}
      loading={false}
      error=""
      unavailableApp={false}
      onRetry={vi.fn()}
      onCreate={vi.fn()}
    />
  );
  expect(screen.queryByRole('button', { name: /Create application/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'portal' } });
  expect(screen.getByRole('link', { name: /Portal/ })).toHaveAttribute(
    'href',
    '/control?workspace=workspace&app=portal'
  );
  expect(screen.queryByText('Other')).not.toBeInTheDocument();
  const summary = within(screen.getByRole('region', { name: 'Workspace overview' }));
  expect(summary.getByText('1 active · 1 inactive')).toBeVisible();
  expect(summary.getAllByRole('definition').map((node) => node.textContent)).toEqual(['0', '1']);
});
