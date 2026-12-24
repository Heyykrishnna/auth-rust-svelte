export type WorkspaceView = 'applications' | 'team' | 'settings' | 'security';

export function workspaceHref(
  workspaceId?: string,
  view: WorkspaceView = 'applications',
  appId?: string,
  section?: string
): string {
  const params = new URLSearchParams();
  if (workspaceId) params.set('workspace', workspaceId);
  if (view !== 'applications') params.set('view', view);
  if (appId) params.set('app', appId);
  if (section && section !== 'overview') params.set('section', section);
  const query = params.toString();
  return query ? `/control?${query}` : '/control';
}

export function workspaceReturnTo(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return '/control';
  }
  try {
    const parsed = new URL(value, 'http://signet.local');
    if (parsed.origin !== 'http://signet.local' || parsed.pathname !== '/control') {
      return '/control';
    }
    return parsed.search ? `/control${parsed.search}` : '/control';
  } catch {
    return '/control';
  }
}

export function workspaceAuthHref(mode: 'signup' | 'signin', returnTo: string): string {
  const params = new URLSearchParams();
  if (mode === 'signup') params.set('mode', mode);
  const destination = workspaceReturnTo(returnTo);
  if (destination !== '/control') params.set('returnTo', destination);
  return params.size ? `/control/login?${params}` : '/control/login';
}

export function isDeveloperGuestRoute(pathname: string): boolean {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return normalized === '/login' || normalized === '/register' || normalized === '/control/login';
}
