import { describe, expect, it } from 'vitest';
import type {
  ApplicationWithEnvironmentsDto,
  AuditLogEntryDto,
  DeveloperProfile,
  WorkspaceSummary
} from '$lib/api/types';
import { workspaceHref } from './navigation';
import {
  canDeleteApplication,
  canEditEnvironmentSettings,
  canEditMemberRole,
  canManageOwners,
  canManageTeam,
  canMutateEnvironment,
  computeSuccessRate,
  exportAuditLogsToCsv,
  formatRelativeTimestamp,
  getInitials,
  roleRank
} from './permissions';
import {
  applyApplications,
  applyDeveloper,
  applyWorkspaceSelection,
  applyWorkspaces,
  createInitialControlState,
  getActiveApplication,
  getActiveEnvironment,
  getActiveWorkspace
} from './state';
import {
  maskSecretPrefix,
  parseLineList,
  validateDomainForEnv,
  validateOriginForEnv,
  validateRedirectUriForEnv,
  validateSlug
} from './validation';
import { prepareWorkspaceLogo, workspaceLogoAccept } from './workspace-logo';

describe('control plane RBAC permissions matrix', () => {
  it.each([
    ['owner', 4],
    ['admin', 3],
    ['developer', 2],
    ['viewer', 1],
    ['unknown', 0],
    [null, 0],
    [undefined, 0]
  ])('roleRank(%s) === %i', (role, expected) => {
    expect(roleRank(role)).toBe(expected);
  });

  it.each([
    ['owner', true, true, true, true, true],
    ['admin', true, true, true, true, false],
    ['developer', true, false, false, false, false],
    ['viewer', false, false, false, false, false],
    [null, false, false, false, false, false]
  ])('role %s capability gates', (role, mutate, editEnv, team, delApp, owners) => {
    expect(canMutateEnvironment(role)).toBe(mutate);
    expect(canEditEnvironmentSettings(role)).toBe(editEnv);
    expect(canManageTeam(role)).toBe(team);
    expect(canDeleteApplication(role)).toBe(delApp);
    expect(canManageOwners(role)).toBe(owners);
  });

  it.each([
    ['owner', 'owner', true],
    ['owner', 'admin', true],
    ['owner', 'developer', true],
    ['owner', 'viewer', true],
    ['owner', 'invalid', false],
    ['admin', 'owner', false],
    ['admin', 'admin', true],
    ['admin', 'developer', true],
    ['admin', 'viewer', true],
    ['developer', 'viewer', false],
    ['viewer', 'viewer', false],
    [null, 'viewer', false]
  ])('canEditMemberRole(%s, %s) === %s', (actor, target, expected) => {
    expect(canEditMemberRole(actor, target)).toBe(expected);
  });
});

describe('audit log CSV export and formatting helpers', () => {
  it.each([
    ['=CMD()', "'=CMD()"],
    ['+1+1', "'+1+1"],
    ['-10', "'-10"],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['\tevil', "'\tevil"],
    ['safe value', 'safe value'],
    ['comma,value', '"comma,value"'],
    ['quote"value', '"quote""value"'],
    ['line\nbreak', '"line\nbreak"']
  ])('exportAuditLogsToCsv neutralizes cell %j', (rawActorType, expectedCell) => {
    const row: AuditLogEntryDto = {
      id: 'log-1',
      environment_id: 'env-1',
      user_id: null,
      created_at: '2026-01-01T00:00:00Z',
      event: 'LOGIN_SUCCESS',
      actor_type: rawActorType,
      actor_id: 'act-1',
      resource_type: 'user',
      resource_id: 'res-1',
      ip_address: '127.0.0.1',
      user_agent: null,
      metadata: {}
    };
    const csv = exportAuditLogsToCsv([row]);
    expect(csv).toContain(expectedCell);
  });

  it.each([
    [null, 'Never'],
    [undefined, 'Never'],
    ['invalid-date', 'invalid-date'],
    ['2026-05-01T12:00:00Z', 'Just now'],
    ['2026-05-01T11:45:00Z', '15m ago'],
    ['2026-05-01T09:00:00Z', '3h ago'],
    ['2026-04-28T12:00:00Z', '3d ago'],
    ['2026-01-15T12:00:00Z', '2026-01-15']
  ])('formatRelativeTimestamp(%s) === %s', (iso, expected) => {
    const now = Date.parse('2026-05-01T12:00:30Z');
    expect(formatRelativeTimestamp(iso, now)).toBe(expected);
  });

  it.each([
    [0, 0, 100],
    [10, 0, 100],
    [9, 1, 90],
    [2, 1, 66.7],
    [0, 5, 0]
  ])('computeSuccessRate(%i, %i) === %f', (ok, fail, expected) => {
    expect(computeSuccessRate(ok, fail)).toBe(expected);
  });

  it.each([
    ['Ada Lovelace', 'ada@test.dev', 'AL'],
    ['Linus', 'linus@test.dev', 'LI'],
    ['', 'bob@test.dev', 'BO'],
    [null, 'xy@test.dev', 'XY']
  ])('getInitials(%s, %s) === %s', (name, email, expected) => {
    expect(getInitials(name, email)).toBe(expected);
  });
});

describe('control plane input validation and helpers', () => {
  it.each([
    ['ferrum-app', true],
    ['ab', true],
    ['a', false],
    ['-bad', false],
    ['bad-', false],
    ['bad_slug', false],
    ['a'.repeat(65), false]
  ])('validateSlug(%s) valid=%s', (slug, ok) => {
    expect(validateSlug(slug) === null).toBe(ok);
  });

  it.each([
    ['development', 'localhost:5173', true],
    ['development', '127.0.0.1:8080', true],
    ['development', 'auth.staging.dev', true],
    ['development', 'singlelabel', false],
    ['production', 'auth.prod.dev', true],
    ['production', 'localhost:5173', false],
    ['production', '127.0.0.1', false],
    ['production', '0.0.0.0', false],
    ['production', 'auth.prod.dev:8443', false],
    ['production', '*.prod.dev', false],
    ['production', 'https://auth.prod.dev', false],
    ['production', 'user@auth.prod.dev', false],
    ['production', '', false]
  ] as const)('validateDomainForEnv(%s, %s) valid=%s', (kind, domain, ok) => {
    expect(validateDomainForEnv(kind, domain) === null).toBe(ok);
  });

  it.each([
    ['development', 'http://localhost:5173/', true],
    ['development', 'http://127.0.0.1:3000', true],
    ['development', 'https://staging.signet.dev', true],
    ['development', 'http://evil.com', false],
    ['development', 'ftp://localhost:21', false],
    ['production', 'https://app.signet.dev', true],
    ['production', 'http://app.signet.dev', false],
    ['production', 'https://localhost:3000', false],
    ['production', 'https://0.0.0.0', false],
    ['production', 'https://app.signet.dev/path', false],
    ['production', 'https://app.signet.dev?q=1', false],
    ['production', 'https://app.signet.dev#frag', false],
    ['production', 'https://*.signet.dev', false],
    ['production', '', false]
  ] as const)('validateOriginForEnv(%s, %s) valid=%s', (kind, origin, ok) => {
    expect(validateOriginForEnv(kind, origin) === null).toBe(ok);
  });

  it.each([
    ['development', 'http://localhost:5173/auth/callback', true],
    ['development', 'http://127.0.0.1:3000/cb', true],
    ['production', 'https://app.signet.dev/auth/callback', true],
    ['production', 'http://app.signet.dev/cb', false],
    ['production', 'https://app.signet.dev/cb#frag', false],
    ['production', 'https://*.signet.dev/cb', false],
    ['production', 'https://app.signet.dev/a/../b', false],
    ['production', 'https://user:pass@app.signet.dev/cb', false],
    ['production', 'not a url', false],
    ['production', '', false]
  ] as const)('validateRedirectUriForEnv(%s, %s) valid=%s', (kind, uri, ok) => {
    expect(validateRedirectUriForEnv(kind, uri) === null).toBe(ok);
  });

  it('maskSecretPrefix and parseLineList normalize cleanly', () => {
    expect(maskSecretPrefix('sk_live_')).toContain('sk_live_');
    expect(maskSecretPrefix('sk_live_').length).toBeGreaterThan(10);
    expect(parseLineList(' https://a.test , https://b.test\n\nhttps://c.test ')).toEqual([
      'https://a.test',
      'https://b.test',
      'https://c.test'
    ]);
  });
});

describe('control navigation, state reducers, and logo guards', () => {
  it.each([
    [undefined, 'applications', undefined, undefined, '/control'],
    ['ws-1', 'applications', undefined, undefined, '/control?workspace=ws-1'],
    ['ws-1', 'team', undefined, undefined, '/control?workspace=ws-1&view=team'],
    ['ws-1', 'applications', 'app-1', 'overview', '/control?workspace=ws-1&app=app-1'],
    [
      'ws-1',
      'applications',
      'app-1',
      'webhooks',
      '/control?workspace=ws-1&app=app-1&section=webhooks'
    ]
  ] as const)('workspaceHref builds %s', (ws, view, app, sec, expected) => {
    expect(workspaceHref(ws, view, app, sec)).toBe(expected);
  });

  it('pure state reducers track workspaces, apps, environments, and reset on sign-out', () => {
    const initial = createInitialControlState();
    expect(getActiveWorkspace(initial)).toBeNull();
    expect(getActiveApplication(initial)).toBeNull();
    expect(getActiveEnvironment(initial)).toBeNull();

    const dev: DeveloperProfile = {
      id: 'd1',
      email: 'd@test.dev',
      display_name: 'Dev',
      email_verified: true,
      status: 'active',
      created_at: '2026-01-01T00:00:00Z'
    };
    const ws1: WorkspaceSummary = {
      id: 'ws1',
      name: 'W1',
      slug: 'w1',
      status: 'active',
      role: 'owner',
      logo_version: null,
      created_at: '2026-01-01T00:00:00Z'
    };
    const app1: ApplicationWithEnvironmentsDto = {
      application: {
        id: 'app1',
        workspace_id: 'ws1',
        name: 'App1',
        slug: 'app1',
        status: 'active',
        metadata: {},
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z'
      },
      environments: [
        {
          id: 'env-dev',
          application_id: 'app1',
          kind: 'development',
          slug: 'development',
          enrollment_policy: 'auto_join',
          session_ttl_secs: 604800,
          access_token_ttl_secs: 900,
          require_email_verification: true,
          require_mfa: false,
          branding: {},
          settings: {},
          status: 'active',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z'
        },
        {
          id: 'env-prod',
          application_id: 'app1',
          kind: 'production',
          slug: 'production',
          enrollment_policy: 'consent_required',
          session_ttl_secs: 604800,
          access_token_ttl_secs: 900,
          require_email_verification: true,
          require_mfa: true,
          branding: {},
          settings: {},
          status: 'active',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z'
        }
      ]
    };

    let st = applyDeveloper(initial, dev);
    st = applyWorkspaces(st, [ws1]);
    st = applyApplications(st, [app1]);
    expect(getActiveWorkspace(st)?.id).toBe('ws1');
    expect(getActiveApplication(st)?.application.id).toBe('app1');
    expect(getActiveEnvironment(st)?.kind).toBe('development');

    st = { ...st, selectedEnvKind: 'production' };
    expect(getActiveEnvironment(st)?.require_mfa).toBe(true);

    st = applyWorkspaceSelection(st, 'ws2');
    expect(st.selectedAppId).toBeNull();
    expect(applyDeveloper(st, null)).toEqual(createInitialControlState());
  });

  it('prepareWorkspaceLogo rejects invalid MIME types and oversized images', async () => {
    expect(workspaceLogoAccept).toContain('image/png');
    const badType = new File(['abc'], 'logo.svg', { type: 'image/svg+xml' });
    await expect(prepareWorkspaceLogo(badType)).rejects.toThrow('PNG, JPEG, or WebP');

    const bigBytes = new Uint8Array(5 * 1024 * 1024 + 1);
    const tooLarge = new File([bigBytes], 'big.png', { type: 'image/png' });
    await expect(prepareWorkspaceLogo(tooLarge)).rejects.toThrow('5 MB or smaller');
  });
});

describe('control validation boundaries and state fallback matrix', () => {
  it.each([
    ['a', false],
    ['ab', true],
    ['a'.repeat(63), true],
    ['a'.repeat(64), true],
    ['a'.repeat(65), false],
    ['0-9', true]
  ])('validateSlug length boundary %s -> %s', (slug, expected) => {
    expect(validateSlug(slug) === null).toBe(expected);
  });

  it.each(['pk_test_', 'pk_live_', 'sk_test_', 'sk_live_'])(
    'maskSecretPrefix preserves %s prefix with bullet mask',
    (prefix) => {
      const masked = maskSecretPrefix(prefix);
      expect(masked.startsWith(prefix)).toBe(true);
      expect(masked.slice(prefix.length)).toMatch(/^•+$/);
    }
  );

  it.each([
    ['', []],
    [' , \n ; ', [';']],
    ['https://one.test,https://two.test', ['https://one.test', 'https://two.test']],
    ['https://one.test\nhttps://two.test\n', ['https://one.test', 'https://two.test']]
  ])('parseLineList handles delimiters (%#)', (raw, expected) => {
    expect(parseLineList(raw)).toEqual(expected);
  });

  it('applyWorkspaces falls back to first workspace when selectedWorkspaceId disappears', () => {
    const st = {
      ...createInitialControlState(),
      selectedWorkspaceId: 'ws-gone'
    };
    const wsFallback: WorkspaceSummary = {
      id: 'ws-next',
      name: 'Next',
      slug: 'next',
      status: 'active',
      role: 'owner',
      logo_version: null,
      created_at: '2026-01-01T00:00:00Z'
    };
    const updated = applyWorkspaces(st, [wsFallback]);
    expect(updated.selectedWorkspaceId).toBe('ws-next');
  });

  it('applyApplications resets selectedAppId to null when application list empties', () => {
    const st = {
      ...createInitialControlState(),
      selectedAppId: 'app-gone'
    };
    const updated = applyApplications(st, []);
    expect(updated.selectedAppId).toBeNull();
  });
});
