import { redirect } from 'next/navigation';
import AdminApp from '@/components/AdminApp';
import { currentAdmin } from '@/lib/auth';
import { dbConfigured } from '@/lib/db';
import { countAdmins } from '@/lib/repo';
import { ADMIN_PATH } from '@/lib/site';

export const dynamic = 'force-dynamic';

/** The staff booking desk. Clients never reach this path. */
export default async function DeskPage() {
  if (!dbConfigured()) {
    return (
      <div className="fatal">
        <h1>Almost there</h1>
        <p>The booking desk needs a database before it can open.</p>
        <ol className="hint">
          <li>Paste your Neon connection string into <code>.env.local</code> as <code>DATABASE_URL</code>.</li>
          <li>Run <code>npm run db:migrate</code>.</li>
          <li>Set <code>SEED_SUPER_ADMIN_EMAIL</code> and <code>SEED_SUPER_ADMIN_PASSWORD</code>, then run <code>npm run db:seed</code>.</li>
        </ol>
      </div>
    );
  }

  const admin = await currentAdmin();
  if (!admin) {
    try {
      if ((await countAdmins()) === 0) {
        return (
          <div className="fatal">
            <h1>No one has access yet</h1>
            <p>Create the first super admin, then sign in.</p>
            <p className="hint">
              Set <code>SEED_SUPER_ADMIN_EMAIL</code> and <code>SEED_SUPER_ADMIN_PASSWORD</code> in{' '}
              <code>.env.local</code> and run <code>npm run db:seed</code>.
            </p>
          </div>
        );
      }
    } catch (e) {
      return (
        <div className="fatal">
          <h1>The database is not reachable</h1>
          <p className="hint">{e instanceof Error ? e.message : 'Check DATABASE_URL and run npm run db:migrate.'}</p>
        </div>
      );
    }
    redirect(ADMIN_PATH + '/login');
  }

  return <AdminApp admin={admin} />;
}
