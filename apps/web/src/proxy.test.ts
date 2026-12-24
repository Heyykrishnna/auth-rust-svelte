import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proxy } from './proxy';

describe('Next.js proxy middleware', () => {
  const originalFetch = globalThis.fetch;
  const originalInternalUrl = process.env.API_INTERNAL_URL;

  beforeEach(() => {
    process.env.API_INTERNAL_URL = 'http://auth-api:8080';
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalInternalUrl === undefined) {
      delete process.env.API_INTERNAL_URL;
    } else {
      process.env.API_INTERNAL_URL = originalInternalUrl;
    }
  });

  it('rewrites backend API prefixes to the internal Rust API URL', async () => {
    for (const path of [
      '/api/auth/login?next=%2Fdashboard',
      '/v1/tokens/verify',
      '/oauth2/authorize?client_id=pk_1',
      '/.well-known/openid-configuration',
      '/health'
    ]) {
      const request = new NextRequest(`http://localhost:3000${path}`);
      const response = await proxy(request);
      expect(response.headers.get('x-middleware-rewrite')).toBe(`http://auth-api:8080${path}`);
    }
  });

  it('redirects unauthenticated requests on protected routes to /login', async () => {
    for (const path of ['/dashboard', '/settings', '/admin']) {
      const request = new NextRequest(`http://localhost:3000${path}`);
      const response = await proxy(request);
      expect(response.status).toBe(303);
      expect(response.headers.get('location')).toBe(
        `http://localhost:3000/login?redirect=${encodeURIComponent(path)}`
      );
    }
  });

  it.each(['/login', '/register'])('keeps %s independent of customer sessions', async (path) => {
    globalThis.fetch = vi.fn();
    const request = new NextRequest(`http://localhost:3000${path}`, {
      headers: { cookie: 'session_token=customer-session' }
    });
    const response = await proxy(request);
    expect(response.headers.get('location')).toBeNull();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('redirects signed-in developers away from sign-up and sign-in routes to safe returnTo', async () => {
    globalThis.fetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        Response.json({
          id: 'dev-1',
          email: 'dev@example.com',
          display_name: 'Developer',
          email_verified: true,
          status: 'active',
          created_at: '2026-01-01T00:00:00Z'
        })
      )
    );

    for (const [url, expectedLocation] of [
      ['http://localhost:3000/control/login?mode=signup', 'http://localhost:3000/control'],
      [
        'http://localhost:3000/control/login?mode=signup&returnTo=%2Fcontrol%3Fview%3Dteam',
        'http://localhost:3000/control?view=team'
      ],
      [
        'http://localhost:3000/control/login?returnTo=%2Fcontrol%2Flogin%3Fmode%3Dsignup',
        'http://localhost:3000/control'
      ],
      ['http://localhost:3000/register', 'http://localhost:3000/control'],
      ['http://localhost:3000/login', 'http://localhost:3000/control']
    ] as const) {
      const request = new NextRequest(url, {
        headers: { cookie: 'dev_session_token=valid-dev-jwt' }
      });
      const response = await proxy(request);
      expect(response.status).toBe(303);
      expect(response.headers.get('location')).toBe(expectedLocation);
    }
  });

  it('clears stale dev_session_token on 401 and keeps recovery route reachable', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
    globalThis.fetch = fetchMock;

    const loginReq = new NextRequest('http://localhost:3000/control/login?mode=signup', {
      headers: { cookie: 'dev_session_token=revoked-dev-jwt' }
    });
    const loginRes = await proxy(loginReq);
    expect(loginRes.status).toBe(200);
    expect(loginRes.headers.get('location')).toBeNull();
    expect(loginRes.headers.get('set-cookie') || '').toContain('dev_session_token=;');

    fetchMock.mockClear();
    const recoveryReq = new NextRequest('http://localhost:3000/control/login/recovery', {
      headers: { cookie: 'dev_session_token=valid-dev-jwt' }
    });
    const recoveryRes = await proxy(recoveryReq);
    expect(recoveryRes.status).toBe(200);
    expect(recoveryRes.headers.get('location')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('redirects authenticated non-admin users away from /admin', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      Response.json({
        id: 'usr-1',
        email: 'user@example.com',
        display_name: 'Standard User',
        avatar_url: null,
        status: 'active',
        email_verified: true,
        roles: ['user'],
        permissions: ['read:profile'],
        created_at: '2026-01-01T00:00:00Z'
      })
    );

    const request = new NextRequest('http://localhost:3000/admin', {
      headers: { cookie: 'session_token=valid-access-token' }
    });
    const response = await proxy(request);

    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard');
  });

  it('refreshes expired access tokens and attaches rotated HttpOnly cookies', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        Response.json({
          access_token: 'new-access-token',
          refresh_token: 'new-refresh-token',
          token_type: 'Bearer',
          expires_in: 900
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          id: 'usr-admin',
          email: 'admin@example.com',
          display_name: 'Admin User',
          avatar_url: null,
          status: 'active',
          email_verified: true,
          roles: ['admin'],
          permissions: ['*'],
          created_at: '2026-01-01T00:00:00Z'
        })
      );
    globalThis.fetch = fetchMock;

    const request = new NextRequest('http://localhost:3000/admin', {
      headers: { cookie: 'session_token=expired-token; refresh_token=valid-refresh' }
    });
    const response = await proxy(request);

    expect(response.status).toBe(200);
    const setCookieHeader = response.headers.get('set-cookie') || '';
    expect(setCookieHeader).toContain('session_token=new-access-token');
    expect(setCookieHeader).toContain('refresh_token=new-refresh-token');
    expect(response.headers.get('x-middleware-request-x-signet-refreshed-token')).toBe(
      'new-access-token'
    );
  });

  it('applies strict CSP and Referrer-Policy headers by route sensitivity', async () => {
    const portalReq = new NextRequest('http://localhost:3000/portal/login?tx=tx_1');
    const portalRes = await proxy(portalReq);
    expect(portalRes.headers.get('referrer-policy')).toBe('no-referrer');
    expect(portalRes.headers.get('x-frame-options')).toBe('DENY');
    expect(portalRes.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");

    const recoveryReq = new NextRequest('http://localhost:3000/control/login/recovery');
    const recoveryRes = await proxy(recoveryReq);
    expect(recoveryRes.headers.get('referrer-policy')).toBe('no-referrer');

    const publicReq = new NextRequest('http://localhost:3000/login');
    const publicRes = await proxy(publicReq);
    expect(publicRes.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
  });
});
