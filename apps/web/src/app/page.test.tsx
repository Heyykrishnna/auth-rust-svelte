import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HomePage from './page';

describe('Landing page', () => {
  it('renders frequently asked questions with interactive accordion items', () => {
    render(<HomePage />);
    const faq = within(screen.getByRole('region', { name: /Frequently asked questions/i }));
    const triggers = faq.getAllByRole('button');
    expect(triggers).toHaveLength(6);
    for (const trigger of triggers) {
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    }

    const panel = document.getElementById(triggers[0].getAttribute('aria-controls') ?? '');
    expect(panel).toHaveAttribute('inert');
    expect(panel).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(triggers[0]);
    expect(triggers[0]).toHaveAttribute('aria-expanded', 'true');
    expect(faq.getByRole('region', { name: /What is Signet\?/i })).toBeVisible();

    fireEvent.click(triggers[1]);
    expect(triggers[0]).toHaveAttribute('aria-expanded', 'false');
    expect(triggers[1]).toHaveAttribute('aria-expanded', 'true');
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveAttribute('inert');
    expect(faq.getAllByRole('region')).toHaveLength(1);

    fireEvent.keyDown(triggers[1], { key: 'Escape' });
    expect(triggers[1]).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(triggers[2]);
    expect(triggers[2]).toHaveAttribute('aria-expanded', 'true');
    fireEvent.mouseDown(document.body);
    expect(triggers[2]).toHaveAttribute('aria-expanded', 'false');
    for (let i = 0; i < 3; i++) fireEvent.click(triggers[0], { detail: 1 });
    expect(faq.getByRole('region')).toBe(panel);
    expect(panel).not.toHaveAttribute('inert');
    fireEvent.click(triggers[0], { detail: 1 });
    expect(faq.queryByRole('region')).toBeNull();
  });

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
      expect(preview.closest('article')?.querySelector('svg')).toBeInTheDocument();
      expect(preview.closest('article')).not.toHaveAttribute('data-step');
      expect(preview).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(preview);
      expect(preview).toHaveAttribute('aria-pressed', 'true');
      fireEvent.keyDown(preview, { key: 'Escape' });
      expect(preview).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('switches sign-in examples, categories and individual capability previews', () => {
    render(<HomePage />);
    const capabilities = within(screen.getByRole('region', { name: 'Core Capabilities' }));
    const flows = within(capabilities.getByRole('group', { name: 'Sign-in flows' }));
    for (const label of ['Google', 'GitHub', 'TOTP', 'Consent', 'PKCE']) {
      const option = flows.getByRole('button', { name: label });
      fireEvent.click(option);
      expect(flows.getAllByRole('button', { pressed: true })).toEqual([option]);
    }
    const categories = within(capabilities.getByRole('group', { name: 'Capability categories' }));
    const options = within(capabilities.getByRole('group', { name: 'Capability previews' }));
    for (const [category, first, second] of [
      ['Authentication', 'OIDC & Social SSO', 'Sessions & MFA'],
      ['Identity core', 'Rust Identity Core', 'ES256 Signing & JWKS'],
      ['Infrastructure', 'Environment Isolation', 'Webhooks']
    ]) {
      fireEvent.click(categories.getByRole('button', { name: category }));
      expect(categories.getByRole('button', { pressed: true })).toHaveTextContent(category);
      for (const [i, title] of [first, second].entries()) {
        const button = options.getAllByRole('button')[i];
        fireEvent.click(button);
        expect(options.getByRole('button', { pressed: true })).toBe(button);
        expect(
          capabilities.getByRole('heading', { name: title }).closest('article')
        ).toHaveAttribute('data-active', 'true');
      }
    }
    const next = capabilities.getByRole('button', { name: 'Next capability' });
    const previous = capabilities.getByRole('button', { name: 'Previous capability' });
    fireEvent.click(next);
    const selected = () =>
      capabilities.getByRole('button', { name: 'Sign-in' }).getAttribute('aria-pressed');
    expect(selected()).toBe('true');
    fireEvent.pointerEnter(categories.getByRole('button', { name: 'Infrastructure' }), {
      pointerType: 'mouse'
    });
    fireEvent.pointerEnter(options.getByRole('button', { name: 'Sessions & MFA' }), {
      pointerType: 'mouse'
    });
    expect(selected()).toBe('true');
    fireEvent.keyDown(next, { key: 'ArrowUp' });
    expect(options.getByRole('button', { pressed: true })).toHaveTextContent('Sessions & MFA');
    fireEvent.keyDown(next, { key: 'ArrowDown' });
    expect(selected()).toBe('true');
    fireEvent.click(previous);
    expect(options.getByRole('button', { pressed: true })).toHaveTextContent('Webhooks');
    fireEvent.keyDown(previous, { key: 'ArrowRight' });
    expect(selected()).toBe('true');
  });

  it('keeps swiping when touch capture moves from a sign-in button to the canvas', () => {
    render(<HomePage />);
    const section = screen.getByRole('region', { name: 'Core Capabilities' });
    const button = within(section).getByRole('button', { name: 'GitHub' });
    const column = button.closest('[data-column]');
    const canvas = column?.parentElement;
    if (!column || !canvas) throw new Error('Missing capability canvas');
    Object.defineProperty(column, 'offsetWidth', { value: 320 });
    Object.defineProperty(canvas, 'setPointerCapture', {
      value: () => fireEvent.lostPointerCapture(button, touch)
    });
    const touch = { pointerType: 'touch', isPrimary: true, pointerId: 5, button: 0 };
    fireEvent.pointerDown(button, { ...touch, clientX: 60 });
    fireEvent.pointerMove(button, { ...touch, clientX: 75 });
    fireEvent.pointerMove(canvas, { ...touch, clientX: 190 });
    fireEvent.pointerUp(canvas, { ...touch, clientX: 190 });
    expect(section.querySelector('article[data-active=true] h3')).toHaveTextContent('Webhooks');
  });

  it('places one decorative pattern behind the capability stage', () => {
    render(<HomePage />);
    const section = screen.getByRole('region', { name: 'Core Capabilities' });
    const cards = section.querySelectorAll('article');
    expect(cards).toHaveLength(6);
    expect(section.querySelectorAll('article[inert]')).toHaveLength(5);
    expect(section.querySelector('[aria-hidden="true"] canvas')).toBeInTheDocument();
    for (const card of cards) {
      expect(card.querySelector('h3')).toBeInTheDocument();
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

  it('replaces sign-up and sign-in landing CTAs with control plane links when signed in', async () => {
    const { InitialDeveloperContext } = await import('$lib/stores/control');
    render(
      <InitialDeveloperContext.Provider
        value={{
          id: 'dev-1',
          email: 'ada@signet.dev',
          display_name: 'Ada Lovelace',
          email_verified: true,
          status: 'active',
          created_at: '2026-01-01T00:00:00Z'
        }}
      >
        <HomePage />
      </InitialDeveloperContext.Provider>
    );

    expect(screen.queryByRole('link', { name: /Start Building/i })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Sign In' })).toBeNull();
    const controlLinks = screen.getAllByRole('link', { name: /Open Control Plane/i });
    expect(controlLinks).toHaveLength(2);
    for (const link of controlLinks) {
      expect(link).toHaveAttribute('href', '/control');
    }
    expect(screen.getByRole('link', { name: 'Account Security' })).toHaveAttribute(
      'href',
      '/control?view=security'
    );
  });
});
