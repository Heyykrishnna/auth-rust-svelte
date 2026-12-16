import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthSdkError } from '@secure-auth/core';
import {
	canAccess,
	createReactAuth
} from '../dist/index.js';

function createMockRuntime() {
	const contextStack = new Map();
	let hookIndex = 0;
	let hooks = [];
	const runtime = {
		Fragment: Symbol('Fragment'),
		createContext(defaultValue) {
			const ctx = { _currentValue: defaultValue, Provider: null };
			ctx.Provider = ({ value, children }) => {
				contextStack.set(ctx, value);
				return { type: 'Provider', props: { value, children } };
			};
			return ctx;
		},
		useContext(ctx) {
			return contextStack.has(ctx) ? contextStack.get(ctx) : ctx._currentValue;
		},
		useState(initial) {
			const idx = hookIndex++;
			if (!(idx in hooks)) {
				hooks[idx] = typeof initial === 'function' ? initial() : initial;
			}
			const set = (next) => {
				hooks[idx] = typeof next === 'function' ? next(hooks[idx]) : next;
			};
			return [hooks[idx], set];
		},
		useEffect(eff) {
			eff();
		},
		useMemo(factory) {
			return factory();
		},
		createElement(type, props, ...children) {
			return {
				type,
				props: { ...(props ?? {}), children: children.length === 1 ? children[0] : children }
			};
		}
	};
	return {
		runtime,
		render(fn, props) {
			hookIndex = 0;
			hooks = [];
			const out = fn(props);
			if (out && typeof out.type === 'function') {
				return out.type(out.props);
			}
			return out;
		}
	};
}

const canAccessCases = [
	['denies unauthenticated user', { isSignedIn: false, roles: ['admin'], permissions: ['*'] }, { permission: 'users:read' }, false],
	['allows matching permission', { isSignedIn: true, roles: [], permissions: ['users:read'], orgPermissions: [] }, { permission: 'users:read' }, true],
	['denies ungranted permission', { isSignedIn: true, roles: [], permissions: ['users:read'], orgPermissions: [] }, { permission: 'users:delete' }, false],
	['allows matching role', { isSignedIn: true, roles: ['owner'], permissions: [], orgPermissions: [] }, { role: 'owner' }, true],
	['allows active org permission on matching org', { isSignedIn: true, activeOrgId: 'org_1', orgRole: 'member', orgPermissions: ['org:read'], roles: [], permissions: [] }, { permission: 'org:read', orgId: 'org_1' }, true],
	['denies org permission on different org', { isSignedIn: true, activeOrgId: 'org_1', orgRole: 'member', orgPermissions: ['org:read'], roles: [], permissions: [] }, { permission: 'org:read', orgId: 'org_2' }, false],
	['allows without explicit check if signed in', { isSignedIn: true, roles: [], permissions: [], orgPermissions: [] }, undefined, true]
];

for (const [label, state, check, expected] of canAccessCases) {
	test(`react canAccess: ${label}`, () => {
		assert.equal(canAccess(state, check), expected);
	});
}

test('react: hooks throw MISSING_PROVIDER when rendered outside AuthProvider', () => {
	const { runtime } = createMockRuntime();
	const sdk = createReactAuth(runtime);
	for (const hook of [sdk.useAuth, sdk.useUser, sdk.useSession, sdk.usePermissions, sdk.useOrganization, sdk.useOrganizationList]) {
		assert.throws(() => hook(), (e) => e instanceof AuthSdkError && e.code === 'MISSING_PROVIDER');
	}
});

test('react: AuthProvider exposes signed-in hooks, org context, and Protect/SignedIn/SignedOut gates', () => {
	const { runtime, render } = createMockRuntime();
	const sdk = createReactAuth(runtime);

	const el = render(sdk.AuthProvider, {
		config: {
			issuerUrl: 'https://auth.example.test',
			publishableKey: 'pk_test_react',
			clientId: 'client_react',
			redirectUri: 'https://app.test/callback',
			fetch: async () => new Response(JSON.stringify([]), { status: 200 })
		},
		initialState: {
			isLoaded: true,
			isSignedIn: true,
			sessionId: 'sid_r_1',
			activeOrgId: 'org_r_1',
			orgSlug: 'beta',
			orgRole: 'admin',
			orgPermissions: ['billing:read'],
			roles: ['user'],
			permissions: ['profile:read'],
			user: {
				id: 'au_r_1',
				sub: 'u_r_1',
				email: 'react@example.test',
				display_name: 'React Dev',
				email_verified: true,
				roles: ['user'],
				permissions: ['profile:read'],
				metadata: {}
			},
			organizations: [
				{
					organization: { id: 'org_r_1', slug: 'beta', name: 'Beta Corp', status: 'active' },
					member_id: 'mem_1',
					roles: ['admin'],
					status: 'active',
					joined_at: '2026-01-01T00:00:00Z'
				}
			]
		}
	});
	assert.equal(el.type, 'Provider');

	assert.equal(sdk.useSession().sessionId, 'sid_r_1');
	assert.equal(sdk.useUser().user.email, 'react@example.test');
	assert.equal(sdk.usePermissions().hasPermission('billing:read'), true);
	assert.equal(sdk.useOrganization().orgSlug, 'beta');
	assert.equal(sdk.useOrganizationList().organizations.length, 1);

	const allowed = sdk.Protect({ permission: 'billing:read', orgId: 'org_r_1', children: 'secret' });
	assert.equal(allowed.props.children, 'secret');
	const denied = sdk.Protect({ permission: 'billing:write', fallback: 'blocked', children: 'secret' });
	assert.equal(denied.props.children, 'blocked');
	assert.equal(sdk.SignedOut({ children: 'login' }), null);
	assert.equal(sdk.SignedIn({ children: 'app' }).props.children, 'app');
});

test('react: SignedIn returns null and SignedOut renders when signed out', () => {
	const { runtime, render } = createMockRuntime();
	const sdk = createReactAuth(runtime);
	render(sdk.AuthProvider, {
		config: {
			issuerUrl: 'https://auth.example.test',
			publishableKey: 'pk_test_react',
			fetch: async () => new Response(JSON.stringify([]), { status: 200 })
		},
		initialState: { isLoaded: true, isSignedIn: false }
	});
	assert.equal(sdk.SignedIn({ children: 'secret' }), null);
	assert.equal(sdk.SignedOut({ children: 'welcome' }).props.children, 'welcome');
	assert.equal(sdk.UserButton(), null);
	assert.equal(sdk.OrganizationSwitcher(), null);
});

test('react: headless components render SignIn, SignUp, UserButton, OrganizationSwitcher, and OrganizationProfile', () => {
	const { runtime, render } = createMockRuntime();
	const sdk = createReactAuth(runtime);
	render(sdk.AuthProvider, {
		config: {
			issuerUrl: 'https://auth.example.test',
			publishableKey: 'pk_test_react',
			fetch: async () => new Response(JSON.stringify([]), { status: 200 })
		},
		initialState: {
			isLoaded: true,
			isSignedIn: true,
			activeOrgId: 'org_r_1',
			orgRole: 'owner',
			user: {
				id: 'au1',
				sub: 'u1',
				email: 'u@example.test',
				display_name: 'User One',
				email_verified: true,
				roles: [],
				permissions: [],
				metadata: {}
			},
			organizations: [
				{
					organization: { id: 'org_r_1', slug: 'beta', name: 'Beta Corp', status: 'active' },
					member_id: 'mem_1',
					roles: ['owner'],
					status: 'active',
					joined_at: '2026-01-01T00:00:00Z'
				}
			]
		}
	});
	assert.ok(sdk.SignIn());
	assert.ok(sdk.SignUp());
	assert.ok(sdk.UserButton());
	assert.ok(sdk.OrganizationSwitcher());
	assert.ok(sdk.OrganizationProfile());
});
