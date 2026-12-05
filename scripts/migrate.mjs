/* Creates or updates the database tables. Run: npm run db:migrate */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import './env.mjs';
import { neon } from '@neondatabase/serverless';

const here = dirname(fileURLToPath(import.meta.url));

if (!process.env.DATABASE_URL) {
  console.error('\nDATABASE_URL is not set.\nPaste your Neon connection string into .env.local, then run this again.\n');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const schema = readFileSync(join(here, '..', 'db', 'schema.sql'), 'utf8');

// Drop the comment lines first, then split on semicolons at the end of a line.
// (The schema has no functions or $$ bodies, and every "--" sits on its own line.)
const statements = schema
  .split(/\r?\n/)
  .filter((line) => !/^\s*--/.test(line))
  .join('\n')
  .split(/;\s*$/m)
  .map((s) => s.trim())
  .filter(Boolean);

console.log(`Running ${statements.length} statements...`);
for (const s of statements) {
  try {
    await sql.query(s);
  } catch (e) {
    console.error('\nFailed on:\n' + s.slice(0, 200) + '\n');
    throw e;
  }
}
console.log('Database is ready.');
