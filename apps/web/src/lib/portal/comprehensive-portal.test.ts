import { describe, expect, it } from 'vitest';
import { describeOidcScopes, isGlobalEmailCollisionError, resolvePortalBrandTheme } from './state';

describe('portal state helpers', () => {
  it.each([
    [{}, 'Fallback App', 'Fallback App', '#6366f1', null, null],
    [
      {
        app_name: '  Ferrum Portal ',
        primary_color: '#10b981',
        logo_url: 'https://cdn.ferrum.test/logo.png',
        support_email: 'help@ferrum.test'
      },
      'Fallback',
      'Ferrum Portal',
      '#10b981',
      'https://cdn.ferrum.test/logo.png',
      'help@ferrum.test'
    ],
    [{ primary_color: '#fff' }, 'App', 'App', '#fff', null, null],
    [{ primary_color: 'javascript:alert(1)' }, 'App', 'App', '#6366f1', null, null],
    [{ primary_color: '#12345' }, 'App', 'App', '#6366f1', null, null],
    [
      { logo_url: 'http://localhost:5173/logo.png' },
      'App',
      'App',
      '#6366f1',
      'http://localhost:5173/logo.png',
      null
    ],
    [{ logo_url: 'javascript:alert(1)' }, 'App', 'App', '#6366f1', null, null],
    [{ logo_url: 'http://insecure.evil/logo.png' }, 'App', 'App', '#6366f1', null, null],
    [null, 'DefaultName', 'DefaultName', '#6366f1', null, null],
    [undefined, 'DefaultName', 'DefaultName', '#6366f1', null, null]
  ])(
    'resolvePortalBrandTheme validates branding safely (%#)',
    (branding, fallback, appName, color, logo, support) => {
      const res = resolvePortalBrandTheme(branding, fallback);
      expect(res.appName).toBe(appName);
      expect(res.primaryColor).toBe(color);
      expect(res.logoUrl).toBe(logo);
      expect(res.supportEmail).toBe(support);
    }
  );

  it.each([
    [
      ['openid', 'email', 'profile', 'offline_access'],
      ['Unique identity identifier', 'Email address', 'Basic profile', 'Stay signed in']
    ],
    [['openid', ' openid ', ''], ['Unique identity identifier']],
    [['custom:billing'], ['custom:billing']]
  ])('describeOidcScopes maps and deduplicates scopes (%#)', (scopes, expectedTitles) => {
    const mapped = describeOidcScopes(scopes);
    expect(mapped.map((m) => m.title)).toEqual(expectedTitles);
  });

  it.each([
    ['User ALREADY EXISTS for email', true],
    ['EMAIL_ALREADY_EXISTS', true],
    ['Invalid credentials', false],
    ['Network error', false]
  ])('isGlobalEmailCollisionError(%s) === %s', (msg, expected) => {
    expect(isGlobalEmailCollisionError(msg)).toBe(expected);
  });
});
