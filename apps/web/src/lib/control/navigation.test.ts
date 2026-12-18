import { describe, expect, it } from 'vitest';
import { workspaceAuthHref, workspaceReturnTo } from './navigation';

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
  it.each([
    null,
    '/dashboard',
    '/portal/login',
    '/control/login',
    '//example.org',
    'https://example.org'
  ])('does not forward to %s', (target) => {
    expect(workspaceReturnTo(target)).toBe('/control');
  });
});
