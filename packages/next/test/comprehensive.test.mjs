import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthSdkError, bytesToBase64Url, utf8ToBytes } from '@secure-auth/core';
import {
	WEBHOOK_EVENT_ID_HEADER,
	WEBHOOK_SIGNATURE_HEADER,
	WEBHOOK_TIMESTAMP_HEADER,
	signWebhookPayload
} from '@secure-auth/core/webhooks';
import {
	DEFAULT_ACCESS_TOKEN_COOKIE,
	INTERNAL_AUTH_HEADERS,
	authMiddleware,
	extractTokenFromRequest
} from '../dist/middleware.js';
import {
	createCallbackRouteHandler,
	createNextAuthServer,
	createWebhookRouteHandler,
	protect
} from '../dist/server.js';

async function createSigningKey(kid = 'kid-next-comp') {
	const pair = await crypto.subtle.generateKey(
		{ name: 'ECDSA', namedCurve: 'P-256' },
		true,
		['sign', 'verify']
	);
	const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
	return {
		kid,
		privateKey: pair.privateKey,
		jwk: { kty: 'EC', crv: 'P-256', use: 'sig', alg: 'ES256', kid, x: jwk.x, y: jwk.y }
	};
}

async function signJwt(key, claims) {
	const header = { alg: 'ES256', typ: 'at+jwt', kid: key.kid };
	const encH = bytesToBase64Url(utf8ToBytes(JSON.stringify(header)));
	const encP = bytesToBase64Url(utf8ToBytes(JSON.stringify(claims)));
	const input = `${encH}.${encP}`;
	const sig = await crypto.subtle.sign(
		{ name: 'ECDSA', hash: 'SHA-256' },
		key.privateKey,
		utf8ToBytes(input)
	);
	return `${input}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

test('next middleware: extractTokenFromRequest prioritizes Bearer header over cookies', () => {
	const req = new Request('https://app.test/', {
		headers: {
			authorization: 'Bearer from_header',
			cookie: `${DEFAULT_ACCESS_TOKEN_COOKIE}=from_cookie`
		}
	});
	assert.equal(
		extractTokenFromRequest({ url: req.url, method: req.method, headers: req.headers }),
		'from_header'
	);
});

test('next middleware: extractTokenFromRequest reads cookies getter and Cookie header', () => {
	const req = new Request('https://app.test/', {
		headers: { cookie: `${DEFAULT_ACCESS_TOKEN_COOKIE}=encoded%2Ejwt%2Etoken` }
	});
	assert.equal(
		extractTokenFromRequest({ url: req.url, method: req.method, headers: req.headers }),
		'encoded.jwt.token'
	);
	assert.equal(
		extractTokenFromRequest({
			url: 'https://app.test/',
			method: 'GET',
			headers: new Headers(),
			cookies: { get: (n) => (n === DEFAULT_ACCESS_TOKEN_COOKIE ? { value: 'from_api' } : undefined) }
		}),
		'from_api'
	);
});

test('next middleware: injects verified claims into request headers and invokes afterAuth', async () => {
	const key = await createSigningKey();
	const now = Math.floor(Date.now() / 1000);
	const jwt = await signJwt(key, {
		iss: 'https://auth.example.test',
		sub: 'usr_nx_2',
		aud: 'app_nx',
		exp: now + 300,
		iat: now - 5,
		jti: 'jti_2',
		sid: 'sid_nx_2',
		app_user_id: 'au_nx_2',
		org_id: 'org_nx_2',
		roles: ['admin'],
		permissions: ['users:read'],
		ver: 4
	});
	let capturedAuth = null;
	const mw = authMiddleware({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_nx',
		protectedRoutes: ['/dashboard'],
		fetch: async () => new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 }),
		afterAuth: (auth) => {
			capturedAuth = auth;
		}
	});
	const res = await mw({
		url: 'https://app.test/dashboard',
		method: 'GET',
		headers: new Headers({ authorization: `Bearer ${jwt}` })
	});
	assert.equal(res.status, 200);
	assert.equal(capturedAuth.userId, 'usr_nx_2');
	assert.equal(
		res.headers.get(`x-middleware-request-${INTERNAL_AUTH_HEADERS.userId}`),
		'usr_nx_2'
	);
	assert.equal(
		res.headers.get(`x-middleware-request-${INTERNAL_AUTH_HEADERS.orgId}`),
		'org_nx_2'
	);
});

test('next middleware: respects custom afterAuth override response', async () => {
	const mw = authMiddleware({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_nx',
		afterAuth: () => new Response('Blocked', { status: 403 })
	});
	const res = await mw({
		url: 'https://app.test/public',
		method: 'GET',
		headers: new Headers()
	});
	assert.equal(res.status, 403);
});

test('next server: createNextAuthServer authenticates request and checks scoped permissions', async () => {
	const key = await createSigningKey();
	const now = Math.floor(Date.now() / 1000);
	const jwt = await signJwt(key, {
		iss: 'https://auth.example.test',
		sub: 'usr_nx_3',
		aud: 'app_nx',
		exp: now + 300,
		iat: now - 5,
		jti: 'jti_3',
		sid: 'sid_nx_3',
		app_user_id: 'au_nx_3',
		org_id: 'org_1',
		org_role: 'owner',
		org_permissions: ['billing:manage'],
		roles: ['user'],
		permissions: ['profile:read'],
		ver: 2
	});
	const server = createNextAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_nx',
		fetch: async () => new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 })
	});
	const auth = await server.auth(
		new Request('https://app.test/api/data', {
			headers: { authorization: `Bearer ${jwt}` }
		})
	);
	assert.equal(auth.isAuthenticated, true);
	assert.equal(auth.hasPermission('billing:manage'), true);
	assert.equal(auth.has({ permission: 'billing:manage', orgId: 'org_1' }), true);
	assert.equal(auth.has({ permission: 'billing:manage', orgId: 'org_2' }), false);

	const unauth = await server.auth(new Request('https://app.test/api/data'));
	assert.equal(unauth.isAuthenticated, false);
	assert.equal(unauth.hasPermission('billing:manage'), false);
});

test('next server: protect helper throws UNAUTHORIZED when unauthenticated and FORBIDDEN on missing permission', async () => {
	const server = createNextAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_nx'
	});
	const unauth = await server.auth(new Request('https://app.test/api/admin'));
	assert.throws(
		() => protect(unauth, { permission: 'admin:write' }),
		(e) => e instanceof AuthSdkError && e.code === 'UNAUTHORIZED'
	);
});

test('next server: createCallbackRouteHandler rejects invalid state and exchanges valid callback', async () => {
	const handler = createCallbackRouteHandler({
		issuerUrl: 'https://auth.example.test',
		clientId: 'client_nx',
		redirectUri: 'https://app.test/callback',
		defaultRedirectTo: '/workspace',
		fetch: async () =>
			new Response(
				JSON.stringify({
					access_token: 'at_nx_cb',
					refresh_token: 'rt_nx_cb',
					expires_in: 900,
					token_type: 'Bearer',
					scope: 'openid'
				}),
				{ status: 200 }
			)
	});
	const invalidRes = await handler(
		new Request('https://app.test/callback?code=c1&state=wrong', {
			headers: { cookie: 'sa_oidc_pkce=' + encodeURIComponent(JSON.stringify({ state: 'st1', nonce: 'n1', codeVerifier: 'v1' })) }
		})
	);
	assert.equal(invalidRes.status, 400);

	const okRes = await handler(
		new Request('https://app.test/callback?code=c1&state=st1', {
			headers: { cookie: 'sa_oidc_pkce=' + encodeURIComponent(JSON.stringify({ state: 'st1', nonce: 'n1', codeVerifier: 'v1' })) }
		})
	);
	assert.equal(okRes.status, 302);
	assert.equal(okRes.headers.get('location'), '/workspace');
	const setCookie = okRes.headers.getSetCookie?.().join('; ') ?? okRes.headers.get('set-cookie') ?? '';
	assert.ok(setCookie.includes('at_nx_cb'));
});

test('next server: createWebhookRouteHandler returns 401 on invalid signature and 200 on valid event', async () => {
	let handled = false;
	const route = createWebhookRouteHandler({
		secret: 'whsec_nx',
		toleranceSecs: 999999999,
		handlers: {
			'user.updated': async () => {
				handled = true;
			}
		}
	});
	const bad = await route(
		new Request('https://app.test/api/webhooks/auth', { method: 'POST', body: '{}' })
	);
	assert.equal(bad.status, 401);

	const ts = Math.floor(Date.now() / 1000);
	const body = JSON.stringify({
		spec_version: '1.0',
		event_id: 'evt_nx_1',
		event_type: 'user.updated',
		occurred_at: new Date().toISOString(),
		aggregate_type: 'application_user',
		aggregate_id: 'u1',
		aggregate_version: 2,
		data: {}
	});
	const sig = await signWebhookPayload('whsec_nx', ts, body);
	const ok = await route(
		new Request('https://app.test/api/webhooks/auth', {
			method: 'POST',
			headers: {
				[WEBHOOK_EVENT_ID_HEADER]: 'evt_nx_1',
				[WEBHOOK_TIMESTAMP_HEADER]: String(ts),
				[WEBHOOK_SIGNATURE_HEADER]: sig
			},
			body
		})
	);
	assert.equal(ok.status, 200);
	assert.equal(handled, true);
});

test('next middleware: strips all 7 internal auth headers when unauthenticated on public route', async () => {
	const mw = authMiddleware({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_nx',
		publicRoutes: ['/about']
	});
	const forged = new Headers();
	for (const headerName of Object.values(INTERNAL_AUTH_HEADERS)) {
		forged.set(headerName, 'attacker-spoofed');
	}
	const res = await mw({ url: 'https://app.test/about', method: 'GET', headers: forged });
	assert.equal(res.status, 200);
	for (const headerName of Object.values(INTERNAL_AUTH_HEADERS)) {
		assert.equal(res.headers.get(`x-middleware-request-${headerName}`), null);
	}
});

test('next middleware: rejects spoofed headers on protected route by redirecting to loginPath', async () => {
	const mw = authMiddleware({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_nx',
		protectedRoutes: ['/app'],
		loginPath: '/auth/login'
	});
	const res = await mw({
		url: 'https://app.test/app/billing',
		method: 'GET',
		headers: new Headers({ [INTERNAL_AUTH_HEADERS.userId]: 'spoof' })
	});
	assert.equal(res.status, 302);
	assert.equal(
		res.headers.get('location'),
		'https://app.test/auth/login?next=%2Fapp%2Fbilling'
	);
});

const nextProtectCases = [
	['permits matching permission', { isAuthenticated: true, roles: [], permissions: ['docs:write'], orgId: null, orgRole: null, orgPermissions: [], has: (c) => c.permission === 'docs:write' }, { permission: 'docs:write' }, true],
	['blocks missing permission with FORBIDDEN', { isAuthenticated: true, roles: [], permissions: ['docs:read'], orgId: null, orgRole: null, orgPermissions: [], has: () => false }, { permission: 'docs:write' }, 'FORBIDDEN'],
	['permits matching orgId', { isAuthenticated: true, roles: [], permissions: [], orgId: 'org_1', orgRole: 'member', orgPermissions: [], has: () => true }, { orgId: 'org_1' }, true],
	['blocks mismatched orgId with FORBIDDEN', { isAuthenticated: true, roles: [], permissions: [], orgId: 'org_1', orgRole: 'member', orgPermissions: [], has: () => false }, { orgId: 'org_2' }, 'FORBIDDEN']
];

for (const [label, state, check, expected] of nextProtectCases) {
	test(`next server protect: ${label}`, () => {
		const fullState = {
			userId: 'u1',
			appUserId: 'au1',
			sessionId: 's1',
			orgSlug: null,
			version: 1,
			claims: null,
			hasPermission: (p) => state.permissions.includes(p),
			hasRole: (r) => state.roles.includes(r),
			...state
		};
		if (expected === true) {
			assert.equal(protect(fullState, check).userId, 'u1');
		} else {
			assert.throws(
				() => protect(fullState, check),
				(e) => e instanceof AuthSdkError && e.code === expected
			);
		}
	});
}

test('next: createCallbackRouteHandler rejects missing params or missing PKCE cookie with 400', async () => {
	const handler = createCallbackRouteHandler({
		issuerUrl: 'https://auth.example.test',
		clientId: 'client_nx',
		redirectUri: 'https://app.test/callback'
	});
	const noCode = await handler(new Request('https://app.test/callback?state=st1'));
	assert.equal(noCode.status, 400);
	const noCookie = await handler(new Request('https://app.test/callback?code=c1&state=st1'));
	assert.equal(noCookie.status, 400);
	const denied = await handler(new Request('https://app.test/callback?error=access_denied'));
	assert.equal(denied.status, 400);
});
