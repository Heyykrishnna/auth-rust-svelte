import assert from 'node:assert/strict';
import test from 'node:test';
import {
	AuthApiError,
	AuthSdkError,
	NetworkError,
	RateLimitError,
	TokenExpiredError,
	TokenVerificationError,
	WebhookSignatureError,
	base64UrlToBytes,
	bytesToBase64Url,
	bytesToHex,
	bytesToUtf8,
	constantTimeEqual,
	createAuthClient,
	createAuthServer,
	fetchWithPolicy,
	hasPermission,
	parseJsonResponse,
	utf8ToBytes
} from '../dist/index.js';
import {
	createWebhookRouter,
	shouldApplyVersion,
	signWebhookPayload,
	syncUserFromClaims,
	verifyWebhookSignature,
	WEBHOOK_EVENT_ID_HEADER,
	WEBHOOK_SIGNATURE_HEADER,
	WEBHOOK_TIMESTAMP_HEADER
} from '../dist/webhooks.js';

async function generateKey(kid = 'kid-1') {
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

async function signJwt(key, claims, headerOverrides = {}) {
	const header = { alg: 'ES256', typ: 'at+jwt', kid: key.kid, ...headerOverrides };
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

test('encoding: utf8ToBytes and bytesToUtf8 ascii roundtrip', () => {
	const bytes = utf8ToBytes('hello-signet');
	assert.equal(bytesToUtf8(bytes), 'hello-signet');
});

test('encoding: utf8ToBytes and bytesToUtf8 unicode emoji roundtrip', () => {
	const text = 'Signet Auth 🔐 日本語';
	assert.equal(bytesToUtf8(utf8ToBytes(text)), text);
});

test('encoding: bytesToHex converts bytes with zero-padding', () => {
	assert.equal(bytesToHex(new Uint8Array([0, 1, 15, 16, 255])), '00010f10ff');
});

test('encoding: base64url strips padding and converts + and /', () => {
	const raw = new Uint8Array([251, 255, 190, 239]);
	const encoded = bytesToBase64Url(raw);
	assert.equal(encoded.includes('='), false);
	assert.equal(encoded.includes('+'), false);
	assert.equal(encoded.includes('/'), false);
	assert.deepEqual(base64UrlToBytes(encoded), raw);
});

test('encoding: base64UrlToBytes handles empty string', () => {
	assert.deepEqual(base64UrlToBytes(''), new Uint8Array(0));
});

test('encoding: constantTimeEqual true for equal arrays', () => {
	assert.equal(
		constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3])),
		true
	);
});

test('encoding: constantTimeEqual false for differing value', () => {
	assert.equal(
		constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4])),
		false
	);
});

test('encoding: constantTimeEqual false for differing length', () => {
	assert.equal(
		constantTimeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3])),
		false
	);
});

test('errors: AuthSdkError preserves code and message', () => {
	const err = new AuthSdkError('CUSTOM_CODE', 'Something failed');
	assert.equal(err instanceof Error, true);
	assert.equal(err.code, 'CUSTOM_CODE');
	assert.equal(err.name, 'AuthSdkError');
});

test('errors: AuthApiError preserves status requestId and details', () => {
	const err = new AuthApiError(422, 'VALIDATION_ERROR', 'Bad input', 'req-1', { field: 'email' });
	assert.equal(err instanceof AuthSdkError, true);
	assert.equal(err.status, 422);
	assert.equal(err.requestId, 'req-1');
	assert.deepEqual(err.details, { field: 'email' });
});

test('errors: RateLimitError sets status 429 and retryAfterSecs', () => {
	const err = new RateLimitError('Too fast', 45, 'req-429');
	assert.equal(err instanceof AuthApiError, true);
	assert.equal(err.status, 429);
	assert.equal(err.code, 'TOO_MANY_REQUESTS');
	assert.equal(err.retryAfterSecs, 45);
});

test('errors: TokenExpiredError and TokenVerificationError classes', () => {
	const exp = new TokenExpiredError(1700000000);
	assert.equal(exp.code, 'TOKEN_EXPIRED');
	assert.equal(exp.expiredAt, 1700000000);
	const ver = new TokenVerificationError('Bad kid', 'BAD_KID');
	assert.equal(ver.code, 'BAD_KID');
});

test('errors: NetworkError and WebhookSignatureError defaults', () => {
	const net = new NetworkError('offline', new Error('ECONNREFUSED'));
	assert.equal(net.code, 'NETWORK_ERROR');
	assert.ok(net.cause instanceof Error);
	const wh = new WebhookSignatureError('bad sig');
	assert.equal(wh.code, 'INVALID_WEBHOOK_SIGNATURE');
});

test('http: fetchWithPolicy retries idempotent GET on 503', async () => {
	let calls = 0;
	const res = await fetchWithPolicy(
		async () => {
			calls += 1;
			return calls === 1
				? new Response('unavailable', { status: 503 })
				: new Response('ok', { status: 200 });
		},
		'https://api.test/resource',
		{ maxRetries: 2 }
	);
	assert.equal(res.status, 200);
	assert.equal(calls, 2);
});

test('http: fetchWithPolicy retries GET on 502 and 504', async () => {
	let calls = 0;
	const res = await fetchWithPolicy(
		async () => {
			calls += 1;
			if (calls === 1) return new Response('gw', { status: 502 });
			if (calls === 2) return new Response('timeout', { status: 504 });
			return new Response('ok', { status: 200 });
		},
		'https://api.test/resource',
		{ maxRetries: 2 }
	);
	assert.equal(res.status, 200);
	assert.equal(calls, 3);
});

test('http: fetchWithPolicy does not retry non-idempotent POST on 503', async () => {
	let calls = 0;
	const res = await fetchWithPolicy(
		async () => {
			calls += 1;
			return new Response('unavailable', { status: 503 });
		},
		'https://api.test/mutate',
		{ method: 'POST', maxRetries: 2 }
	);
	assert.equal(res.status, 503);
	assert.equal(calls, 1);
});

test('http: fetchWithPolicy retries idempotent POST when flagged idempotent', async () => {
	let calls = 0;
	const res = await fetchWithPolicy(
		async () => {
			calls += 1;
			return calls < 2 ? new Response('err', { status: 503 }) : new Response('ok', { status: 200 });
		},
		'https://api.test/idemp',
		{ method: 'POST', idempotent: true, maxRetries: 1 }
	);
	assert.equal(res.status, 200);
	assert.equal(calls, 2);
});

test('http: fetchWithPolicy throws NetworkError after exhausting retries on rejection', async () => {
	let calls = 0;
	await assert.rejects(
		fetchWithPolicy(
			async () => {
				calls += 1;
				throw new Error('socket reset');
			},
			'https://api.test/fail',
			{ maxRetries: 1 }
		),
		(err) => err instanceof NetworkError && calls === 2
	);
});

test('http: parseJsonResponse parses 200 JSON payload', async () => {
	const out = await parseJsonResponse(
		new Response(JSON.stringify({ ok: true }), { status: 200 })
	);
	assert.deepEqual(out, { ok: true });
});

test('http: parseJsonResponse handles empty 204 response cleanly', async () => {
	const out = await parseJsonResponse(new Response(null, { status: 204 }));
	assert.equal(out, undefined);
});

test('http: parseJsonResponse throws RateLimitError on 429 with retry-after', async () => {
	await assert.rejects(
		parseJsonResponse(
			new Response(JSON.stringify({ error: { code: 'TOO_MANY_REQUESTS', message: 'Slow' } }), {
				status: 429,
				headers: { 'retry-after': '19', 'x-request-id': 'req-r' }
			})
		),
		(err) => err instanceof RateLimitError && err.retryAfterSecs === 19 && err.requestId === 'req-r'
	);
});

test('http: parseJsonResponse throws AuthApiError on 401 envelope', async () => {
	await assert.rejects(
		parseJsonResponse(
			new Response(
				JSON.stringify({
					error: { code: 'SECOND_FACTOR_REQUIRED', message: 'Enter TOTP', request_id: 'r2' }
				}),
				{ status: 401 }
			)
		),
		(err) =>
			err instanceof AuthApiError &&
			err.status === 401 &&
			err.code === 'SECOND_FACTOR_REQUIRED' &&
			err.requestId === 'r2'
	);
});

test('http: parseJsonResponse falls back to HTTP_<status> for non-JSON error body', async () => {
	await assert.rejects(
		parseJsonResponse(new Response('Bad Gateway HTML', { status: 502 })),
		(err) => err instanceof AuthApiError && err.status === 502 && err.code === 'HTTP_502'
	);
});

const rbacCases = [
	['returns false when claims are null', null, { permission: 'users.read' }, false],
	['app permission matches global permission', { roles: [], permissions: ['users.read'] }, { permission: 'users.read' }, true],
	['missing app permission returns false', { roles: ['admin'], permissions: ['users.read'] }, { permission: 'users.delete' }, false],
	['app role matches', { roles: ['editor'], permissions: [] }, { role: 'editor' }, true],
	['requires both role and permission when both set', { roles: ['editor'], permissions: ['post.write'] }, { role: 'editor', permission: 'post.write' }, true],
	['fails when role matches but permission missing', { roles: ['editor'], permissions: [] }, { role: 'editor', permission: 'post.write' }, false],
	['matches org permission inside active org', { roles: [], permissions: [], org_id: 'org_1', org_role: 'member', org_permissions: ['billing:read'] }, { permission: 'billing:read', orgId: 'org_1' }, true],
	['blocks org permission when checking different orgId', { roles: [], permissions: [], org_id: 'org_1', org_role: 'owner', org_permissions: ['billing:read'] }, { permission: 'billing:read', orgId: 'org_2' }, false],
	['allows app-level permission even when orgId differs', { roles: ['superadmin'], permissions: ['platform:admin'], org_id: 'org_1', org_permissions: [] }, { permission: 'platform:admin', orgId: 'org_2' }, true],
	['matches active org role when orgId matches', { roles: [], permissions: [], org_id: 'org_1', org_role: 'owner', org_permissions: [] }, { role: 'owner', orgId: 'org_1' }, true],
	['rejects empty check object', { roles: ['admin'], permissions: ['*'] }, {}, false]
];

for (const [label, claims, check, expected] of rbacCases) {
	test(`hasPermission: ${label}`, () => {
		assert.equal(hasPermission(claims, check), expected);
	});
}

test('server: verifyAccessToken accepts valid ES256 token and strips clock skew gracefully', async () => {
	const key = await generateKey('k1');
	const now = Math.floor(Date.now() / 1000);
	const jwt = await signJwt(key, {
		iss: 'https://auth.example.test',
		sub: 'u1',
		aud: 'app_1',
		exp: now + 300,
		iat: now - 5,
		jti: 'j1',
		sid: 's1',
		app_user_id: 'au1',
		roles: ['user'],
		permissions: ['read'],
		ver: 1
	});
	const server = createAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_1',
		fetch: async () => new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 })
	});
	const claims = await server.verifyAccessToken(jwt);
	assert.equal(claims.sub, 'u1');
	assert.equal(claims.sid, 's1');
});

test('server: verifyAccessToken rejects expired token with TokenExpiredError', async () => {
	const key = await generateKey('k1');
	const now = Math.floor(Date.now() / 1000);
	const jwt = await signJwt(key, {
		iss: 'https://auth.example.test',
		sub: 'u1',
		aud: 'app_1',
		exp: now - 120,
		iat: now - 200,
		jti: 'j1',
		sid: 's1',
		app_user_id: 'au1',
		roles: [],
		permissions: [],
		ver: 1
	});
	const server = createAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_1',
		fetch: async () => new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 })
	});
	await assert.rejects(server.verifyAccessToken(jwt), (e) => e instanceof TokenExpiredError);
});

test('server: verifyAccessToken rejects alg=none downgrade', async () => {
	const key = await generateKey('k1');
	const now = Math.floor(Date.now() / 1000);
	const jwt = await signJwt(
		key,
		{ iss: 'https://auth.example.test', sub: 'u1', aud: 'app_1', exp: now + 300, iat: now },
		{ alg: 'none' }
	);
	const server = createAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_1',
		fetch: async () => new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 })
	});
	await assert.rejects(server.verifyAccessToken(jwt), (e) => e instanceof TokenVerificationError);
});

test('server: verifyAccessToken rejects wrong issuer', async () => {
	const key = await generateKey('k1');
	const now = Math.floor(Date.now() / 1000);
	const jwt = await signJwt(key, {
		iss: 'https://evil.example.test',
		sub: 'u1',
		aud: 'app_1',
		exp: now + 300,
		iat: now
	});
	const server = createAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_1',
		fetch: async () => new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 })
	});
	await assert.rejects(server.verifyAccessToken(jwt), (e) => e instanceof TokenVerificationError);
});

test('server: verifyAccessToken rejects wrong audience', async () => {
	const key = await generateKey('k1');
	const now = Math.floor(Date.now() / 1000);
	const jwt = await signJwt(key, {
		iss: 'https://auth.example.test',
		sub: 'u1',
		aud: 'other_app',
		exp: now + 300,
		iat: now
	});
	const server = createAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_1',
		fetch: async () => new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 })
	});
	await assert.rejects(server.verifyAccessToken(jwt), (e) => e instanceof TokenVerificationError);
});

test('server: verifyAccessToken rejects tampered signature', async () => {
	const key = await generateKey('k1');
	const now = Math.floor(Date.now() / 1000);
	const jwt = await signJwt(key, {
		iss: 'https://auth.example.test',
		sub: 'u1',
		aud: 'app_1',
		exp: now + 300,
		iat: now
	});
	const parts = jwt.split('.');
	const tampered = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -2)}AA`;
	const server = createAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_1',
		fetch: async () => new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 })
	});
	await assert.rejects(
		server.verifyAccessToken(tampered),
		(e) => e instanceof TokenVerificationError
	);
});

test('server: verifyIdToken validates expectedNonce and rejects nonce mismatch', async () => {
	const key = await generateKey('k-id');
	const now = Math.floor(Date.now() / 1000);
	const jwt = await signJwt(
		key,
		{
			iss: 'https://auth.example.test',
			sub: 'u1',
			aud: 'app_1',
			nonce: 'nonce-123',
			exp: now + 300,
			iat: now,
			auth_time: now
		},
		{ typ: 'JWT' }
	);
	const server = createAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_1',
		fetch: async () => new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 })
	});
	const ok = await server.verifyIdToken(jwt, { expectedNonce: 'nonce-123' });
	assert.equal(ok.sub, 'u1');
	await assert.rejects(
		server.verifyIdToken(jwt, { expectedNonce: 'wrong-nonce' }),
		(e) => e instanceof TokenVerificationError
	);
});

test('server: jwks fetcher respects 304 Not Modified without invalidating keys', async () => {
	const key = await generateKey('k-etag');
	const now = Math.floor(Date.now() / 1000);
	const jwt = await signJwt(key, {
		iss: 'https://auth.example.test',
		sub: 'u1',
		aud: 'app_1',
		exp: now + 300,
		iat: now,
		sid: 's1',
		app_user_id: 'au1',
		roles: [],
		permissions: [],
		ver: 1
	});
	let calls = 0;
	const server = createAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_1',
		jwksTtlMs: 0,
		fetch: async () => {
			calls += 1;
			if (calls === 1) {
				return new Response(JSON.stringify({ keys: [key.jwk] }), {
					status: 200,
					headers: { etag: '"e1"' }
				});
			}
			return new Response(null, { status: 304 });
		}
	});
	await server.verifyAccessToken(jwt);
	const second = await server.verifyAccessToken(jwt);
	assert.equal(second.sub, 'u1');
	assert.equal(calls, 2);
});

test('server: getSession rejects when secretKey is missing', async () => {
	const server = createAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_1'
	});
	await assert.rejects(server.getSession('sess-1'), (e) => e instanceof AuthSdkError);
});

test('client: signInWithPassword forwards secondFactorCode and updates session snapshot', async () => {
	const sentBodies = [];
	const client = createAuthClient({
		publishableKey: 'pk_test_123',
		issuerUrl: 'https://auth.example.test',
		fetch: async (_url, init) => {
			sentBodies.push(JSON.parse(String(init.body)));
			return new Response(
				JSON.stringify({
					access_token: 'at_new',
					refresh_token: 'rt_new',
					session_id: 'sid_new',
					expires_in: 900,
					token_type: 'Bearer',
					user: {
						app_user_id: 'au_1',
						sub: 'u_1',
						email: 'user@example.test',
						display_name: 'User',
						email_verified: true,
						status: 'active',
						roles: ['user'],
						permissions: ['read'],
						version: 1
					}
				}),
				{ status: 200, headers: { 'content-type': 'application/json' } }
			);
		}
	});

	const res = await client.signInWithPassword({
		email: 'user@example.test',
		password: 'Password123!',
		secondFactorCode: '654321'
	});
	assert.equal(sentBodies[0].second_factor_code, '654321');
	assert.equal(res.session_id, 'sid_new');
	assert.equal(client.getSession().accessToken, 'at_new');
	assert.equal(client.getSession().sessionId, 'sid_new');
});

test('client: signInWithRedirect generates S256 PKCE URL and handles callback state + nonce verification', async () => {
	let capturedNonce = '';
	const key = await generateKey('k-oidc');
	const client = createAuthClient({
		publishableKey: 'pk_test_123',
		issuerUrl: 'https://auth.example.test',
		clientId: 'client_1',
		redirectUri: 'https://app.example.test/callback',
		fetch: async (_url, init) => {
			const params = new URLSearchParams(String(init.body));
			assert.equal(params.get('grant_type'), 'authorization_code');
			assert.ok(params.get('code_verifier'));
			const accessToken = await signJwt(key, {
				iss: 'https://auth.example.test',
				sub: 'u1',
				aud: 'client_1',
				sid: 'sid_oidc',
				exp: Math.floor(Date.now() / 1000) + 600,
				iat: Math.floor(Date.now() / 1000),
				app_user_id: 'au1',
				roles: ['user'],
				permissions: [],
				ver: 1
			});
			const idToken = await signJwt(
				key,
				{ iss: 'https://auth.example.test', sub: 'u1', aud: 'client_1', nonce: capturedNonce, sid: 'sid_oidc' },
				{ typ: 'JWT' }
			);
			return new Response(
				JSON.stringify({
					access_token: accessToken,
					refresh_token: 'rt_oidc',
					id_token: idToken,
					expires_in: 600,
					token_type: 'Bearer',
					scope: 'openid profile email'
				}),
				{ status: 200 }
			);
		}
	});

	const urlStr = await client.signInWithRedirect({ prompt: 'consent', maxAge: 60 });
	const url = new URL(urlStr);
	assert.equal(url.pathname, '/oauth2/authorize');
	assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
	assert.equal(url.searchParams.get('prompt'), 'consent');

	await assert.rejects(
		client.handleRedirectCallback(`https://app.example.test/callback?code=c1&state=wrong`),
		(e) => e instanceof AuthSdkError
	);

	const tx = await client.signInWithRedirect();
	const parsedTx = new URL(tx);
	const freshState = parsedTx.searchParams.get('state');
	capturedNonce = parsedTx.searchParams.get('nonce');
	const tokens = await client.handleRedirectCallback(
		`https://app.example.test/callback?code=authcode&state=${freshState}`
	);
	assert.equal(tokens.access_token.split('.').length, 3);
});

test('client: switchActiveOrganization updates org context cleanly', async () => {
	const client = createAuthClient({
		publishableKey: 'pk_test_123',
		issuerUrl: 'https://auth.example.test',
		fetch: async () =>
			new Response(
				JSON.stringify({
					access_token: 'at_org',
					token_type: 'Bearer',
					expires_in: 900,
					active_organization_id: 'org_9',
					org_slug: 'acme',
					org_role: 'admin',
					org_permissions: ['org:read']
				}),
				{ status: 200 }
			)
	});
	client.setSession({ accessToken: 'seed_token', sessionId: 'sid_1' });
	await client.switchActiveOrganization('org_9');
	assert.equal(client.getSession().activeOrganizationId, 'org_9');
	assert.equal(client.getSession().orgSlug, 'acme');
	assert.deepEqual(client.getSession().orgPermissions, ['org:read']);
});

test('client: deleteAccount sends DELETE and clears local session state', async () => {
	const client = createAuthClient({
		publishableKey: 'pk_test_123',
		issuerUrl: 'https://auth.example.test',
		fetch: async (_url, init) => {
			assert.equal(init.method, 'DELETE');
			return new Response(
				JSON.stringify({ deleted: true, notified_environments: 2 }),
				{ status: 200 }
			);
		}
	});
	client.setSession({ accessToken: 'seed_token', sessionId: 'sid_1' });
	const res = await client.deleteAccount();
	assert.equal(res.deleted, true);
	assert.equal(client.getSession().accessToken, null);
});

test('webhooks: signWebhookPayload and verifyWebhookSignature dual secret rotation', async () => {
	const now = 1700000000;
	const body = JSON.stringify({ event_id: 'evt_1', event_type: 'user.created', data: {} });
	const oldSig = await signWebhookPayload('whsec_old', now, body);
	const newSig = await signWebhookPayload('whsec_new', now, body);

	const res = await verifyWebhookSignature({
		payload: body,
		secret: ['whsec_new', 'whsec_old'],
		nowSecs: now,
		headers: {
			[WEBHOOK_TIMESTAMP_HEADER]: String(now),
			[WEBHOOK_SIGNATURE_HEADER]: `${oldSig},${newSig}`,
			[WEBHOOK_EVENT_ID_HEADER]: 'evt_1'
		}
	});
	assert.equal(res.timestamp, now);
	assert.equal(res.eventId, 'evt_1');
});

test('webhooks: verifyWebhookSignature rejects timestamp skew beyond tolerance', async () => {
	const now = 1700000000;
	const body = '{}';
	const sig = await signWebhookPayload('whsec_1', now - 400, body);
	await assert.rejects(
		verifyWebhookSignature({
			payload: body,
			secret: 'whsec_1',
			nowSecs: now,
			toleranceSecs: 300,
			headers: {
				[WEBHOOK_TIMESTAMP_HEADER]: String(now - 400),
				[WEBHOOK_SIGNATURE_HEADER]: sig
			}
		}),
		(e) => e instanceof WebhookSignatureError
	);
});

test('webhooks: createWebhookRouter.handle deduplicates already-processed event IDs', async () => {
	const seen = new Set();
	let calls = 0;
	const router = createWebhookRouter({
		secret: 'whsec_test',
		toleranceSecs: 999999999,
		isEventProcessed: (id) => seen.has(id),
		markEventProcessed: (id) => {
			seen.add(id);
		},
		handlers: {
			'user.created': async () => {
				calls += 1;
			}
		}
	});
	const ts = Math.floor(Date.now() / 1000);
	const raw = JSON.stringify({
		spec_version: '1.0',
		event_id: 'evt_dup',
		event_type: 'user.created',
		occurred_at: new Date().toISOString(),
		aggregate_type: 'application_user',
		aggregate_id: 'u1',
		aggregate_version: 1,
		data: {}
	});
	const sig = await signWebhookPayload('whsec_test', ts, raw);
	const reqHeaders = new Headers({
		[WEBHOOK_EVENT_ID_HEADER]: 'evt_dup',
		[WEBHOOK_TIMESTAMP_HEADER]: String(ts),
		[WEBHOOK_SIGNATURE_HEADER]: sig
	});

	const first = await router.handle({ payload: raw, headers: reqHeaders });
	const second = await router.handle({ payload: raw, headers: reqHeaders });
	assert.equal(first.status, 'processed');
	assert.equal(second.status, 'duplicate');
	assert.equal(calls, 1);
});

test('webhooks: shouldApplyVersion enforces non-decreasing idempotent versions', () => {
	assert.equal(shouldApplyVersion(null, 1), true);
	assert.equal(shouldApplyVersion(3, 4), true);
	assert.equal(shouldApplyVersion(3, 3), true);
	assert.equal(shouldApplyVersion(5, 4), false);
});

test('webhooks: syncUserFromClaims maps both access claims and id token claims', () => {
	const accessProj = syncUserFromClaims({
		iss: 'https://auth.example.test',
		sub: 'u1',
		aud: 'app_1',
		azp: 'pk_test',
		app_user_id: 'au1',
		sid: 'sid_1',
		roles: ['user'],
		permissions: ['read'],
		amr: ['pwd'],
		acr: 'aal1',
		ver: 2,
		iat: 10,
		exp: 20,
		jti: 'j1'
	});
	assert.equal(accessProj.identityVersion, 2);
	assert.deepEqual(accessProj.roles, ['user']);

	const idProj = syncUserFromClaims({
		iss: 'https://auth.example.test',
		sub: 'u1',
		aud: 'client_1',
		auth_time: 10,
		amr: ['pwd'],
		acr: 'aal1',
		email: 'a@b.test',
		email_verified: true,
		name: 'Alice',
		app_user_id: 'au1',
		ver: 3,
		iat: 10,
		exp: 20
	});
	assert.equal(idProj.email, 'a@b.test');
	assert.equal(idProj.emailVerified, true);
	assert.equal(idProj.identityVersion, 3);
});

const webhookEventTypes = [
	'user.created',
	'user.updated',
	'user.deleted',
	'user.suspended',
	'user.email_verified',
	'membership.created',
	'membership.updated',
	'membership.revoked',
	'session.created',
	'session.revoked',
	'role.assigned',
	'role.revoked',
	'organization.created',
	'organization.updated',
	'organization.deleted',
	'organization.member_added',
	'organization.member_updated',
	'organization.member_removed',
	'webhook.test'
];

for (const eventType of webhookEventTypes) {
	test(`webhooks dispatch: handles ${eventType} via typed handler`, async () => {
		let receivedType = '';
		const router = createWebhookRouter({
			secret: 'whsec_matrix',
			toleranceSecs: 999999999,
			handlers: {
				[eventType]: async (evt) => {
					receivedType = evt.event_type;
				}
			}
		});
		const ts = Math.floor(Date.now() / 1000);
		const raw = JSON.stringify({
			spec_version: '1.0',
			event_id: `evt_${eventType}`,
			event_type: eventType,
			occurred_at: new Date().toISOString(),
			aggregate_type: 'application_user',
			aggregate_id: 'agg_1',
			aggregate_version: 1,
			data: {}
		});
		const sig = await signWebhookPayload('whsec_matrix', ts, raw);
		const res = await router.handle({
			payload: raw,
			headers: {
				[WEBHOOK_EVENT_ID_HEADER]: `evt_${eventType}`,
				[WEBHOOK_TIMESTAMP_HEADER]: String(ts),
				[WEBHOOK_SIGNATURE_HEADER]: sig
			}
		});
		assert.equal(res.status, 'processed');
		assert.equal(receivedType, eventType);
	});
}

test('webhooks: router returns ignored when no handler registered and invalidates malformed JSON', async () => {
	const router = createWebhookRouter({
		secret: 'whsec_ign',
		toleranceSecs: 999999999,
		handlers: {}
	});
	const ts = Math.floor(Date.now() / 1000);
	const raw = JSON.stringify({
		spec_version: '1.0',
		event_id: 'evt_unhandled',
		event_type: 'user.created',
		occurred_at: new Date().toISOString(),
		aggregate_type: 'application_user',
		aggregate_id: 'u1',
		aggregate_version: 1,
		data: {}
	});
	const sig = await signWebhookPayload('whsec_ign', ts, raw);
	const out = await router.handle({
		payload: raw,
		headers: {
			[WEBHOOK_EVENT_ID_HEADER]: 'evt_unhandled',
			[WEBHOOK_TIMESTAMP_HEADER]: String(ts),
			[WEBHOOK_SIGNATURE_HEADER]: sig
		}
	});
	assert.equal(out.status, 'ignored');

	const badSig = await signWebhookPayload('whsec_ign', ts, '{broken-json');
	await assert.rejects(
		router.handle({
			payload: '{broken-json',
			headers: {
				[WEBHOOK_TIMESTAMP_HEADER]: String(ts),
				[WEBHOOK_SIGNATURE_HEADER]: badSig
			}
		}),
		(e) => e instanceof WebhookSignatureError
	);
});

const clientEndpoints = [
	['signUp', (c) => c.signUp({ email: 'a@b.test', password: 'Password123!', displayName: 'A' }), '/v1/client/auth/sign-up', { status: 'pending' }],
	['verifyOtp', (c) => c.verifyOtp({ email: 'a@b.test', code: '123456' }), '/v1/client/auth/sign-up/verify', { access_token: 'a', refresh_token: 'r', session_id: 's', expires_in: 900, token_type: 'Bearer', user: { sub: 'u', app_user_id: 'au', email: 'a@b.test', display_name: 'A', email_verified: true, status: 'active', roles: [], permissions: [], version: 1 } }],
	['resendOtp', (c) => c.resendOtp('a@b.test'), '/v1/client/auth/sign-up/resend-otp', { message: 'sent' }],
	['requestPasswordReset', (c) => c.requestPasswordReset('a@b.test'), '/v1/client/auth/password/forgot', { message: 'ok' }],
	['completePasswordReset', (c) => c.completePasswordReset({ token: 'tok', newPassword: 'Password123!' }), '/v1/client/auth/password/reset', { message: 'ok' }],
	['getUser', (c) => c.getUser(), '/v1/client/users/me', { sub: 'u', app_user_id: 'au', email: 'a@b.test', display_name: 'A', email_verified: true, status: 'active', roles: [], permissions: [], version: 1 }],
	['updateProfile', (c) => c.updateProfile({ displayName: 'Alice' }), '/v1/client/users/me', { sub: 'u', app_user_id: 'au', email: 'a@b.test', display_name: 'Alice', email_verified: true, status: 'active', roles: [], permissions: [], version: 2 }],
	['listSessions', (c) => c.listSessions(), '/v1/client/sessions', []],
	['revokeSession', (c) => c.revokeSession('sess-9'), '/v1/client/sessions/sess-9', {}],
	['listOrganizations', (c) => c.listOrganizations(), '/v1/client/organizations', []],
	['createOrganization', (c) => c.createOrganization({ name: 'Org', slug: 'org' }), '/v1/client/organizations', { id: 'o1', slug: 'org', name: 'Org', status: 'active' }],
	['getOrganization', (c) => c.getOrganization('o1'), '/v1/client/organizations/o1', { id: 'o1', slug: 'org', name: 'Org', status: 'active' }],
	['updateOrganization', (c) => c.updateOrganization('o1', { name: 'New' }), '/v1/client/organizations/o1', { id: 'o1', slug: 'org', name: 'New', status: 'active' }],
	['deleteOrganization', (c) => c.deleteOrganization('o1'), '/v1/client/organizations/o1', {}],
	['listOrganizationMembers', (c) => c.listOrganizationMembers('o1'), '/v1/client/organizations/o1/members', []],
	['updateOrganizationMemberRole', (c) => c.updateOrganizationMemberRole('o1', 'm1', 'admin'), '/v1/client/organizations/o1/members/m1', { id: 'm1' }],
	['removeOrganizationMember', (c) => c.removeOrganizationMember('o1', 'm1'), '/v1/client/organizations/o1/members/m1', {}],
	['listOrganizationInvitations', (c) => c.listOrganizationInvitations('o1'), '/v1/client/organizations/o1/invitations', []],
	['createOrganizationInvitation', (c) => c.createOrganizationInvitation('o1', { email: 'inv@b.test' }), '/v1/client/organizations/o1/invitations', { invitation: { id: 'i1' }, invite_token: 't1' }],
	['revokeOrganizationInvitation', (c) => c.revokeOrganizationInvitation('o1', 'i1'), '/v1/client/organizations/o1/invitations/i1', {}],
	['acceptOrganizationInvitation', (c) => c.acceptOrganizationInvitation('tok_1'), '/v1/client/organizations/invitations/accept', { id: 'm1' }],
	['listEmails', (c) => c.listEmails(), '/v1/client/users/me/emails', []],
	['addEmail', (c) => c.addEmail('alt@b.test'), '/v1/client/users/me/emails', { id: 'e1', email: 'alt@b.test', verified: false, is_primary: false }],
	['verifyEmailAddress', (c) => c.verifyEmailAddress({ email: 'alt@b.test', code: '123456' }), '/v1/client/users/me/emails/verify', { id: 'e1', email: 'alt@b.test', verified: true, is_primary: false }],
	['setPrimaryEmail', (c) => c.setPrimaryEmail('e1'), '/v1/client/users/me/emails/e1/primary', { id: 'e1', is_primary: true }],
	['removeEmail', (c) => c.removeEmail('e1'), '/v1/client/users/me/emails/e1', {}],
	['listOAuthAccounts', (c) => c.listOAuthAccounts(), '/v1/client/users/me/oauth-accounts', []],
	['unlinkOAuthAccount', (c) => c.unlinkOAuthAccount('google'), '/v1/client/users/me/oauth-accounts/google', {}],
	['exportAccountData', (c) => c.exportAccountData(), '/v1/client/users/me/export', { exported_at: '2026-01-01T00:00:00Z' }]
];

for (const [name, invoke, expectedPath, payload] of clientEndpoints) {
	test(`client endpoint: ${name} targets ${expectedPath}`, async () => {
		let seenUrl = '';
		const client = createAuthClient({
			publishableKey: 'pk_test_ep',
			issuerUrl: 'https://auth.example.test',
			fetch: async (url) => {
				seenUrl = String(url);
				return new Response(JSON.stringify(payload), { status: 200 });
			}
		});
		client.setSession({ accessToken: 'tok_seed', refreshToken: 'rt_seed', sessionId: 'sid_seed' });
		await invoke(client);
		assert.ok(seenUrl.includes(expectedPath), `Expected ${seenUrl} to contain ${expectedPath}`);
	});
}

test('server: iterateUsersUpdatedSince streams across multi-page cursors cleanly', async () => {
	let pageCalls = 0;
	const server = createAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_1',
		secretKey: 'sk_test_backend',
		fetch: async (url) => {
			pageCalls += 1;
			const parsed = new URL(String(url));
			const cursor = parsed.searchParams.get('cursor');
			if (!cursor) {
				return new Response(
					JSON.stringify({
						data: [{ sub: 'u1', app_user_id: 'au1' }],
						has_more: true,
						next_cursor: 'cur_2'
					}),
					{ status: 200 }
				);
			}
			return new Response(
				JSON.stringify({
					data: [{ sub: 'u2', app_user_id: 'au2' }],
					has_more: false,
					next_cursor: null
				}),
				{ status: 200 }
			);
		}
	});
	const collected = [];
	for await (const user of server.iterateUsersUpdatedSince('2026-01-01T00:00:00Z', { pageSize: 1 })) {
		collected.push(user.sub);
	}
	assert.deepEqual(collected, ['u1', 'u2']);
	assert.equal(pageCalls, 2);
});

test('server: iterateOrganizationsUpdatedSince streams across multi-page cursors cleanly', async () => {
	const server = createAuthServer({
		issuerUrl: 'https://auth.example.test',
		audience: 'app_1',
		secretKey: 'sk_test_backend',
		fetch: async (url) => {
			const cursor = new URL(String(url)).searchParams.get('cursor');
			if (!cursor) {
				return new Response(
					JSON.stringify({
						data: [{ id: 'org1', slug: 'o1' }],
						has_more: true,
						next_cursor: 'next_org'
					}),
					{ status: 200 }
				);
			}
			return new Response(
				JSON.stringify({
					data: [{ id: 'org2', slug: 'o2' }],
					has_more: false,
					next_cursor: null
				}),
				{ status: 200 }
			);
		}
	});
	const orgs = [];
	for await (const org of server.iterateOrganizationsUpdatedSince(undefined, { pageSize: 1 })) {
		orgs.push(org.id);
	}
	assert.deepEqual(orgs, ['org1', 'org2']);
});

const httpStatusMatrix = [400, 401, 403, 404, 409, 422, 500, 502, 503];
for (const status of httpStatusMatrix) {
	test(`parseJsonResponse: status ${status} throws AuthApiError preserving request id`, async () => {
		await assert.rejects(
			parseJsonResponse(
				new Response(
					JSON.stringify({
						error: { code: `ERR_${status}`, message: `Status ${status}` }
					}),
					{ status, headers: { 'x-request-id': `rid-${status}` } }
				)
			),
			(err) =>
				err instanceof AuthApiError &&
				err.status === status &&
				err.code === `ERR_${status}` &&
				err.requestId === `rid-${status}`
		);
	});
}

const encodingLengths = [0, 1, 2, 3, 4, 15, 16, 31, 32, 64, 128];
for (const len of encodingLengths) {
	test(`encoding: base64url + hex roundtrip length=${len}`, () => {
		const bytes = new Uint8Array(len);
		for (let i = 0; i < len; i += 1) {
			bytes[i] = (i * 37 + 13) & 0xff;
		}
		const b64 = bytesToBase64Url(bytes);
		assert.deepEqual(base64UrlToBytes(b64), bytes);
		assert.equal(bytesToHex(bytes).length, len * 2);
		assert.equal(constantTimeEqual(bytes, bytes), true);
	});
}

test('client: subscribe notifies listener on setSession and unsubscribe stops events', () => {
	const client = createAuthClient({
		publishableKey: 'pk_test_sub',
		issuerUrl: 'https://auth.example.test'
	});
	const updates = [];
	const stop = client.subscribe((snap) => updates.push(snap.sessionId));
	client.setSession({ sessionId: 's_1', accessToken: 'at_1' });
	stop();
	client.setSession({ sessionId: 's_2', accessToken: 'at_2' });
	assert.deepEqual(updates, [null, 's_1']);
});

test('client: signOut triggers global end_session URL when global=true and clears local snapshot', async () => {
	const client = createAuthClient({
		publishableKey: 'pk_test_so',
		issuerUrl: 'https://auth.example.test',
		fetch: async () => new Response(JSON.stringify({}), { status: 200 })
	});
	client.setSession({ accessToken: 'at_x', refreshToken: 'rt_x', sessionId: 'sid_x' });
	const out = await client.signOut({
		global: true,
		idTokenHint: 'id_hint',
		postLogoutRedirectUri: 'https://app.test/bye',
		state: 'st_bye'
	});
	assert.equal(client.getSession().accessToken, null);
	assert.ok(out.logoutUrl?.includes('post_logout_redirect_uri='));
});

const idTokenRejectionCases = [
	['wrong issuer', (now, nonce) => ({ iss: 'https://evil.test', sub: 'u1', aud: 'app_1', exp: now + 300, iat: now, auth_time: now, nonce }), undefined],
	['wrong audience', (now, nonce) => ({ iss: 'https://auth.example.test', sub: 'u1', aud: 'other_app', exp: now + 300, iat: now, auth_time: now, nonce }), undefined],
	['expired id token', (now, nonce) => ({ iss: 'https://auth.example.test', sub: 'u1', aud: 'app_1', exp: now - 120, iat: now - 300, auth_time: now - 300, nonce }), undefined],
	['wrong nonce', (now) => ({ iss: 'https://auth.example.test', sub: 'u1', aud: 'app_1', exp: now + 300, iat: now, auth_time: now, nonce: 'wrong' }), { expectedNonce: 'expected' }],
	['missing nonce when expectedNonce supplied', (now) => ({ iss: 'https://auth.example.test', sub: 'u1', aud: 'app_1', exp: now + 300, iat: now, auth_time: now }), { expectedNonce: 'expected' }]
];

for (const [label, buildPayload, opts] of idTokenRejectionCases) {
	test(`server verifyIdToken rejects: ${label}`, async () => {
		const key = await generateKey('k-id-matrix');
		const now = Math.floor(Date.now() / 1000);
		const jwt = await signJwt(key, buildPayload(now, 'expected'), { typ: 'JWT' });
		const server = createAuthServer({
			issuerUrl: 'https://auth.example.test',
			audience: 'app_1',
			fetch: async () => new Response(JSON.stringify({ keys: [key.jwk] }), { status: 200 })
		});
		await assert.rejects(server.verifyIdToken(jwt, opts));
	});
}

const permPermutations = [
	[['admin'], ['p1'], 'org1', 'owner', ['op1'], { role: 'admin', orgId: 'org1' }, true],
	[['member'], ['p1'], 'org1', 'member', ['op1'], { permission: 'op1', orgId: 'org1' }, true],
	[['member'], ['p1'], 'org1', 'member', ['op1'], { permission: 'op1', orgId: 'org2' }, false],
	[['member'], ['p1'], undefined, undefined, [], { role: 'member' }, true],
	[['member'], ['p1'], undefined, undefined, ['op1'], { permission: 'op1' }, false],
	[['member'], ['p1'], 'org1', 'admin', ['op1'], { role: 'admin', permission: 'op1', orgId: 'org1' }, true],
	[['member'], ['p1'], 'org1', 'admin', ['op1'], { role: 'owner', permission: 'op1', orgId: 'org1' }, false],
	[['member'], ['p1', 'global:x'], 'org1', 'member', [], { permission: 'global:x', orgId: 'org2' }, true]
];

for (let idx = 0; idx < permPermutations.length; idx += 1) {
	const [roles, permissions, org_id, org_role, org_permissions, check, expected] = permPermutations[idx];
	test(`hasPermission matrix permutation #${idx + 1}`, () => {
		assert.equal(
			hasPermission({ roles, permissions, org_id, org_role, org_permissions }, check),
			expected
		);
	});
}

const redirectInvalidCases = [
	'not-a-callback-url',
	'https://app.example.test/callback?error=access_denied&error_description=User+denied',
	'https://app.example.test/callback?code=c1',
	'https://app.example.test/callback?state=s1'
];

for (const badUrl of redirectInvalidCases) {
	test(`client handleRedirectCallback rejects invalid callback: ${badUrl.slice(0, 48)}`, async () => {
		const client = createAuthClient({
			publishableKey: 'pk_test_cb',
			issuerUrl: 'https://auth.example.test',
			clientId: 'client_1',
			redirectUri: 'https://app.example.test/callback'
		});
		await assert.rejects(client.handleRedirectCallback(badUrl));
	});
}
