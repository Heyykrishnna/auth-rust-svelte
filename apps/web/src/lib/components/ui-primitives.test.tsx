import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '$lib/api/types';

const pushMock = vi.fn();
const replaceMock = vi.fn();
let pathnameMock = '/';

vi.mock('next/navigation', () => ({
  usePathname: () => pathnameMock,
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn()
  })
}));

import { AccessRequest } from './AccessRequest';
import { AppShell } from './AppShell';
import { AuthSplitShell } from './AuthSplitShell';
import { Badge } from './Badge';
import { Button } from './Button';
import { Card } from './Card';
import { Dropdown } from './Dropdown';
import { Input } from './Input';
import { Modal } from './Modal';
import { Navbar } from './Navbar';
import { OtpInput, type OtpInputHandle } from './OtpInput';
import { SelectionRow } from './SelectionRow';
import { Toast, addToast, removeToast } from './Toast';
import { clearAuth, setAuth } from '$lib/stores/auth';

const standardUser: AuthUser = {
  id: 'usr-1',
  email: 'ada@example.com',
  display_name: 'Ada Lovelace',
  avatar_url: null,
  status: 'active',
  email_verified: true,
  roles: ['user'],
  permissions: ['read:profile'],
  created_at: '2026-01-01T00:00:00Z'
};

const adminUser: AuthUser = {
  ...standardUser,
  id: 'usr-admin',
  roles: ['admin']
};

describe('Core UI components', () => {
  beforeEach(() => {
    pushMock.mockReset();
    replaceMock.mockReset();
    pathnameMock = '/';
    clearAuth();
  });

  it('renders Button variants, handles clicks, loading states, and Next.js links', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button variant="danger" size="lg" onClick={onClick}>
        Delete Item
      </Button>
    );

    const btn = screen.getByRole('button', { name: 'Delete Item' });
    expect(btn).toHaveClass('danger-button');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button loading onClick={onClick}>
        Saving
      </Button>
    );
    const loadingBtn = screen.getByRole('button', { name: 'Saving' });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');

    fireEvent.click(loadingBtn);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Saving')).toHaveClass('opacity-0');
    expect(loadingBtn.querySelector('[aria-hidden="true"]')).toHaveClass('absolute');

    rerender(<Button href="/settings">Open Settings</Button>);
    const link = screen.getByRole('link', { name: 'Open Settings' });
    expect(link).toHaveAttribute('href', '/settings');
  });

  it('renders Badge variants with dot indicator and Card with slots', () => {
    render(
      <Card
        title="Security Policy"
        subtitle="Session enforcement"
        headerActions={
          <Badge variant="success" dot>
            Healthy
          </Badge>
        }
        footer={<span>Updated today</span>}
      >
        <div>Policy content</div>
      </Card>
    );

    expect(screen.getByText('Security Policy')).toBeInTheDocument();
    expect(screen.getByText('Session enforcement')).toBeInTheDocument();
    expect(screen.getByText('Healthy')).toBeInTheDocument();
    expect(screen.getByText('Policy content')).toBeInTheDocument();
    expect(screen.getByText('Updated today')).toBeInTheDocument();
  });

  it('handles Input changes, required labels, hints, and error announcements', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <Input
        id="dev-email"
        label="Email"
        value="a@b.c"
        hint="Primary contact address"
        required
        onChange={onChange}
      />
    );

    const input = screen.getByLabelText(/Email/);
    fireEvent.change(input, { target: { value: 'ada@example.com' } });
    expect(onChange).toHaveBeenCalledWith('ada@example.com');
    expect(screen.getByText('Primary contact address')).toBeInTheDocument();

    rerender(
      <Input id="dev-email" label="Email" value="" error="Email is required" onChange={onChange} />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Email is required');
  });

  it('supports Dropdown mouse selection and keyboard navigation', () => {
    const onChange = vi.fn();
    render(
      <Dropdown
        label="Role selector"
        value="viewer"
        options={[
          { value: 'owner', label: 'Owner' },
          { value: 'admin', label: 'Admin' },
          { value: 'viewer', label: 'Viewer' }
        ]}
        onChange={onChange}
      />
    );

    const trigger = screen.getByRole('combobox', { name: 'Role selector' });
    expect(trigger).toHaveTextContent('Viewer');

    fireEvent.keyDown(trigger, { key: 'ArrowUp' });
    const listbox = screen.getByRole('listbox', { name: 'Role selector' });
    expect(listbox).toBeInTheDocument();

    fireEvent.keyDown(trigger, { key: 'ArrowUp' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('admin');

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Owner' }));
    expect(onChange).toHaveBeenCalledWith('owner');

    vi.useFakeTimers();
    try {
      fireEvent.click(trigger);
      const list = screen.getByRole('listbox', { name: 'Role selector' });
      expect(list).toHaveAttribute('data-open', 'true');
      fireEvent.keyDown(trigger, { key: 'Escape' });
      expect(list).toHaveAttribute('data-open', 'false');
      expect(list).toHaveAttribute('inert');
      act(() => vi.advanceTimersByTime(260));
      expect(list).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('dismisses a dropdown inside a dialog before closing the dialog', () => {
    const cancel = vi.fn();
    render(
      <Modal open title="Add member" onConfirm={vi.fn()} onCancel={cancel}>
        <Dropdown
          label="Member role"
          value="viewer"
          options={[{ value: 'viewer', label: 'Viewer' }]}
        />
      </Modal>
    );
    const trigger = screen.getByRole('combobox');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(fireEvent.keyDown(trigger, { key: 'Escape' })).toBe(false);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
    expect(cancel).not.toHaveBeenCalled();
  });

  it('toggles SelectionRow unless disabled', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <SelectionRow
        label="Remember device"
        description="30 days"
        checked={false}
        onChange={onChange}
      />
    );

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(onChange).toHaveBeenCalledWith(true);

    rerender(<SelectionRow label="Remember device" checked={true} disabled onChange={onChange} />);
    expect(screen.getByRole('checkbox')).toBeDisabled();
  });

  it('opens, confirms, and cancels Modal via button and backdrop', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = render(
      <Modal
        open={false}
        title="Delete App"
        description="Irreversible action"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.queryByText('Delete App')).not.toBeInTheDocument();

    rerender(
      <Modal
        open={true}
        title="Delete App"
        description="Irreversible action"
        confirmText="Delete"
        cancelText="Keep"
        variant="danger"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        <div>Confirm app deletion</div>
      </Modal>
    );

    expect(screen.getByText('Delete App')).toBeInTheDocument();
    expect(screen.getByText('Confirm app deletion')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    vi.useFakeTimers();
    try {
      rerender(
        <Modal
          open={false}
          title="Delete App"
          description="Irreversible action"
          onConfirm={onConfirm}
          onCancel={onCancel}
        >
          <div>Confirm app deletion</div>
        </Modal>
      );

      expect(screen.getByText('Delete App')).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(260));
      expect(screen.queryByText('Delete App')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('accepts pasted digits and exposes focus handle on OtpInput', () => {
    const onChange = vi.fn();
    const onComplete = vi.fn();
    const ref = createRef<OtpInputHandle>();

    render(<OtpInput ref={ref} value="" onChange={onChange} onComplete={onComplete} />);

    const input = screen.getByLabelText('Six-digit verification code');
    act(() => {
      ref.current?.focus();
    });
    expect(document.activeElement).toBe(input);

    act(() => {
      fireEvent.paste(input, {
        clipboardData: {
          getData: () => '12-34-56'
        }
      });
    });

    expect(onChange).toHaveBeenCalledWith('123456');
    expect(onComplete).toHaveBeenCalledWith('123456');
  });

  it('renders AccessRequest consent scopes and fires decision callbacks', () => {
    const onDecision = vi.fn();
    render(
      <AccessRequest
        application="Ferrum Cloud"
        account="ada@example.com"
        scopes={[
          { title: 'Email', description: 'Read your verified email address' },
          { title: 'Profile', description: 'Read your display name' }
        ]}
        onDecision={onDecision}
      />
    );

    expect(screen.getByText('Ferrum Cloud')).toBeInTheDocument();
    expect(screen.getByText('2 scopes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve Access' }));
    expect(onDecision).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
    expect(onDecision).toHaveBeenCalledWith(false);
  });

  it('renders AuthSplitShell brand, custom logo, and top action variants', () => {
    const onTopAction = vi.fn();
    render(
      <AuthSplitShell
        brandName="Ferrum"
        logoUrl="https://cdn.example/logo.svg"
        topActionLabel="Switch mode"
        onTopAction={onTopAction}
        footerText="OIDC Portal"
      >
        <div>Form Body</div>
      </AuthSplitShell>
    );

    expect(screen.getByAltText('Ferrum')).toHaveAttribute('src', 'https://cdn.example/logo.svg');
    expect(screen.getByText('OIDC Portal')).toBeInTheDocument();
    expect(screen.getByText('Form Body')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Switch mode' }));
    expect(onTopAction).toHaveBeenCalledTimes(1);
  });

  it('renders and dismisses Toast notifications without a progress bar', () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<Toast monochrome />);
      let id = '';
      act(() => {
        id = addToast('Rotation complete', 'success', 0);
      });

      const status = screen.getByRole('status');
      expect(status).toHaveTextContent('Rotation complete');
      expect(container.querySelector('[style*="scaleX"]')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
      expect(screen.queryByRole('status')).not.toBeInTheDocument();

      act(() => {
        removeToast(id);
        addToast('Auto dismisses cleanly', 'info', 2000);
      });
      const toastItem = screen.getByRole('status').closest('li');
      expect(toastItem).not.toBeNull();
      if (toastItem) fireEvent.pointerEnter(toastItem);
      act(() => vi.advanceTimersByTime(3000));
      expect(screen.getByRole('status')).toHaveTextContent('Auto dismisses cleanly');

      if (toastItem) fireEvent.pointerLeave(toastItem);
      act(() => vi.advanceTimersByTime(2000));
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders Navbar links based on authentication and admin role', () => {
    pathnameMock = '/dashboard';
    const { rerender } = render(<Navbar initialUser={null} />);

    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', '/control/login');
    expect(screen.getByRole('link', { name: 'Open workspace' })).toHaveAttribute(
      'href',
      '/control'
    );
    expect(document.querySelector('a[href="/register"], a[href="/login"]')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();

    act(() => {
      setAuth(adminUser);
    });
    rerender(<Navbar initialUser={adminUser} />);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
  });

  it('switches AppShell between full-bleed routes and navbar chrome', async () => {
    pathnameMock = '/login';
    const { rerender } = render(
      <AppShell initialUser={null}>
        <div>Login Form</div>
      </AppShell>
    );

    expect(screen.queryByRole('navigation', { name: 'Main Navigation' })).not.toBeInTheDocument();
    expect(screen.getByText('Login Form')).toBeInTheDocument();

    pathnameMock = '/dashboard';
    rerender(
      <AppShell initialUser={standardUser}>
        <div>Dashboard Content</div>
      </AppShell>
    );

    await waitFor(() => {
      expect(screen.getByRole('navigation', { name: 'Main Navigation' })).toBeInTheDocument();
    });
    expect(screen.getByText('Dashboard Content')).toBeInTheDocument();
  });
});
