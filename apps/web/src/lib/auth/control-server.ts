import { cookies } from 'next/headers';
import { resolveApiInternalUrl } from '$lib/api/client';
import type { DeveloperProfile } from '$lib/api/types';

export async function getServerDeveloper(): Promise<DeveloperProfile | null> {
  const cookieStore = await cookies();
  const devSessionToken = cookieStore.get('dev_session_token')?.value;
  if (!devSessionToken) {
    return null;
  }

  const cookieHeader = cookieStore
    .getAll()
    .map((entry) => `${entry.name}=${encodeURIComponent(entry.value)}`)
    .join('; ');

  try {
    const response = await fetch(`${resolveApiInternalUrl()}/v1/control/auth/me`, {
      headers: {
        ...(cookieHeader ? { Cookie: cookieHeader } : {})
      },
      cache: 'no-store'
    });

    if (!response.ok) {
      return null;
    }

    return (await response.json()) as DeveloperProfile;
  } catch {
    return null;
  }
}
