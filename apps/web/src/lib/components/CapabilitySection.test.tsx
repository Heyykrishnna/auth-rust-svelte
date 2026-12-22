import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CapabilitySection } from './CapabilitySection';

afterEach(() => vi.useRealTimers());

it('restarts the sign-in walkthrough on provider changes and pauses between steps', () => {
  vi.useFakeTimers();
  const { unmount } = render(<CapabilitySection />);
  const flow = within(screen.getByRole('group', { name: 'Sign-in flows' }));
  const click = (name: string) => fireEvent.click(flow.getByRole('button', { name }));
  const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  click('Google');
  tick(1500);
  click('GitHub');
  tick(600);
  expect(flow.getByRole('status')).toHaveTextContent('Step 1 of 3');
  click('Pause');
  tick(5000);
  expect(flow.getByRole('status')).toHaveTextContent('Step 1 of 3');
  click('Resume');
  tick(2000);
  expect(flow.getByRole('status')).toHaveTextContent('Step 2 of 3');
  tick(2000);
  expect(flow.getByText('Signed in with GitHub').closest('[aria-hidden]')).toHaveAttribute(
    'aria-hidden',
    'false'
  );
  click('Replay');
  expect(flow.getByRole('status')).toHaveTextContent('Step 1 of 3');
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it.each([
  ['Sessions & MFA', 'Verify code', 'Reuse detected'],
  ['Rust Identity Core', 'Verify password', 'Access granted'],
  ['ES256 Signing & JWKS', 'Rotate key', 'Rotation complete'],
  ['Environment Isolation', 'Trace request', 'Access scoped'],
  ['Webhooks', 'Send event', 'Replay successful']
])('walks through %s inside the canvas', (title, action, result) => {
  render(<CapabilitySection />);
  const next = screen.getByRole('button', { name: 'Next capability' });
  for (let i = 0; i < 6; i++) {
    const card = screen.getByRole('heading', { name: title }).closest('article');
    if (card?.dataset.active === 'true') {
      const preview = within(card);
      const click = (name: string) => fireEvent.click(preview.getByRole('button', { name }));
      click(action);
      click('Next step');
      click('Next step');
      expect(preview.getByText(result).closest('[aria-hidden]')).toHaveAttribute(
        'aria-hidden',
        'false'
      );
      click('Previous step');
      expect(preview.getByRole('status')).toHaveTextContent('Step 2 of 3');
      return;
    }
    fireEvent.click(next);
  }
  throw new Error('Preview unavailable');
});

it('allows only the current screen to accept input throughout consent and sign-in', () => {
  render(<CapabilitySection />);
  const flow = within(screen.getByRole('group', { name: 'Sign-in flows' }));
  const click = (name: string) => fireEvent.click(flow.getByRole('button', { name }));
  click('Google');
  expect(flow.queryByRole('button', { name: 'Allow access' })).toBeNull();
  click('Continue as Alex');
  expect(flow.queryByRole('button', { name: 'Continue as Alex' })).toBeNull();
  click('Allow access');
  expect(flow.getByText('Workspace role').closest('[data-open]')).toHaveAttribute(
    'data-open',
    'true'
  );
  click('Previous step');
  expect(flow.getByRole('button', { name: 'Allow access' })).toBeEnabled();
});

it('lets a visitor retry a failed webhook inside the preview', () => {
  render(<CapabilitySection />);
  fireEvent.click(screen.getByRole('button', { name: 'Previous capability' }));
  const card = screen.getByRole('heading', { name: 'Webhooks' }).closest('article');
  if (!card) throw new Error('Missing webhook preview');
  const preview = within(card);
  const click = (name: string) => fireEvent.click(preview.getByRole('button', { name }));
  click('Deliver webhook');
  click('Next step');
  expect(preview.getByText('503 Service unavailable').closest('[data-open]')).toHaveAttribute(
    'data-open',
    'true'
  );
  click('Retry delivery');
  expect(preview.getByText('Manual replay').closest('[data-open]')).toHaveAttribute(
    'data-open',
    'true'
  );
  expect(preview.getByRole('button', { name: 'Replay' })).toBeEnabled();
});
