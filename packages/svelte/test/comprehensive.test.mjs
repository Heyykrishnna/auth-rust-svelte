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
	canAccessRoute,
	createSvelteAuthContext
} from '../dist/index.js';
import {
	createAuthHandle,
	createOidcCallbackHandler,
	createWebhookEndpointHandler,
	requireAuth,
	requireOrgPermission,
	requirePermission,
	serializeClientAuthState
} from '../dist/server.js';

async function createSigningKey(kid = 'kid-svelte-comp') {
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

async function signAccessToken(key, claims) {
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

function memoryCookies(initial = {}) {
	const map = new Map(Object.entries(initial));
	const deleted = [];
	const setCalls = [];
	return {
		map,
		deleted,
		setCalls,
		get: (n) => map.get(n),
		set: (n, v, opts) => {
			map.set(n, v);
			setCalls.push({ name: n, value: v, opts });
		},
		delete: (n, opts) => {
			map.delete(n);
			deleted.push({ name: n, opts });
		}
	};
}

const routeCases = [
	['unauthenticated returns false', false, null, [], [], {}, false],
	['signed in with no requirements allowed', true, null, ['user'], [], {}, true],
	['missing permission denied', true, null, ['user'], [], { permission: 'admin:write' }, false],
	['matching permission allowed', true, null, [], ['admin:write'], { permission: 'admin:write' }, true],
	['matching active org without role/perm allowed', true, 'org_1', [], [], { orgId: 'org_1' }, true],
	['mismatched active org denied', true, 'org_1', [], [], { orgId: 'org_2' }, false]
];

for (const [label, isSignedIn, activeOrgId, roles, permissions, reqs, expected] of routeCases) {
	test(`svelte canAccessRoute: ${label}`, () => {
		const ctx = createSvelteAuthContext(
			{ publishableKey: 'pk_test', issuerUrl: 'https://auth.example.test' },
			{ isLoaded: true, isSignedIn, activeOrgId, roles, permissions }
		);
		assert.equal(canAccessRoute(ctx.getState(), reqs), expected);
	});
}

test('svelte context: subscribe notifies listeners on hydrate and cleanup stops notifications', () => {
	const ctx = createSvelteAuthContext({
		publishableKey: 'pk_test',
		issuerUrl: 'https://auth.example.test'
	});
	const seen = [];
	const unsubscribe = ctx.subscribe((s) => seen.push(s.isSignedIn));
	ctx.hydrate({ isLoaded: true, isSignedIn: true, roles: ['admin'], permissions: ['users:read'] });
	unsubscribe();
	ctx.hydrate({ isSignedIn: false });
	assert.deepEqual(seen, [false, true]);
});

test('svelte context: hasPermission, hasRole, and has evaluate scoped org permissions', () => {
	const ctx = createSvelteAuthContext(
		{ publishableKey: 'pk_test', issuerUrl: 'https://auth.example.test' },
		{
			isLoaded: true,
			isSignedIn: true,
			activeOrgId: 'org_1',
			orgRole: 'owner',
			orgPermissions: ['billing:manage'],
			roles: ['user'],
			permissions: ['profile:read']
		}
	);
	assert.equal(ctx.hasPermission('profile:read'), true);
	assert.equal(ctx.hasPermission('billing:manage'), true);
	assert.equal(ctx.hasRole('owner'), true);
	assert.equal(ctx.has({ permission: 'billing:manage', orgId: 'org_1' }), true);
	assert.equal(ctx.has({ permission: 'billing:manage', orgId: 'org_2' }), false);
});

test('svelte context: signOut resets authentication state cleanly', async () => {
	const ctx = createSvelteAuthContext(
		{
			publishableKey: 'pk_test',
			issuerUrl: 'https://auth.example.test',
			fetch: async () => new Response(JSON.stringify({ ok: true }), { status: 200 })
		},
		{
			isLoaded: true,
			isSignedIn: true,
			sessionId: 'sid_1',
			roles: ['admin']
		}
	);
	await ctx.signOut();
	assert.equal(ctx.getState().isSignedIn, false);
	assert.equal(ctx.getState().sessionId, null);
	assert.deepEqual(ctx.getState().roles, []);
});

test('svelte server: requireAuth throws UNAUTHORIZED when unauthenticated', () => {
	assert.throws(
		() => requireAuth({}),
		(e) => e instanceof AuthSdkError && e.code === 'UNAUTHORIZED'
	);
});

test('svelte server: requirePermission enforces permission on locals.auth', () => {
	const locals = {
		auth: {
			isAuthenticated: true,
			userId: 'u1',
			appUserId: 'au1',
			sessionId: 's1',
			orgId: null,
			orgSlug: null,
			orgRole: null,
			orgPermissions: [],
			roles: ['member'],
			permissions: ['post:read'],
			version: 1,
			claims: null,
			has: (c) => c.permission === 'post:read'
		}
	};
	const auth = requirePermission(locals, 'post:read');
	assert.equal(auth.userId, 'u1');
	assert.throws(
		() => requirePermission(locals, 'post:delete'),
		(e) => e instanceof AuthSdkError && e.code === 'FORBIDDEN'
	);
});

test('svelte server: requireOrgPermission enforces active org ownership', () => {
	const locals = {
		auth: {
			isAuthenticated: true,
			userId: 'u1',
			appUserId: 'au1',
			sessionId: 's1',
			orgId: 'org_1',
			orgSlug: 'acme',
			orgRole: 'admin',
			orgPermissions: ['org:members:invite'],
			roles: [],
			permissions: [],
			version: 1,
			claims: null,
			has: (c) => c.orgId === 'org_1' && c.permission === 'org:members:invite'
		}
	};
	assert.equal(
		requireOrgPermission(locals, { orgId: 'org_1', permission: 'org:members:invite' }).orgId,
		'org_1'
	);
	assert.throws(
		() => requireOrgPermission(locals, { orgId: 'org_2', permission: 'org:members:invite' }),
		(e) => e instanceof AuthSdkError && e.code === 'FORBIDDEN'
	);
});

test('svelte server: serializeClientAuthState excludes sensitive claim fields', () => {
	const out = serializeClientAuthState({
		auth: {
			isAuthenticated: true,
			userId: 'u1',
			appUserId: 'au1',
			sessionId: 's1',
			orgId: 'o1',
			orgSlug: 'slug',
			orgRole: 'owner',
			orgPermissions: ['p1'],
			roles: ['r1'],
			permissions: ['p2'],
			version: 3,
			claims: { secret: 'must-not-leak' },
			has: () => true
		}
	});
	const serialized = JSON.stringify(out);
	assert.equal(serialized.includes('must-not-leak'), false);
	assert.equal(out.isSignedIn, true);
	assert.equal(out.activeOrgId, 'o1');
});

test('svelte server: createAuthHandle populates unauthenticated locals when no token present', async () => {
	const handle = createAuthHandle({
		publishableKey: 'pk_test',
		issuerUrl: 'https://auth.example.test',
		audience: 'aud_1',
		protectedRoutes: ['/private']
	});
	const cookies = memoryCookies();
	const event = {
		request: new Request('https://app.test/public'),
		url: new URL('https://app.test/public'),
		cookies,
		locals: {}
	};
	const res = await handle({
		event,
		resolve: async () => new Response('ok', { status: 200 })
	});
	assert.equal(res.status, 200);
	assert.equal(event.locals.auth.isAuthenticated, false);
});

test('svelte server: createAuthHandle redirects protected route when unauthenticated', async () => {
	const handle = createAuthHandle({
		publishableKey: 'pk_test',
		issuerUrl: 'https://auth.example.test',
		audience: 'aud_1',
		protectedRoutes: ['/private'],
		loginPath: '/signin'
	});
	const event = {
		request: new Request('https://app.test/private?tab=keys'),
		url: new URL('https://app.test/private?tab=keys'),
		cookies: memoryCookies(),
		locals: {}
	};
	const res = await handle({
		event,
		resolve: async () => new Response('unreachable')
	});
	assert.equal(res.status, 302);
	assert.equal(res.headers.get('location'), '/signin?next=%2Fprivate%3Ftab%3Dkeys');
});

test('svelte server: createAuthHandle clears cookies when expired token refresh fails', async () => {
	const key = await createSigningKey();
	const now = Math.floor(Date.now() / 1000);
	const expired = await signAccessToken(key, {
		iss: 'https://auth.example.test',
		sub: 'u_exp',
		aud: 'aud_1',
		exp: now - 300,
		iat: now - 600,
		sid: 'sid_e',
		app_user_id: 'au_e',
		roles: [],
		permissions: [],
		ver: 1
	});
	const cookies = memoryCookies({ sa_access_token: expired, sa_refresh_token: 'rt_bad' });
	const handle = createAuthHandle({
		publishableKey: 'pk_test',
		issuerUrl: 'https://auth.example.test',
		audience: 'aud_1',
		refreshOnExpiry: true,
		fetch: async (url) => {
			if (String(url).endsWith('/.well-known/jwks.json')) {
				return new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 });
			}
			return new Response(JSON.stringify({ error: { code: 'INVALID_TOKEN', message: 'bad' } }), {
				status: 401
			});
		}
	});
	const event = {
		request: new Request('https://app.test/public'),
		url: new URL('https://app.test/public'),
		cookies,
		locals: {}
	};
	await handle({ event, resolve: async () => new Response('ok') });
	assert.equal(event.locals.auth.isAuthenticated, false);
	assert.equal(cookies.deleted.some((d) => d.name === 'sa_access_token'), true);
	assert.equal(cookies.deleted.some((d) => d.name === 'sa_refresh_token'), true);
});

test('svelte server: createOidcCallbackHandler exchanges code and stores HttpOnly cookies', async () => {
	const cookies = memoryCookies({
		sa_oidc_pkce: JSON.stringify({ state: 'st1', nonce: 'nn1', codeVerifier: 'ver1' })
	});
	const handler = createOidcCallbackHandler({
		issuerUrl: 'https://auth.example.test',
		clientId: 'client_1',
		redirectUri: 'https://app.test/auth/callback',
		defaultRedirectTo: '/home',
		fetch: async () =>
			new Response(
				JSON.stringify({
					access_token: 'at_cb',
					refresh_token: 'rt_cb',
					expires_in: 600,
					token_type: 'Bearer',
					scope: 'openid'
				}),
				{ status: 200 }
			)
	});
	const res = await handler({
		request: new Request('https://app.test/auth/callback?code=c1&state=st1'),
		url: new URL('https://app.test/auth/callback?code=c1&state=st1'),
		cookies,
		locals: {}
	});
	assert.equal(res.status, 302);
	assert.equal(res.headers.get('location'), '/home');
	assert.equal(cookies.map.get('sa_access_token'), 'at_cb');
	assert.equal(cookies.map.get('sa_refresh_token'), 'rt_cb');
	assert.equal(cookies.deleted.some((d) => d.name === 'sa_oidc_pkce'), true);
});

test('svelte server: createWebhookEndpointHandler rejects invalid signature with 401 and dispatches valid event', async () => {
	let received = null;
	const endpoint = createWebhookEndpointHandler({
		secret: 'whsec_sv',
		toleranceSecs: 999999999,
		handlers: {
			'user.created': async (evt) => {
				received = evt.event_id;
			}
		}
	});
	const bad = await endpoint({
		request: new Request('https://app.test/webhooks', { method: 'POST', body: '{}' }),
		url: new URL('https://app.test/webhooks'),
		cookies: memoryCookies(),
		locals: {}
	});
	assert.equal(bad.status, 401);

	const ts = Math.floor(Date.now() / 1000);
	const payload = JSON.stringify({
		spec_version: '1.0',
		event_id: 'evt_sv_1',
		event_type: 'user.created',
		occurred_at: new Date().toISOString(),
		aggregate_type: 'application_user',
		aggregate_id: 'u1',
		aggregate_version: 1,
		data: {}
	});
	const sig = await signWebhookPayload('whsec_sv', ts, payload);
	const ok = await endpoint({
		request: new Request('https://app.test/webhooks', {
			method: 'POST',
			headers: {
				[WEBHOOK_EVENT_ID_HEADER]: 'evt_sv_1',
				[WEBHOOK_TIMESTAMP_HEADER]: String(ts),
				[WEBHOOK_SIGNATURE_HEADER]: sig
			},
			body: payload
		}),
		url: new URL('https://app.test/webhooks'),
		cookies: memoryCookies(),
		locals: {}
	});
	assert.equal(ok.status, 200);
	assert.equal(received, 'evt_sv_1');
});

test('svelte server: valid ES256 token populates locals.auth with roles and org claims', async () => {
	const key = await createSigningKey();
	const now = Math.floor(Date.now() / 1000);
	const token = await signAccessToken(key, {
		iss: 'https://auth.example.test',
		sub: 'u_valid',
		aud: 'aud_1',
		exp: now + 300,
		iat: now - 5,
		sid: 'sid_v',
		app_user_id: 'au_v',
		org_id: 'org_v',
		org_slug: 'acme',
		org_role: 'admin',
		org_permissions: ['org:read'],
		roles: ['user'],
		permissions: ['profile:read'],
		ver: 9
	});
	const handle = createAuthHandle({
		publishableKey: 'pk_test',
		issuerUrl: 'https://auth.example.test',
		audience: 'aud_1',
		fetch: async () => new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 })
	});
	const event = {
		request: new Request('https://app.test/ok'),
		url: new URL('https://app.test/ok'),
		cookies: memoryCookies({ sa_access_token: token }),
		locals: {}
	};
	await handle({ event, resolve: async () => new Response('ok') });
	assert.equal(event.locals.auth.isAuthenticated, true);
	assert.equal(event.locals.auth.userId, 'u_valid');
	assert.equal(event.locals.auth.orgRole, 'admin');
	assert.equal(event.locals.auth.has({ permission: 'org:read', orgId: 'org_v' }), true);
});

import {
	useOrganization,
	useOrganizationList,
	usePermissions,
	useSession,
	useUser
} from '../dist/index.js';

const callbackErrorCases = [
	['missing code param returns 400', 'https://app.test/auth/callback?state=st1', JSON.stringify({ state: 'st1', nonce: 'n1', codeVerifier: 'v1' }), 400],
	['missing state param returns 400', 'https://app.test/auth/callback?code=c1', JSON.stringify({ state: 'st1', nonce: 'n1', codeVerifier: 'v1' }), 400],
	['missing pkce cookie returns 400', 'https://app.test/auth/callback?code=c1&state=st1', undefined, 400],
	['malformed pkce json returns 400', 'https://app.test/auth/callback?code=c1&state=st1', '{not-json', 400],
	['mismatched state returns 400', 'https://app.test/auth/callback?code=c1&state=wrong', JSON.stringify({ state: 'st1', nonce: 'n1', codeVerifier: 'v1' }), 400],
	['upstream provider error returns 400', 'https://app.test/auth/callback?error=access_denied', JSON.stringify({ state: 'st1', nonce: 'n1', codeVerifier: 'v1' }), 400]
];

for (const [label, url, cookieVal, expectedStatus] of callbackErrorCases) {
	test(`svelte callback error handling: ${label}`, async () => {
		const handler = createOidcCallbackHandler({
			issuerUrl: 'https://auth.example.test',
			clientId: 'c1',
			redirectUri: 'https://app.test/auth/callback'
		});
		const res = await handler({
			request: new Request(url),
			url: new URL(url),
			cookies: memoryCookies(cookieVal ? { sa_oidc_pkce: cookieVal } : {}),
			locals: {}
		});
		assert.equal(res.status, expectedStatus);
	});
}

test('svelte selector helpers: useUser, useSession, usePermissions, useOrganization, useOrganizationList', async () => {
	const ctx = createSvelteAuthContext(
		{
			publishableKey: 'pk_test',
			issuerUrl: 'https://auth.example.test',
			fetch: async () => new Response(JSON.stringify({ access_token: 'at_new', token_type: 'Bearer', expires_in: 900, active_organization_id: null, org_slug: null, org_role: null, org_permissions: [] }), { status: 200 })
		},
		{
			isLoaded: true,
			isSignedIn: true,
			sessionId: 'sid_hooks',
			activeOrgId: 'org_hooks',
			orgSlug: 'hooks-org',
			orgRole: 'owner',
			orgPermissions: ['org:admin'],
			roles: ['user'],
			permissions: ['profile:read'],
			user: {
				sub: 'u_hooks',
				app_user_id: 'au_hooks',
				email: 'hooks@signet.test',
				display_name: 'Hooks User',
				email_verified: true,
				status: 'active',
				roles: ['user'],
				permissions: ['profile:read'],
				version: 1
			},
			organizations: [
				{
					organization: { id: 'org_hooks', slug: 'hooks-org', name: 'Hooks Org', status: 'active' },
					member_id: 'm_1',
					roles: ['owner'],
					status: 'active',
					joined_at: '2026-01-01T00:00:00Z'
				}
			]
		}
	);
	assert.equal(useUser(ctx)?.email, 'hooks@signet.test');
	assert.equal(useSession(ctx).sessionId, 'sid_hooks');
	assert.equal(usePermissions(ctx).hasPermission('org:admin'), true);
	assert.equal(useOrganization(ctx).organization?.name, 'Hooks Org');
	assert.equal(useOrganizationList(ctx).organizations.length, 1);
	await useOrganization(ctx).setActive(null);
	assert.equal(ctx.getState().activeOrgId, null);
});
