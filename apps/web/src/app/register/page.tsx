import { redirect } from 'next/navigation';

export default function RegisterPage() {
  redirect('/control/login?mode=signup');
}
