import { neon } from '@neondatabase/serverless';

/* One database client per server runtime. The connection string comes from
   DATABASE_URL in .env.local (or the Vercel project settings).

   Production talks to Neon over HTTP. A local DATABASE_URL (localhost,
   127.0.0.1 or ::1) is a developer's own demo database instead, reached with
   node-postgres, so a change can be exercised against throwaway data without
   touching the studio's live records. The two take the same tagged-template
   calls and both hand back plain rows, so repo.ts cannot tell them apart.

   `pg` is a devDependency: the branch below only ever loads it for a local
   URL, so a production build neither needs nor bundles it. */

type Rows = Record<string, unknown>[];
type Sql = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<Rows>;

let client: Sql | null = null;

/** True when DATABASE_URL points at this machine. */
export function isLocalDb(url = process.env.DATABASE_URL ?? ''): boolean {
  try {
    const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

/** node-postgres behind the same tagged-template interface Neon exposes. The
    pool is built on first use so importing this file costs nothing. */
function localSql(url: string): Sql {
  let pool: Promise<{ query: (t: string, v: unknown[]) => Promise<{ rows: Rows }> }> | null = null;
  const connect = () => (pool ??= import('pg').then((m) => {
    const Pool = (m.default ?? m).Pool;
    return new Pool({ connectionString: url, max: 4 });
  }));

  return async (strings, ...values) => {
    // `select ${a} from x where y = ${b}` -> `select $1 from x where y = $2`.
    const text = strings.reduce((out, part, i) => out + part + (i < values.length ? `$${i + 1}` : ''), '');
    const res = await (await connect()).query(text, values);
    return res.rows;
  };
}

export function sql(): Sql {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error('DATABASE_URL is not set. Add it to .env.local, then run `npm run db:migrate`.');
    }
    client = isLocalDb(url) ? localSql(url) : (neon(url) as unknown as Sql);
  }
  return client;
}

/** True when the database has been configured. Lets pages show a clear message. */
export const dbConfigured = () => Boolean(process.env.DATABASE_URL);
