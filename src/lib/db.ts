import { neon } from '@neondatabase/serverless';

/* One Neon client per server runtime. The connection string comes from
   DATABASE_URL in .env.local (or the Vercel project settings). */

let client: ReturnType<typeof neon> | null = null;

export function sql() {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error('DATABASE_URL is not set. Add it to .env.local, then run `npm run db:migrate`.');
    }
    client = neon(url);
  }
  return client;
}

/** True when the database has been configured. Lets pages show a clear message. */
export const dbConfigured = () => Boolean(process.env.DATABASE_URL);
