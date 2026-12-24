import { describe, expect, it } from 'vitest';
import { isDeveloperGuestRoute, workspaceAuthHref, workspaceReturnTo } from './navigation';

describe('workspace authentication', () => {
  it('keeps the selected application when switching forms', () => {
    const target = '/control?workspace=team&app=sample&section=users';
    for (const mode of ['signup', 'signin'] as const) {
      const url = new URL(workspaceAuthHref(mode, target), 'http://localhost');
      expect(url.pathname).toBe('/control/login');
      expect(url.searchParams.get('returnTo')).toBe(target);
      expect(url.searchParams.get('mode')).toBe(mode === 'signup' ? 'signup' : null);
    }
  });

  it('keeps valid control destinations and strips unsafe paths', () => {
    expect(workspaceReturnTo('/control')).toBe('/control');
    expect(workspaceReturnTo('/control?view=team')).toBe('/control?view=team');
  });

  it.each([
    null,
    '/dashboard',
    '/portal/login',
    '/control/login',
    '/control/login?mode=signup',
    '/control/evil',
    '\\\\evil.example',
    '//example.org',
    'https://example.org'
  ])('does not forward to %s', (target) => {
    expect(workspaceReturnTo(target)).toBe('/control');
  });

  it('identifies developer guest auth routes while leaving recovery accessible', () => {
    expect(isDeveloperGuestRoute('/login')).toBe(true);
    expect(isDeveloperGuestRoute('/register')).toBe(true);
    expect(isDeveloperGuestRoute('/control/login')).toBe(true);
    expect(isDeveloperGuestRoute('/control/login/')).toBe(true);
    expect(isDeveloperGuestRoute('/control/login/recovery')).toBe(false);
    expect(isDeveloperGuestRoute('/control')).toBe(false);
  });
});
