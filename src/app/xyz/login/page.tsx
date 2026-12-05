import { redirect } from 'next/navigation';
import LoginForm from '@/components/LoginForm';
import { currentAdmin } from '@/lib/auth';
import { ADMIN_PATH } from '@/lib/site';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await currentAdmin()) redirect(ADMIN_PATH);
  return <LoginForm />;
}
