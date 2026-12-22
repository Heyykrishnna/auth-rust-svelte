import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HomePage from './page';

describe('Landing page', () => {
  it('links the footer to landing sections and workspace pages', () => {
    render(<HomePage />);
    const footer = within(screen.getByRole('contentinfo'));
    expect(footer.getByRole('navigation', { name: 'Footer' })).toBeVisible();
    const links = footer.getAllByRole('link');
    const destinations = links.map((link) => link.getAttribute('href'));
    expect(destinations).toEqual([
      '#capabilities',
      '#integrations',
      '#security',
      '#feedback',
      '#faq',
      '/control',
      '/control?view=team',
      '/control?view=settings',
      '/control?view=security'
    ]);
    for (const href of destinations) {
      if (href?.startsWith('#')) expect(document.getElementById(href.slice(1))).toBeInTheDocument();
    }
  });

  it('previews workspace protections without changing account settings', () => {
    render(<HomePage />);
    const security = within(screen.getByRole('region', { name: 'Protect your workspace account' }));
    const previews = security.getAllByRole('button', { name: /^Preview/ });
    expect(previews).toHaveLength(6);
    for (const preview of previews) {
      expect(preview).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(preview);
      expect(preview).toHaveAttribute('aria-pressed', 'true');
      fireEvent.keyDown(preview, { key: 'Escape' });
      expect(preview).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('switches sign-in examples and dismisses interactive capability previews', () => {
    render(<HomePage />);
    const capabilities = within(screen.getByRole('region', { name: 'Core Capabilities' }));
    const flows = within(capabilities.getByRole('group', { name: 'Sign-in flows' }));
    for (const label of ['Google', 'GitHub', 'TOTP', 'Consent', 'PKCE']) {
      const option = flows.getByRole('button', { name: label });
      fireEvent.click(option);
      expect(flows.getAllByRole('button', { pressed: true })).toEqual([option]);
    }
    const previews = capabilities.getAllByRole('button', { name: /^Preview/ });
    expect(previews).toHaveLength(5);
    for (const button of previews) {
      fireEvent.click(button);
      expect(button.closest('article')).toHaveAttribute('data-active', 'true');
      fireEvent.keyDown(button, { key: 'Escape' });
      expect(button).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(button);
      fireEvent.blur(button);
      expect(button).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('places one decorative pattern behind the capability grid', () => {
    render(<HomePage />);
    const section = screen.getByRole('region', { name: 'Core Capabilities' });
    const cards = within(section).getAllByRole('article');
    expect(cards).toHaveLength(6);
    const grid = cards[0].parentElement;
    expect(grid?.querySelectorAll(':scope > [aria-hidden="true"]')).toHaveLength(1);
    expect(grid?.querySelector(':scope > [aria-hidden="true"] canvas')).toBeInTheDocument();
    for (const card of cards) {
      expect(within(card).getByRole('heading', { level: 3 })).toBeVisible();
      expect(card.querySelector('canvas')).toBeNull();
    }
  });

  it('renders minimal light hero, header brand, and workspace actions', () => {
    render(<HomePage />);

    expect(screen.getByRole('link', { name: 'Signet home' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).toBeNull();
    expect(
      screen.getByRole('heading', { level: 1, name: /Identity infrastructure/i })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Start Building/i })[0]).toHaveAttribute(
      'href',
      '/control/login?mode=signup'
    );
    expect(screen.getByRole('link', { name: 'Open Control Plane' })).toHaveAttribute(
      'href',
      '/control'
    );
    expect(
      screen.getByRole('heading', { level: 3, name: 'OIDC & Social SSO' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'ES256 Signing & JWKS' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Environment Isolation' })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /See why teams/i })).toBeInTheDocument();
    const integrations = screen.getByRole('region', { name: 'Frameworks and integrations' });
    expect(document.getElementById('capabilities')?.nextElementSibling).toBe(integrations);
    const stack = within(integrations);
    expect(stack.getAllByRole('list')).toHaveLength(2);
    expect(stack.queryByRole('button')).toBeNull();
    for (const label of [
      'Next.js',
      'React',
      'SvelteKit',
      'JavaScript',
      'Node.js',
      'TypeScript',
      'Google',
      'GitHub',
      'OpenID Connect'
    ]) {
      const tile = stack.getByText(label);
      expect(tile.closest('li')).toBeInTheDocument();
      fireEvent.click(tile);
      expect(screen.queryByRole('dialog')).toBeNull();
    }
    const feedbackSection = document.getElementById('feedback');
    const faqSection = document.getElementById('faq');
    expect(feedbackSection).not.toBeNull();
    expect(faqSection).not.toBeNull();
    expect(feedbackSection?.nextElementSibling).toBe(faqSection);
    const securitySection = screen.getByRole('region', { name: 'Protect your workspace account' });
    expect(integrations.nextElementSibling).toBe(securitySection);
    const flow = screen.getByRole('region', { name: 'From sign-in to webhook' });
    expect(securitySection.nextElementSibling).toBe(flow);
    expect(within(flow).getAllByRole('article')).toHaveLength(3);
    expect(flow.nextElementSibling).toBe(feedbackSection);
    expect(screen.queryByText(/Built for production auth/i)).toBeNull();
    expect(screen.getAllByText('/v1/control').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('/v1/client').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('/v1/backend').length).toBeGreaterThanOrEqual(1);
  });
});
