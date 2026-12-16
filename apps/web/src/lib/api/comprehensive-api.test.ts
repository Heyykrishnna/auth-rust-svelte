import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from './client';
import { authApi } from './auth';
import { controlApi } from './control';
import { developerSecurityApi, supportsPasskeys } from './developer-security';
import { portalApi } from './portal';
import { securityApi } from './security';
import { sessionsApi } from './sessions';
import { usersApi } from './users';

afterEach(() => {
  vi.restoreAllMocks();
  document.cookie = 'csrf_token=; max-age=0; path=/';
});

describe('ApiError and apiClient transport behavior', () => {
  it('ApiError extracts nested error.code when present', () => {
    const err = new ApiError(401, 'Enter 2FA', {
      error: { code: 'SECOND_FACTOR_REQUIRED', message: 'Enter 2FA' }
    });
    expect(err.status).toBe(401);
    expect(err.code).toBe('SECOND_FACTOR_REQUIRED');
    expect(err.message).toBe('Enter 2FA');
    expect(err.name).toBe('ApiError');
  });

  it('ApiError leaves code undefined when body is string or missing code', () => {
    expect(new ApiError(500, 'Down', 'plain error').code).toBeUndefined();
    expect(new ApiError(400, 'Bad', { detail: 'x' }).code).toBeUndefined();
  });

  it('injects Authorization Bearer token and x-csrf-token cookie header', async () => {
    document.cookie = 'csrf_token=csrf%2Bval%3D1; path=/';
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const customFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init: init ?? {} });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    });

    const res = await apiClient.post<{ ok: boolean }>(
      '/api/test',
      { hello: 'world' },
      { token: 'tok-123', customFetch: customFetch as unknown as typeof fetch }
    );

    expect(res.ok).toBe(true);
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer tok-123');
    expect(headers['x-csrf-token']).toBe('csrf+val=1');
    expect(headers['Content-Type']).toBe('application/json');
    expect(calls[0]!.init.credentials).toBe('include');
  });

  it('explicit x-csrf-token option takes precedence over document cookie', async () => {
    document.cookie = 'csrf_token=cookie_val; path=/';
    let capturedHeaders: Record<string, string> = {};
    const customFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      return new Response(null, { status: 204 });
    });

    const out = await apiClient.delete('/api/items/1', {
      headers: { 'x-csrf-token': 'explicit_csrf' },
      customFetch: customFetch as unknown as typeof fetch
    });
    expect(out).toBeUndefined();
    expect(capturedHeaders['x-csrf-token']).toBe('explicit_csrf');
  });

  it.each([
    [
      'nested error.message envelope',
      422,
      'application/json',
      JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'Slug taken' } }),
      'Slug taken',
      'VALIDATION_ERROR'
    ],
    [
      'top-level error string',
      400,
      'application/json',
      JSON.stringify({ error: 'Bad syntax' }),
      'Bad syntax',
      undefined
    ],
    [
      'top-level message string',
      403,
      'application/json',
      JSON.stringify({ message: 'Forbidden action' }),
      'Forbidden action',
      undefined
    ],
    ['plain text error body', 502, 'text/plain', 'Upstream offline', 'Upstream offline', undefined],
    [
      'html error page falls back to status text',
      500,
      'text/html; charset=utf-8',
      '<html>500</html>',
      'HTTP 500 Internal Error',
      undefined
    ]
  ])(
    'parses %s accurately',
    async (_label, status, contentType, body, expectedMsg, expectedCode) => {
      const customFetch = vi.fn(
        async () =>
          new Response(body, {
            status,
            statusText: 'Internal Error',
            headers: { 'content-type': contentType }
          })
      );

      await expect(
        apiClient.get('/api/fail', { customFetch: customFetch as unknown as typeof fetch })
      ).rejects.toMatchObject({
        status,
        message: expectedMsg,
        code: expectedCode
      });
    }
  );
});

describe('authApi complete endpoint coverage', () => {
  it.each([
    [
      'register',
      () => authApi.register({ email: 'a@b.test', password: 'Password123!', display_name: 'A' }),
      'post',
      '/api/auth/register'
    ],
    [
      'login with MFA',
      () =>
        authApi.login({
          email: 'a@b.test',
          password: 'Password123!',
          second_factor_code: '654321'
        }),
      'post',
      '/api/auth/login'
    ],
    ['logout', () => authApi.logout(), 'post', '/api/auth/logout'],
    ['refresh', () => authApi.refresh({ refresh_token: 'rt' }), 'post', '/api/auth/refresh'],
    ['me', () => authApi.me(), 'get', '/api/auth/me'],
    [
      'updateProfile',
      () => authApi.updateProfile({ display_name: 'New' }),
      'put',
      '/api/users/profile'
    ],
    ['listSessions', () => authApi.listSessions(), 'get', '/api/sessions'],
    ['revokeSession', () => authApi.revokeSession('sess_1'), 'delete', '/api/sessions/sess_1'],
    ['getOidcUrl', () => authApi.getOidcUrl('google'), 'get', '/api/auth/oidc/google'],
    [
      'oidcCallback',
      () => authApi.oidcCallback('github', 'c1', 's1'),
      'post',
      '/api/auth/oidc/github/callback'
    ],
    [
      'forgotPassword',
      () => authApi.forgotPassword({ email: 'a@b.test' }),
      'post',
      '/api/auth/forgot-password'
    ],
    [
      'resetPassword',
      () => authApi.resetPassword({ token: 'tok', new_password: 'Password123!' }),
      'post',
      '/api/auth/reset-password'
    ],
    ['verifyCode', () => authApi.verifyCode({ code: '123456' }), 'post', '/api/auth/verify-code'],
    ['health', () => authApi.health(), 'get', '/health']
  ] as const)('authApi.%s calls expected route', async (_name, invoke, method, expectedPath) => {
    const spy = vi.spyOn(apiClient, method).mockResolvedValueOnce({} as never);
    await invoke();
    expect(spy.mock.calls[0]?.[0]).toBe(expectedPath);
  });

  it('verifyRegisterOtp fetches CSRF token first before posting', async () => {
    const getSpy = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ csrf_token: 'tok_reg' } as never);
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({} as never);
    await authApi.verifyRegisterOtp({ email: 'a@b.test', code: '111222' });
    expect(getSpy).toHaveBeenCalledWith('/api/auth/csrf', { customFetch: undefined });
    expect(postSpy).toHaveBeenCalledWith(
      '/api/auth/register/verify',
      { email: 'a@b.test', code: '111222' },
      { headers: { 'x-csrf-token': 'tok_reg' } }
    );
  });

  it('resendRegisterOtp fetches CSRF token first before posting', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ csrf_token: 'tok_resend' } as never);
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({} as never);
    await authApi.resendRegisterOtp({ email: 'a@b.test' });
    expect(postSpy).toHaveBeenCalledWith(
      '/api/auth/register/resend-otp',
      { email: 'a@b.test' },
      { headers: { 'x-csrf-token': 'tok_resend' } }
    );
  });
});

describe('portalApi and developerSecurityApi and users/sessionsApi coverage', () => {
  it.each([
    [
      'getTransaction',
      () => portalApi.getTransaction('tx/1'),
      'get',
      '/oauth2/portal/transactions/tx%2F1'
    ],
    [
      'login with second_factor_code',
      () =>
        portalApi.login('tx1', {
          csrf_token: 'c',
          email: 'a@b.test',
          password: 'p',
          second_factor_code: '999888'
        }),
      'post',
      '/oauth2/portal/transactions/tx1/login'
    ],
    [
      'signUp',
      () =>
        portalApi.signUp('tx1', {
          csrf_token: 'c',
          email: 'a@b.test',
          password: 'p',
          display_name: 'A'
        }),
      'post',
      '/oauth2/portal/transactions/tx1/sign-up'
    ],
    [
      'verifySignUp',
      () => portalApi.verifySignUp('tx1', { csrf_token: 'c', email: 'a@b.test', code: '123456' }),
      'post',
      '/oauth2/portal/transactions/tx1/sign-up/verify'
    ],
    [
      'submitConsent',
      () => portalApi.submitConsent('tx1', { csrf_token: 'c', approved: true }),
      'post',
      '/oauth2/portal/transactions/tx1/consent'
    ],
    ['getAccount', () => portalApi.getAccount(), 'get', '/oauth2/portal/account'],
    [
      'revokeSsoSession',
      () => portalApi.revokeSsoSession('sso/2'),
      'post',
      '/oauth2/portal/sessions/sso%2F2/revoke'
    ],
    ['logout', () => portalApi.logout({ global: true }), 'post', '/oauth2/logout']
  ] as const)('portalApi.%s routes properly', async (_name, invoke, method, expectedPath) => {
    const spy = vi.spyOn(apiClient, method).mockResolvedValueOnce({} as never);
    await invoke();
    expect(spy.mock.calls[0]?.[0]).toBe(expectedPath);
  });

  it.each([
    [
      'verifyPassword',
      () => developerSecurityApi.verifyPassword('pw', '123456'),
      'post',
      '/v1/control/auth/security/step-up'
    ],
    [
      'removePasskey',
      () => developerSecurityApi.removePasskey('pk/1'),
      'delete',
      '/v1/control/auth/security/passkeys/pk%2F1'
    ],
    [
      'beginTotp',
      () => developerSecurityApi.beginTotp(),
      'post',
      '/v1/control/auth/security/totp/start'
    ],
    [
      'confirmTotp',
      () => developerSecurityApi.confirmTotp('123456'),
      'post',
      '/v1/control/auth/security/totp/finish'
    ],
    [
      'removeAuthenticator',
      () => developerSecurityApi.removeAuthenticator(),
      'delete',
      '/v1/control/auth/security/totp'
    ],
    [
      'rotateBackupCodes',
      () => developerSecurityApi.rotateBackupCodes(),
      'post',
      '/v1/control/auth/security/backup-codes'
    ],
    [
      'trustBrowser',
      () => developerSecurityApi.trustBrowser('Chrome'),
      'post',
      '/v1/control/auth/security/devices'
    ],
    [
      'forgetBrowser',
      () => developerSecurityApi.forgetBrowser('dev/1'),
      'delete',
      '/v1/control/auth/security/devices/dev%2F1'
    ],
    [
      'setNotifications',
      () =>
        developerSecurityApi.setNotifications({
          notify_new_sign_in: true,
          notify_suspicious_sign_in: true
        }),
      'patch',
      '/v1/control/auth/security/notifications'
    ],
    [
      'requestRecovery',
      () => developerSecurityApi.requestRecovery('d@b.test'),
      'post',
      '/v1/control/auth/forgot-password'
    ],
    [
      'resetPassword',
      () => developerSecurityApi.resetPassword('tok', 'Password123!'),
      'post',
      '/v1/control/auth/reset-password'
    ]
  ] as const)(
    'developerSecurityApi.%s hits expected control security path',
    async (_name, invoke, method, expectedPath) => {
      const spy = vi.spyOn(apiClient, method).mockResolvedValueOnce({} as never);
      await invoke();
      expect(spy.mock.calls[0]?.[0]).toBe(expectedPath);
    }
  );

  it('supportsPasskeys returns boolean safely in jsdom environment', () => {
    expect(typeof supportsPasskeys()).toBe('boolean');
  });

  it('usersApi and sessionsApi and securityApi routes match contract', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue([] as never);
    const delSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue(undefined as never);
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({} as never);

    await usersApi.listUsers();
    expect(getSpy.mock.calls[0]?.[0]).toBe('/api/users');
    await usersApi.deleteUser('usr-9');
    expect(delSpy.mock.calls[0]?.[0]).toBe('/api/users/usr-9');
    await sessionsApi.listSessions();
    expect(getSpy.mock.calls[1]?.[0]).toBe('/api/sessions');
    await sessionsApi.revokeSession('s-9');
    expect(delSpy.mock.calls[1]?.[0]).toBe('/api/sessions/s-9');
    await securityApi.getRecoveryStatus();
    expect(getSpy).toHaveBeenCalledWith('/api/users/security/recovery');
    await securityApi.generateBackupCodes('step-tok');
    expect(postSpy).toHaveBeenCalledWith(
      '/api/users/security/backup-codes/generate',
      {},
      { headers: { 'x-step-up-token': 'step-tok' } }
    );
  });
});

describe('controlApi complete matrix coverage', () => {
  it.each([
    [
      'signUp',
      () => controlApi.signUp({ email: 'd@b.test', password: 'p', display_name: 'D' }),
      'post',
      '/v1/control/auth/sign-up'
    ],
    [
      'signIn',
      () => controlApi.signIn({ email: 'd@b.test', password: 'p', second_factor_code: '123456' }),
      'post',
      '/v1/control/auth/sign-in'
    ],
    ['signOut', () => controlApi.signOut(), 'post', '/v1/control/auth/sign-out'],
    ['me', () => controlApi.me(), 'get', '/v1/control/auth/me'],
    [
      'changePassword',
      () => controlApi.changePassword({ current_password: 'old', new_password: 'new' }),
      'post',
      '/v1/control/auth/change-password'
    ],
    ['securityOverview', () => controlApi.securityOverview(), 'get', '/v1/control/auth/security'],
    [
      'revokeDeveloperSession',
      () => controlApi.revokeDeveloperSession('ds/1'),
      'delete',
      '/v1/control/auth/security/sessions/ds%2F1'
    ],
    ['listWorkspaces', () => controlApi.listWorkspaces(), 'get', '/v1/control/workspaces'],
    [
      'createWorkspace',
      () => controlApi.createWorkspace({ name: 'WS', slug: 'ws' }),
      'post',
      '/v1/control/workspaces'
    ],
    [
      'updateWorkspace',
      () => controlApi.updateWorkspace('w1', { name: 'WS2' }),
      'patch',
      '/v1/control/workspaces/w1'
    ],
    [
      'listWorkspaceMembers',
      () => controlApi.listWorkspaceMembers('w1'),
      'get',
      '/v1/control/workspaces/w1/members'
    ],
    [
      'addWorkspaceMember',
      () => controlApi.addWorkspaceMember('w1', { email: 'm@b.test', role: 'developer' }),
      'post',
      '/v1/control/workspaces/w1/members'
    ],
    [
      'updateWorkspaceMemberRole',
      () => controlApi.updateWorkspaceMemberRole('w1', 'm1', 'admin'),
      'patch',
      '/v1/control/workspaces/w1/members/m1'
    ],
    [
      'removeWorkspaceMember',
      () => controlApi.removeWorkspaceMember('w1', 'm1'),
      'delete',
      '/v1/control/workspaces/w1/members/m1'
    ],
    [
      'listApplications all',
      () => controlApi.listApplications(),
      'get',
      '/v1/control/applications'
    ],
    [
      'listApplications filtered',
      () => controlApi.listApplications('w 1'),
      'get',
      '/v1/control/applications?workspace_id=w%201'
    ],
    [
      'createApplication',
      () => controlApi.createApplication({ workspace_id: 'w1', name: 'App', slug: 'app' }),
      'post',
      '/v1/control/applications'
    ],
    [
      'updateApplication',
      () => controlApi.updateApplication('a1', { status: 'active' }),
      'patch',
      '/v1/control/applications/a1'
    ],
    [
      'deleteApplication',
      () => controlApi.deleteApplication('a1'),
      'delete',
      '/v1/control/applications/a1'
    ],
    [
      'getOverview',
      () => controlApi.getOverview('a1', 'production'),
      'get',
      '/v1/control/applications/a1/environments/production/overview'
    ],
    [
      'updateEnvironment',
      () => controlApi.updateEnvironment('a1', 'development', { require_mfa: true }),
      'patch',
      '/v1/control/applications/a1/environments/development'
    ],
    [
      'listOAuthProviders',
      () => controlApi.listOAuthProviders('a1', 'development'),
      'get',
      '/v1/control/applications/a1/environments/development/oauth-providers'
    ],
    [
      'getUserDetail',
      () => controlApi.getUserDetail('a1', 'development', 'u1'),
      'get',
      '/v1/control/applications/a1/environments/development/users/u1'
    ],
    [
      'updateUserMetadata',
      () => controlApi.updateUserMetadata('a1', 'development', 'u1', { external_id: 'e1' }),
      'patch',
      '/v1/control/applications/a1/environments/development/users/u1/metadata'
    ],
    [
      'updateUserRole',
      () =>
        controlApi.updateUserRole('a1', 'development', 'u1', { role: 'admin', action: 'assign' }),
      'post',
      '/v1/control/applications/a1/environments/development/users/u1/roles'
    ],
    [
      'suspendUser',
      () => controlApi.suspendUser('a1', 'development', 'u1', 'abuse'),
      'post',
      '/v1/control/applications/a1/environments/development/users/u1/suspend'
    ],
    [
      'restoreUser',
      () => controlApi.restoreUser('a1', 'development', 'u1'),
      'post',
      '/v1/control/applications/a1/environments/development/users/u1/restore'
    ],
    [
      'triggerPasswordReset',
      () => controlApi.triggerPasswordReset('a1', 'development', 'u1'),
      'post',
      '/v1/control/applications/a1/environments/development/users/u1/password-reset'
    ],
    [
      'revokeAllUserSessions',
      () => controlApi.revokeAllUserSessions('a1', 'development', 'u1'),
      'post',
      '/v1/control/applications/a1/environments/development/users/u1/sessions/revoke-all'
    ],
    [
      'revokeSession',
      () => controlApi.revokeSession('a1', 'development', 's1'),
      'delete',
      '/v1/control/applications/a1/environments/development/sessions/s1'
    ],
    [
      'listCredentials',
      () => controlApi.listCredentials('a1', 'development'),
      'get',
      '/v1/control/applications/a1/environments/development/credentials'
    ],
    [
      'createCredential',
      () =>
        controlApi.createCredential('a1', 'development', {
          credential_type: 'secret',
          name: 'Backend'
        }),
      'post',
      '/v1/control/applications/a1/environments/development/credentials'
    ],
    [
      'rotateCredential',
      () => controlApi.rotateCredential('a1', 'development', 'c1'),
      'post',
      '/v1/control/applications/a1/environments/development/credentials/c1/rotate'
    ],
    [
      'revokeCredential',
      () => controlApi.revokeCredential('a1', 'development', 'c1'),
      'delete',
      '/v1/control/applications/a1/environments/development/credentials/c1'
    ],
    [
      'listDomains',
      () => controlApi.listDomains('a1', 'development'),
      'get',
      '/v1/control/applications/a1/environments/development/domains'
    ],
    [
      'createDomain',
      () =>
        controlApi.createDomain('a1', 'development', {
          domain: 'auth.app.test',
          allowed_origins: ['http://localhost:5173'],
          redirect_uris: ['http://localhost:5173/cb']
        }),
      'post',
      '/v1/control/applications/a1/environments/development/domains'
    ],
    [
      'deleteDomain',
      () => controlApi.deleteDomain('a1', 'development', 'd1'),
      'delete',
      '/v1/control/applications/a1/environments/development/domains/d1'
    ],
    [
      'listWebhooks',
      () => controlApi.listWebhooks('a1', 'development'),
      'get',
      '/v1/control/applications/a1/environments/development/webhooks'
    ],
    [
      'createWebhook',
      () =>
        controlApi.createWebhook('a1', 'development', {
          url: 'https://hooks.app.test',
          description: 'Main',
          subscribed_events: ['user.created']
        }),
      'post',
      '/v1/control/applications/a1/environments/development/webhooks'
    ],
    [
      'getAnalytics',
      () => controlApi.getAnalytics('a1', 'production', '30d'),
      'get',
      '/v1/control/applications/a1/environments/production/analytics?window=30d'
    ],
    [
      'listOrganizations',
      () => controlApi.listOrganizations('a1', 'development', { q: 'acme', limit: 10 }),
      'get',
      '/v1/control/applications/a1/environments/development/organizations?q=acme&limit=10'
    ]
  ] as const)('controlApi.%s routes cleanly', async (_name, invoke, method, expectedPath) => {
    const spy = vi.spyOn(apiClient, method).mockResolvedValueOnce({} as never);
    await invoke();
    expect(spy.mock.calls[0]?.[0]).toBe(expectedPath);
  });
});

describe('controlApi extended org, role, permission, webhook, and user API coverage', () => {
  it.each([
    [
      'updateWebhook',
      () => controlApi.updateWebhook('a1', 'development', 'w1', { status: 'paused' }),
      'patch',
      '/v1/control/applications/a1/environments/development/webhooks/w1'
    ],
    [
      'deleteWebhook',
      () => controlApi.deleteWebhook('a1', 'development', 'w1'),
      'delete',
      '/v1/control/applications/a1/environments/development/webhooks/w1'
    ],
    [
      'rotateWebhookSecret',
      () => controlApi.rotateWebhookSecret('a1', 'development', 'w1', 48),
      'post',
      '/v1/control/applications/a1/environments/development/webhooks/w1/rotate-secret'
    ],
    [
      'sendTestWebhook',
      () => controlApi.sendTestWebhook('a1', 'development', 'w1'),
      'post',
      '/v1/control/applications/a1/environments/development/webhooks/w1/test'
    ],
    [
      'listWebhookDeliveries',
      () => controlApi.listWebhookDeliveries('a1', 'development', 'w1', 25),
      'get',
      '/v1/control/applications/a1/environments/development/webhooks/w1/deliveries?limit=25'
    ],
    [
      'replayWebhookDelivery',
      () => controlApi.replayWebhookDelivery('a1', 'development', 'w1', 'del1'),
      'post',
      '/v1/control/applications/a1/environments/development/webhooks/w1/deliveries/del1/replay'
    ],
    [
      'createOrganization',
      () => controlApi.createOrganization('a1', 'development', { name: 'Acme', slug: 'acme' }),
      'post',
      '/v1/control/applications/a1/environments/development/organizations'
    ],
    [
      'updateOrganization',
      () => controlApi.updateOrganization('a1', 'development', 'o1', { name: 'Acme2' }),
      'patch',
      '/v1/control/applications/a1/environments/development/organizations/o1'
    ],
    [
      'deleteOrganization',
      () => controlApi.deleteOrganization('a1', 'development', 'o1'),
      'delete',
      '/v1/control/applications/a1/environments/development/organizations/o1'
    ],
    [
      'listOrganizationMembers',
      () => controlApi.listOrganizationMembers('a1', 'development', 'o1'),
      'get',
      '/v1/control/applications/a1/environments/development/organizations/o1/members'
    ],
    [
      'addOrganizationMember',
      () =>
        controlApi.addOrganizationMember('a1', 'development', 'o1', {
          application_user_id: 'au1',
          role_slug: 'member'
        }),
      'post',
      '/v1/control/applications/a1/environments/development/organizations/o1/members'
    ],
    [
      'updateOrganizationMemberRole',
      () => controlApi.updateOrganizationMemberRole('a1', 'development', 'o1', 'm1', 'admin'),
      'patch',
      '/v1/control/applications/a1/environments/development/organizations/o1/members/m1'
    ],
    [
      'removeOrganizationMember',
      () => controlApi.removeOrganizationMember('a1', 'development', 'o1', 'm1'),
      'delete',
      '/v1/control/applications/a1/environments/development/organizations/o1/members/m1'
    ],
    [
      'listOrganizationInvitations',
      () => controlApi.listOrganizationInvitations('a1', 'development', 'o1'),
      'get',
      '/v1/control/applications/a1/environments/development/organizations/o1/invitations'
    ],
    [
      'createOrganizationInvitation',
      () =>
        controlApi.createOrganizationInvitation('a1', 'development', 'o1', {
          email: 'u@b.test',
          role_slug: 'member'
        }),
      'post',
      '/v1/control/applications/a1/environments/development/organizations/o1/invitations'
    ],
    [
      'revokeOrganizationInvitation',
      () => controlApi.revokeOrganizationInvitation('a1', 'development', 'o1', 'i1'),
      'delete',
      '/v1/control/applications/a1/environments/development/organizations/o1/invitations/i1'
    ],
    [
      'listEnvironmentPermissions',
      () => controlApi.listEnvironmentPermissions('a1', 'development'),
      'get',
      '/v1/control/applications/a1/environments/development/permissions'
    ],
    [
      'createEnvironmentPermission',
      () => controlApi.createEnvironmentPermission('a1', 'development', { slug: 'docs:edit' }),
      'post',
      '/v1/control/applications/a1/environments/development/permissions'
    ],
    [
      'deleteEnvironmentPermission',
      () => controlApi.deleteEnvironmentPermission('a1', 'development', 'p1'),
      'delete',
      '/v1/control/applications/a1/environments/development/permissions/p1'
    ],
    [
      'listEnvironmentRoles',
      () => controlApi.listEnvironmentRoles('a1', 'development'),
      'get',
      '/v1/control/applications/a1/environments/development/roles'
    ],
    [
      'createEnvironmentRole',
      () =>
        controlApi.createEnvironmentRole('a1', 'development', {
          slug: 'editor',
          name: 'Editor',
          scope: 'application',
          permissions: ['docs:edit']
        }),
      'post',
      '/v1/control/applications/a1/environments/development/roles'
    ],
    [
      'updateEnvironmentRole',
      () => controlApi.updateEnvironmentRole('a1', 'development', 'r1', { name: 'Senior Editor' }),
      'patch',
      '/v1/control/applications/a1/environments/development/roles/r1'
    ],
    [
      'deleteEnvironmentRole',
      () => controlApi.deleteEnvironmentRole('a1', 'development', 'r1'),
      'delete',
      '/v1/control/applications/a1/environments/development/roles/r1'
    ],
    [
      'refreshAnalytics',
      () => controlApi.refreshAnalytics('a1', 'production', '24h'),
      'post',
      '/v1/control/applications/a1/environments/production/analytics/refresh?window=24h'
    ]
  ] as const)('controlApi.%s routes cleanly', async (_name, invoke, method, expectedPath) => {
    const spy = vi.spyOn(apiClient, method).mockResolvedValueOnce({} as never);
    await invoke();
    expect(spy.mock.calls[0]?.[0]).toBe(expectedPath);
  });

  it.each([
    ['getMe', () => usersApi.getMe(), 'get', '/api/users/me'],
    [
      'updateProfile',
      () => usersApi.updateProfile({ display_name: 'Updated' }),
      'put',
      '/api/users/profile'
    ],
    ['listDevices', () => securityApi.listDevices(), 'get', '/api/users/security/devices'],
    [
      'trustDevice',
      () => securityApi.trustDevice('dev-1'),
      'post',
      '/api/users/security/devices/dev-1/trust'
    ],
    [
      'untrustDevice',
      () => securityApi.untrustDevice('dev-1'),
      'delete',
      '/api/users/security/devices/dev-1/trust'
    ],
    [
      'removeDevice',
      () => securityApi.removeDevice('dev-1'),
      'delete',
      '/api/users/security/devices/dev-1'
    ],
    ['listAlerts', () => securityApi.listAlerts(), 'get', '/api/users/security/alerts'],
    [
      'resolveAlert',
      () => securityApi.resolveAlert('alt-1'),
      'post',
      '/api/users/security/alerts/alt-1/resolve'
    ],
    [
      'getThreatIntelligence',
      () => securityApi.getThreatIntelligence(),
      'get',
      '/api/users/security/threat-intel'
    ],
    [
      'getLoginHistory',
      () => securityApi.getLoginHistory(10),
      'get',
      '/api/users/security/login-history?limit=10'
    ]
  ] as const)(
    'user/securityApi.%s targets contract path',
    async (_name, invoke, method, expectedPath) => {
      const spy = vi.spyOn(apiClient, method).mockResolvedValueOnce({} as never);
      await invoke();
      expect(spy.mock.calls[0]?.[0]).toBe(expectedPath);
    }
  );
});
