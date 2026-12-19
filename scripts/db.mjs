/* The database client the scripts use, and the guard that keeps demo data off
   the live database.

   Mirrors src/lib/db.ts: a local DATABASE_URL is reached with node-postgres, a
   Neon URL over HTTP. Both take tagged templates and return plain rows. */
import './env.mjs';
import { createRequire } from 'node:module';
import { neon } from '@neondatabase/serverless';

export function dbUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('\nDATABASE_URL is not set.\nPut your connection string in .env.local, then run this again.\n');
    process.exit(1);
  }
  return url;
}

/** Where this URL points, for printing before anything is written. */
export function dbHost(url = dbUrl()) {
  try {
    const u = new URL(url);
    return `${u.hostname}${u.port ? ':' + u.port : ''}${u.pathname}`;
  } catch {
    return '(unparseable URL)';
  }
}

export function isLocalDb(url = dbUrl()) {
  try {
    const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

/** Stop a script that must never touch anything but a developer's own machine.
    Demo data and demo logins exist to be thrown away; the studio's live records
    do not, so this refuses rather than asking. */
export function requireLocalDb(what = 'This script') {
  if (!isLocalDb()) {
    console.error(
      `\n${what} only runs against a local database.\n` +
      `DATABASE_URL points at ${dbHost()}, which is not this machine.\n\n` +
      `Point DATABASE_URL at your local demo database first, for example\n` +
      `  postgresql://nps_demo:...@127.0.0.1:5434/namastestudio_demo\n`,
    );
    process.exit(1);
  }
}

/** Refuse to write to a remote database unless --yes was passed, so a
    production migration is always a deliberate act. */
export function confirmRemoteDb(what = 'This script') {
  if (isLocalDb() || process.argv.includes('--yes')) return;
  console.error(
    `\n${what} is about to change a REMOTE database: ${dbHost()}\n\n` +
    `If that is what you want, run it again with --yes.\n`,
  );
  process.exit(1);
}

let client = null;

export function sql() {
  if (!client) {
    const url = dbUrl();
    if (isLocalDb(url)) {
      // `pg` is a devDependency and only a local URL needs it, so it is loaded
      // only on this branch.
      const { Pool } = createRequire(import.meta.url)('pg');
      const pool = new Pool({ connectionString: url, max: 4 });
      client = async (strings, ...values) => {
        const text = strings.reduce((out, part, i) => out + part + (i < values.length ? `$${i + 1}` : ''), '');
        return (await pool.query(text, values)).rows;
      };
      client.end = () => pool.end();
      client.query = async (text, values = []) => (await pool.query(text, values)).rows;
    } else {
      const n = neon(url);
      client = n;
      client.end = async () => {};
    }
  }
  return client;
}
