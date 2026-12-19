/* Creates or updates the database tables. Run: npm run db:migrate */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { confirmRemoteDb, dbHost, isLocalDb, sql } from './db.mjs';

const here = dirname(fileURLToPath(import.meta.url));

// Say which database is about to change, and make a remote one deliberate.
console.log(`Database: ${dbHost()}${isLocalDb() ? ' (local)' : ' (REMOTE)'}`);
confirmRemoteDb('db:migrate');

const db = sql();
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
    await db.query(s);
  } catch (e) {
    console.error('\nFailed on:\n' + s.slice(0, 200) + '\n');
    throw e;
  }
}
console.log('Database is ready.');
await db.end();
