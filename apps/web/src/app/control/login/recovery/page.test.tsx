import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ControlRecoveryPage from './page';
import { developerSecurityApi } from '$lib/api/developer-security';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

it('opens a same-tab recovery link after requesting it and clears the fragment', async () => {
  vi.spyOn(developerSecurityApi, 'requestRecovery').mockResolvedValue(undefined);
  render(<ControlRecoveryPage />);
  fireEvent.change(screen.getByLabelText('Workspace email'), {
    target: { value: 'alex@example.test' }
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
  await screen.findByRole('status');
  window.history.replaceState(null, '', '/control/login/recovery#token=local-fixture');
  fireEvent(window, new Event('hashchange'));
  expect(await screen.findByLabelText('New password')).toBeInTheDocument();
  expect(window.location.hash).toBe('');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
