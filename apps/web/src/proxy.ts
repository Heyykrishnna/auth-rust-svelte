import { NextResponse, type NextRequest } from 'next/server';
import { resolveApiInternalUrl } from './lib/api/client';
import type { AuthTokens, AuthUser } from './lib/api/types';
import { evaluateRouteAccess } from './lib/auth/guards';

const BACKEND_PREFIX_RE = /^\/(?:api|v1|oauth2|\.well-known)(?:\/|$)|^\/health$/;

interface SessionResolution {
  user: AuthUser | null;
  refreshedTokens: AuthTokens | null;
}

async function resolveRequestSession(request: NextRequest): Promise<SessionResolution> {
  const { pathname } = request.nextUrl;
  if (pathname === '/login' || pathname === '/register') {
    return { user: null, refreshedTokens: null };
  }

  const sessionToken = request.cookies.get('session_token')?.value;
  const refreshToken = request.cookies.get('refresh_token')?.value;
  if (!sessionToken) {
    return { user: null, refreshedTokens: null };
  }

  const apiBase = resolveApiInternalUrl();
  const cookieHeader = request.headers.get('cookie') || '';

  try {
    const res = await fetch(`${apiBase}/api/auth/me`, {
      headers: {
        Authorization: `Bearer ${sessionToken}`,
        Cookie: cookieHeader
      }
    });

    if (res.ok) {
      return { user: (await res.json()) as AuthUser, refreshedTokens: null };
    }

    if (res.status === 401 && refreshToken) {
      const refreshRes = await fetch(`${apiBase}/api/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader
        },
        body: JSON.stringify({ refresh_token: refreshToken })
      });

      if (refreshRes.ok) {
        const tokens = (await refreshRes.json()) as AuthTokens;
        if (tokens.access_token) {
          const retryRes = await fetch(`${apiBase}/api/auth/me`, {
            headers: {
              Authorization: `Bearer ${tokens.access_token}`
            }
          });
          if (retryRes.ok) {
            return {
              user: (await retryRes.json()) as AuthUser,
              refreshedTokens: tokens
            };
          }
        }
      }
    }
  } catch {
    return { user: null, refreshedTokens: null };
  }

  return { user: null, refreshedTokens: null };
}

function applyRefreshedCookies(
  response: NextResponse,
  tokens: AuthTokens | null,
  request: NextRequest
) {
  if (!tokens?.access_token) return;

  const isSecure =
    process.env.COOKIE_SECURE === 'true' ||
    process.env.NODE_ENV === 'production' ||
    request.nextUrl.protocol === 'https:';

  response.cookies.set('session_token', tokens.access_token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    maxAge: tokens.expires_in || 900
  });

  if (tokens.refresh_token) {
    response.cookies.set('refresh_token', tokens.refresh_token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecure,
      maxAge: 604800
    });
  }
}

function buildCsp(nonce: string, pathname: string): string {
  const isDev = process.env.NODE_ENV === 'development';
  const publicApi = (process.env.NEXT_PUBLIC_API_BASE_URL || '').trim();
  const connectSources = publicApi ? `'self' ${publicApi}` : "'self'";
  const scriptSrc = `'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`;

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https: http://localhost:*",
    "font-src 'self' data:",
    `connect-src ${connectSources}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'"
  ];

  if (pathname.startsWith('/portal')) {
    return directives.join('; ');
  }

  return directives.join('; ');
}

function applySecurityHeaders(response: NextResponse, request: NextRequest, csp: string) {
  const pathname = request.nextUrl.pathname;
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set(
    'Referrer-Policy',
    pathname.startsWith('/portal') || pathname === '/control/login/recovery'
      ? 'no-referrer'
      : 'strict-origin-when-cross-origin'
  );
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (request.nextUrl.protocol === 'https:') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000');
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (BACKEND_PREFIX_RE.test(pathname)) {
    const target = new URL(`${pathname}${search}`, resolveApiInternalUrl());
    return NextResponse.rewrite(target);
  }

  const { user, refreshedTokens } = await resolveRequestSession(request);
  const guard = evaluateRouteAccess(user, pathname);

  if (!guard.allowed && guard.redirectUrl) {
    const redirectResponse = NextResponse.redirect(new URL(guard.redirectUrl, request.url), 303);
    applyRefreshedCookies(redirectResponse, refreshedTokens, request);
    return redirectResponse;
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp(nonce, pathname);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete('x-signet-refreshed-token');
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  if (refreshedTokens?.access_token) {
    requestHeaders.set('x-signet-refreshed-token', refreshedTokens.access_token);
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders
    }
  });

  applyRefreshedCookies(response, refreshedTokens, request);
  applySecurityHeaders(response, request, csp);

  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|brand/|favicon\\.svg|robots\\.txt).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' }
      ]
    }
  ]
};
