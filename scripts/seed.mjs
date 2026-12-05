/* Creates the first super admin and the default price list.
   Run once, after db:migrate:   npm run db:seed

   Set these in .env.local first:
     SEED_SUPER_ADMIN_NAME, SEED_SUPER_ADMIN_EMAIL, SEED_SUPER_ADMIN_PASSWORD */
import { randomBytes } from 'node:crypto';
import './env.mjs';
import { neon } from '@neondatabase/serverless';
import bcrypt from 'bcryptjs';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Add it to .env.local.');
  process.exit(1);
}

const name = process.env.SEED_SUPER_ADMIN_NAME || 'Super Admin';
const email = (process.env.SEED_SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.SEED_SUPER_ADMIN_PASSWORD || '';

if (!email || !password) {
  console.error('Set SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD in .env.local, then run again.');
  process.exit(1);
}
if (password.length < 10) {
  console.error('Choose a password of at least 10 characters.');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);

const existing = await sql`select id, role from admins where lower(email) = ${email}`;
if (existing.length) {
  const hash = await bcrypt.hash(password, 10);
  await sql`update admins set password_hash = ${hash}, role = 'super_admin', active = true, name = ${name}
            where id = ${existing[0].id}`;
  await sql`delete from sessions where admin_id = ${existing[0].id}`;
  console.log(`Updated ${email} — super admin, new password set.`);
} else {
  const id = 'adm_' + randomBytes(9).toString('base64url');
  const hash = await bcrypt.hash(password, 10);
  await sql`insert into admins (id, name, email, password_hash, role, active, created_at)
            values (${id}, ${name}, ${email}, ${hash}, 'super_admin', true, ${Date.now()})`;
  console.log(`Created super admin ${email}.`);
}

// The price list is created from the built-in defaults the first time the app
// reads Settings, so there is nothing to insert here.

console.log('\nDone. Sign in at ' + (process.env.NEXT_PUBLIC_ADMIN_PATH || '/xyz') + '/login');
console.log('A super admin signs in with the code emailed to them, not this password.');
console.log('The password is only the way back in if the mailbox is ever not set up.');
