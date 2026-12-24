import { redirect } from 'next/navigation';
import { getServerDeveloper } from '$lib/auth/control-server';

export const dynamic = 'force-dynamic';

export default async function RegisterPage() {
  const developer = await getServerDeveloper();
  redirect(developer ? '/control' : '/control/login?mode=signup');
}
