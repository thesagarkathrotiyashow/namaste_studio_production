/* Loads the same files Next.js does, in the same order of precedence:
   .env.local first (your real keys, git-ignored), then .env.
   Importing this before anything that reads process.env is enough. */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { config } from 'dotenv';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const file of ['.env.local', '.env']) {
  const path = join(root, file);
  if (existsSync(path)) config({ path, quiet: true });
}
