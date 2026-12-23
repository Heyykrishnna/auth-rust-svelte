import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { controlApi } from '$lib/api/control';
import { WebhooksPanel } from './WebhooksPanel';

afterEach(() => {
  vi.restoreAllMocks();
});

it('ignores a late delivery failure after switching to another endpoint', async () => {
  const endpoints = ['first', 'second'].map((id) => ({
    id,
    environment_id: 'dev',
    url: 'https://example.test/' + id,
    description: id,
    subscribed_events: ['user.created'],
    status: 'active',
    consecutive_failures: 0,
    disabled_reason: null,
    previous_secret_expires_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z'
  }));
  vi.spyOn(controlApi, 'listWebhooks').mockResolvedValue(endpoints);
  const pending = Promise.withResolvers<never>();
  const deliveries = vi
    .spyOn(controlApi, 'listWebhookDeliveries')
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValue([]);
  render(<WebhooksPanel appId="app" envKind="development" canMutate={false} />);
  await waitFor(() => expect(deliveries).toHaveBeenCalledWith('app', 'development', 'first', 50));
  const second = screen.getByRole('button', { name: /second/ });
  fireEvent.click(second);
  expect(await screen.findByText(/No deliveries match/)).toBeVisible();
  await act(async () => {
    pending.reject(new Error('Stale failure'));
  });
  expect(second).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(deliveries).toHaveBeenLastCalledWith('app', 'development', 'second', 50);
});
