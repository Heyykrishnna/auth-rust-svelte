import { describe, expect, it } from 'vitest';
import type { AuthUser } from '$lib/api/types';
import { evaluateRouteAccess } from './guards';
import {
  canAccess,
  formatUserDisplayName,
  getUserInitials,
  hasPermission,
  hasRole,
  isAdmin
} from './session';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'u-1',
    email: 'tester@signet.dev',
    display_name: 'Ada Lovelace',
    avatar_url: null,
    email_verified: true,
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
    roles: ['user'],
    permissions: ['profile.read'],
    ...overrides
  };
}

describe('session role, permission, and formatting helpers', () => {
  it.each([
    ['null user returns false', null, 'user', false],
    ['undefined user returns false', undefined, 'user', false],
    ['missing roles array returns false', makeUser({ roles: undefined }), 'user', false],
    ['exact match returns true', makeUser({ roles: ['editor'] }), 'editor', true],
    ['case-insensitive role match returns true', makeUser({ roles: ['AdMiN'] }), 'admin', true],
    ['unheld role returns false', makeUser({ roles: ['user'] }), 'admin', false]
  ])('hasRole: %s', (_label, user, role, expected) => {
    expect(hasRole(user, role)).toBe(expected);
  });

  it.each([
    ['null user returns false', null, 'profile.read', false],
    [
      'admin bypasses missing permission',
      makeUser({ roles: ['admin'], permissions: [] }),
      'users.delete',
      true
    ],
    [
      'administrator bypasses missing permission',
      makeUser({ roles: ['administrator'], permissions: [] }),
      'users.delete',
      true
    ],
    [
      'superadmin bypasses missing permission',
      makeUser({ roles: ['superadmin'], permissions: [] }),
      'users.delete',
      true
    ],
    [
      'missing permissions list returns false for non-admin',
      makeUser({ roles: ['user'], permissions: undefined }),
      'profile.read',
      false
    ],
    [
      'dot notation matches dot permission',
      makeUser({ permissions: ['sessions.read'] }),
      'sessions.read',
      true
    ],
    [
      'colon query matches dot permission',
      makeUser({ permissions: ['sessions.read'] }),
      'sessions:read',
      true
    ],
    [
      'dot query matches colon permission',
      makeUser({ permissions: ['sessions:delete'] }),
      'sessions.delete',
      true
    ],
    [
      'case-insensitive permission match',
      makeUser({ permissions: ['PROFILE.WRITE'] }),
      'profile.write',
      true
    ],
    [
      'ungranted permission returns false',
      makeUser({ permissions: ['profile.read'] }),
      'users.read',
      false
    ]
  ])('hasPermission: %s', (_label, user, perm, expected) => {
    expect(hasPermission(user, perm)).toBe(expected);
  });

  it.each([
    ['null user', null, false],
    ['regular user', makeUser({ roles: ['user'] }), false],
    ['admin role', makeUser({ roles: ['admin'] }), true],
    ['administrator role uppercase', makeUser({ roles: ['ADMINISTRATOR'] }), true],
    ['superadmin role', makeUser({ roles: ['superadmin'] }), true]
  ])('isAdmin: %s', (_label, user, expected) => {
    expect(isAdmin(user)).toBe(expected);
  });

  it.each([
    ['null user allowed on root', null, '/', true],
    ['null user allowed on /login', null, '/login', true],
    ['null user allowed on /login/callback', null, '/login/callback', true],
    ['null user allowed on /register', null, '/register', true],
    ['null user allowed on /auth/oidc', null, '/auth/oidc', true],
    ['null user blocked on /dashboard', null, '/dashboard', false],
    ['null user blocked on /settings', null, '/settings', false],
    ['null user blocked on /admin', null, '/admin', false],
    ['regular user allowed on /dashboard', makeUser(), '/dashboard', true],
    ['regular user allowed on /settings', makeUser(), '/settings', true],
    ['regular user blocked on /admin', makeUser(), '/admin', false],
    [
      'user with users.read allowed on /admin',
      makeUser({ permissions: ['users.read'] }),
      '/admin',
      true
    ],
    [
      'user with users:read allowed on /admin/users',
      makeUser({ permissions: ['users:read'] }),
      '/admin/users',
      true
    ],
    ['admin allowed on /admin', makeUser({ roles: ['admin'] }), '/admin', true]
  ])('canAccess: %s', (_label, user, path, expected) => {
    expect(canAccess(user, path)).toBe(expected);
  });

  it.each([
    ['null user', null, '?'],
    ['two-word display name', makeUser({ display_name: 'Grace Hopper' }), 'GH'],
    [
      'three-word display name uses first two',
      makeUser({ display_name: 'Alan Mathison Turing' }),
      'AM'
    ],
    ['single-word display name', makeUser({ display_name: 'Linus' }), 'LI'],
    [
      'blank display name falls back to email prefix',
      makeUser({ display_name: '   ', email: 'zoe@signet.dev' }),
      'ZO'
    ],
    ['empty display name and email', makeUser({ display_name: '', email: '' }), '?']
  ])('getUserInitials: %s', (_label, user, expected) => {
    expect(getUserInitials(user)).toBe(expected);
  });

  it.each([
    ['null user returns Anonymous', null, 'Anonymous'],
    ['returns display_name when set', makeUser({ display_name: 'Ada' }), 'Ada'],
    [
      'falls back to email local part',
      makeUser({ display_name: '', email: 'grace@signet.dev' }),
      'grace'
    ],
    ['falls back to User if both empty', makeUser({ display_name: '', email: '' }), 'User']
  ])('formatUserDisplayName: %s', (_label, user, expected) => {
    expect(formatUserDisplayName(user)).toBe(expected);
  });
});

describe('evaluateRouteAccess route guard matrix', () => {
  const regular = makeUser();
  const admin = makeUser({ roles: ['admin'] });
  const reader = makeUser({ permissions: ['users:read'] });

  it.each([
    ['unauthenticated user allowed on /', null, '/', true, undefined, undefined],
    ['unauthenticated user allowed on /login', null, '/login', true, undefined, undefined],
    ['unauthenticated user allowed on /register', null, '/register', true, undefined, undefined],
    [
      'unauthenticated user redirected from /dashboard',
      null,
      '/dashboard',
      false,
      '/login?redirect=%2Fdashboard',
      'unauthenticated'
    ],
    [
      'unauthenticated user redirected from /settings/security',
      null,
      '/settings/security',
      false,
      '/login?redirect=%2Fsettings%2Fsecurity',
      'unauthenticated'
    ],
    [
      'unauthenticated user redirected from /admin',
      null,
      '/admin',
      false,
      '/login?redirect=%2Fadmin',
      'unauthenticated'
    ],
    [
      'authenticated user redirected away from /login',
      regular,
      '/login',
      false,
      '/dashboard',
      'already_authenticated'
    ],
    [
      'authenticated user redirected away from /register',
      regular,
      '/register',
      false,
      '/dashboard',
      'already_authenticated'
    ],
    [
      'authenticated user redirected away from /LOGIN/step2',
      regular,
      '/LOGIN/step2',
      false,
      '/dashboard',
      'already_authenticated'
    ],
    ['authenticated user allowed on /dashboard', regular, '/dashboard', true, undefined, undefined],
    [
      'authenticated regular user forbidden on /admin',
      regular,
      '/admin',
      false,
      '/dashboard',
      'forbidden'
    ],
    [
      'authenticated admin allowed on /admin/audit',
      admin,
      '/admin/audit',
      true,
      undefined,
      undefined
    ],
    ['authenticated reader allowed on /admin', reader, '/admin', true, undefined, undefined]
  ] as const)('evaluateRouteAccess: %s', (_label, user, pathname, allowed, redirectUrl, reason) => {
    const res = evaluateRouteAccess(user, pathname);
    expect(res.allowed).toBe(allowed);
    expect(res.redirectUrl).toBe(redirectUrl);
    expect(res.reason).toBe(reason);
  });
});
