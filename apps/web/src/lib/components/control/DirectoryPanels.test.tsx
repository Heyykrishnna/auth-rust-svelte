import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { controlApi } from '$lib/api/control';
import { AuditLogsPanel } from './AuditLogsPanel';
import { OrganizationsPanel } from './OrganizationsPanel';
import { UsersDirectoryPanel } from './UsersDirectoryPanel';

afterEach(() => {
  vi.restoreAllMocks();
});

async function retryFailure(empty: RegExp) {
  expect(await screen.findByRole('alert')).toHaveTextContent('Service unavailable');
  expect(screen.queryByText(empty)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText(empty)).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
}

it('distinguishes an unavailable user directory from no matching users', async () => {
  vi.spyOn(controlApi, 'listUsers')
    .mockRejectedValueOnce(new Error('Service unavailable'))
    .mockResolvedValue({ users: [], total: 0, limit: 20, offset: 0 });
  render(<UsersDirectoryPanel appId="app" envKind="development" canMutate={false} />);
  await retryFailure(/No users matched/);
});

it('retries organizations and distinguishes an empty search from onboarding', async () => {
  vi.spyOn(controlApi, 'listEnvironmentRoles').mockResolvedValue([]);
  vi.spyOn(controlApi, 'listOrganizations')
    .mockRejectedValueOnce(new Error('Service unavailable'))
    .mockResolvedValue({ data: [], has_more: false, next_cursor: null });
  render(<OrganizationsPanel appId="app" envKind="development" canMutate={false} />);
  await retryFailure(/No organizations yet/);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'unknown' } });
  expect(await screen.findByText('No matching organizations')).toBeVisible();
});

it('offers recovery for failed audit requests without enabling empty exports', async () => {
  vi.spyOn(controlApi, 'listAuditLogs')
    .mockRejectedValueOnce(new Error('Service unavailable'))
    .mockResolvedValue({ logs: [], total: 0, limit: 30, offset: 0 });
  render(<AuditLogsPanel appId="app" envKind="development" />);
  await retryFailure(/No audit events/);
  expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
});
