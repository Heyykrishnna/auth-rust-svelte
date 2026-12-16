import { cookies, headers } from 'next/headers';
import { resolveApiInternalUrl } from '$lib/api/client';
import type { AuthUser } from '$lib/api/types';

export async function getServerAuthUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const sessionToken =
    headerStore.get('x-signet-refreshed-token') || cookieStore.get('session_token')?.value;

  if (!sessionToken) {
    return null;
  }

  const cookieHeader = cookieStore
    .getAll()
    .map((entry) => `${entry.name}=${encodeURIComponent(entry.value)}`)
    .join('; ');

  try {
    const response = await fetch(`${resolveApiInternalUrl()}/api/auth/me`, {
      headers: {
        Authorization: `Bearer ${sessionToken}`,
        ...(cookieHeader ? { Cookie: cookieHeader } : {})
      },
      cache: 'no-store'
    });

    if (!response.ok) {
      return null;
    }

    return (await response.json()) as AuthUser;
  } catch {
    return null;
  }
}
