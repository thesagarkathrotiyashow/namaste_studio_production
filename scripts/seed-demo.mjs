/* A small demo studio to click through locally:  npm run db:demo

   Creates a demo admin and about a dozen bookings chosen to cover the awkward
   cases rather than to look busy -- multi-slot, GST and non-GST, TDS, a waived
   discount, a split payment, a cancelled booking, one client who owes on three
   bookings at once, and a screenshot waiting to be verified.

   It refuses to run against anything but a local database, and it clears its
   own rows first, so running it twice is the same as running it once. The demo
   login lives in .env.local only and is never committed.

   Pass --reset to delete the demo rows and stop. */
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { dbHost, requireLocalDb, sql as client } from './db.mjs';

requireLocalDb('db:demo');
const sql = client();
console.log(`Demo database: ${dbHost()} (local)\n`);

const email = (process.env.DEMO_ADMIN_EMAIL || 'demo@localhost').trim().toLowerCase();
const password = process.env.DEMO_ADMIN_PASSWORD || '';
const name = process.env.DEMO_ADMIN_NAME || 'Demo Staff';

if (!password || password.length < 10) {
  console.error(
    'Set DEMO_ADMIN_EMAIL and DEMO_ADMIN_PASSWORD (10+ characters) in .env.local.\n' +
    'They are a throwaway local login: never reuse a real password here.',
  );
  process.exit(1);
}

/* Everything this script creates is tagged, so it can clean up after itself
   without touching anything a developer added by hand. */
const TAG = 'NPSD-';
const rid = () => randomBytes(9).toString('base64url');

async function wipe() {
  await sql`delete from payments where booking_id like ${TAG + '%'}`;
  await sql`delete from bookings where id like ${TAG + '%'}`;
  await sql`delete from audit_logs where entity_type = 'booking' and entity_id like ${TAG + '%'}`;
  await sql`delete from sessions where admin_id in (select id from admins where lower(email) = ${email})`;
}

if (process.argv.includes('--reset')) {
  await wipe();
  await sql`delete from admins where lower(email) = ${email}`;
  console.log('Demo rows and the demo admin are gone.');
  await sql.end();
  process.exit(0);
}

/* ---------- the demo admin ---------- */

const hash = await bcrypt.hash(password, 10);
const found = await sql`select id from admins where lower(email) = ${email}`;
let adminId;
if (found.length) {
  adminId = found[0].id;
  await sql`update admins set password_hash = ${hash}, role = 'admin', active = true, name = ${name} where id = ${adminId}`;
} else {
  adminId = 'adm_' + rid();
  await sql`insert into admins (id, name, email, password_hash, role, active, created_at)
            values (${adminId}, ${name}, ${email}, ${hash}, 'admin', true, ${Date.now()})`;
}
// A plain admin, not a super admin: a super admin signs in by emailed code, and
// local runs have no mailbox. This one gets in with the password alone.
console.log(`Demo admin: ${email} (role: admin)`);

await wipe();

/* ---------- dates, relative to today so the demo never goes stale ---------- */

const d = (offset) => {
  const t = new Date();
  t.setDate(t.getDate() + offset);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};
const now = Date.now();
const hm = (h, m = 0) => h * 60 + m;

let n = 0;
const nextId = () => `${TAG}${String(++n).padStart(3, '0')}`;

async function booking(o) {
  const id = o.id || nextId();
  await sql`
    insert into bookings (id, link, "at", name, mobile, email, room, svc_id, svc_name, rate, unit,
      date, start_min, end_min, items, travel, disc_type, disc_val, gst, full_disc, full_disc_waived,
      promo, status, "option", rejected, sessions, created_by, updated_at)
    values (${id}, ${id.toLowerCase() + '-' + rid().slice(0, 10)}, ${now}, ${o.name}, ${o.mobile}, ${o.email ?? ''},
      ${o.room ?? 'aura'}, ${'demo'}, ${o.svcName ?? 'Studio shoot'}, ${o.rate ?? 1500}, ${o.unit ?? 'hour'},
      ${o.date}, ${o.start}, ${o.end}, ${JSON.stringify(o.items ?? [])}, ${o.travel ?? 0},
      ${o.discType ?? 'pct'}, ${o.discVal ?? 0}, ${o.gst ?? false},
      ${o.fullDisc ? JSON.stringify(o.fullDisc) : null}, ${o.fullDiscWaived ?? false},
      ${o.promo ? JSON.stringify(o.promo) : null}, ${o.status ?? 'active'}, ${o.option ?? null},
      ${false}, ${o.sessions ? JSON.stringify(o.sessions) : null}, ${adminId}, ${now})`;
  return id;
}

async function payment(bookingId, p) {
  const id = 'pay_' + rid();
  await sql`
    insert into payments (id, booking_id, amount, method, by_who, verified, "at", verified_at, verified_by,
      shot_url, shot_id, group_id, note, tds_pct, tds_amount, tds_section)
    values (${id}, ${bookingId}, ${p.amount}, ${p.method ?? 'upsure'}, ${p.by ?? 'admin'},
      ${p.verified ?? true}, ${p.at ?? now}, ${p.verified === false ? null : (p.at ?? now)},
      ${p.verified === false ? null : adminId}, ${p.shot ?? null}, ${null}, ${p.groupId ?? null},
      ${p.note ?? null}, ${p.tdsPct ?? null}, ${p.tdsAmount ?? null}, ${p.tdsSection ?? null})`;
  return id;
}

const FD = { type: 'amt', value: 200 };
const made = [];
const note = (id, what) => made.push(`  ${id}  ${what}`);

/* 1. The ordinary case: one slot, GST, paid in full, discount taken. */
{
  const id = await booking({
    name: 'Aarti Mehta', mobile: '9812300001', date: d(-9), start: hm(10), end: hm(13),
    room: 'aura', rate: 1500, gst: true, option: 'full', fullDisc: FD,
  });
  await payment(id, { amount: 5110, method: 'upsure' });
  note(id, 'plain GST booking, paid in full with the discount');
}

/* 2. TDS: the booking is credited with the gross, the account holds the net. */
{
  const id = await booking({
    name: 'Kiran Productions', mobile: '9812300002', date: d(-6), start: hm(9), end: hm(18),
    room: 'void', rate: 1500, gst: true, option: 'full', svcName: 'Corporate film',
  });
  await payment(id, {
    amount: 15930, method: 'upsure', tdsPct: 10, tdsAmount: 1593, tdsSection: '194J-prof',
    note: 'Gross 15,930 - TDS 10% 1,593 (194J professional) - Net 14,337 in Upsure',
  });
  note(id, 'TDS 10% on a GST booking: fully paid, accounts show the net');
}

/* 3. TDS on a NON-GST booking, into a different account, 2% contractor rate. */
{
  const id = await booking({
    name: 'Studio Nine', mobile: '9812300003', date: d(-3), start: hm(14), end: hm(18),
    room: 'aura', rate: 1500, gst: false, option: 'full',
  });
  await payment(id, {
    amount: 6000, method: 'akash', tdsPct: 2, tdsAmount: 120, tdsSection: '194C-co',
    note: 'Gross 6,000 - TDS 2% 120 (194C contractor, company) - Net 5,880 in Akash',
  });
  note(id, 'TDS 2% on a non-GST booking, into Akash');
}

/* 4. A TDS cut taken on the pre-GST value, so the amount disagrees with the
      percentage on purpose -- the typed amount is what counts. */
{
  const id = await booking({
    name: 'Vermilion Ads', mobile: '9812300004', date: d(-1), start: hm(11), end: hm(17),
    room: 'void', rate: 1500, gst: true, option: 'full',
  });
  await payment(id, {
    amount: 10620, method: 'upsure', tdsPct: 10, tdsAmount: 900, tdsSection: '194J-prof',
    note: 'TDS deducted on the value before GST, not on the gross',
  });
  note(id, 'TDS typed over the percentage (cut on the pre-GST value)');
}

/* 5-7. One client, three unpaid bookings -- the dues panel. The third uses the
        +91 form of the same number, which must be recognised as the same person. */
{
  const a = await booking({
    name: 'Rhea Kapoor', mobile: '9812300005', date: d(3), start: hm(10), end: hm(12),
    room: 'aura', rate: 1500, gst: false, option: 'full', fullDisc: FD,
  });
  const b = await booking({
    name: 'Rhea Kapoor', mobile: '9812300005', date: d(8), start: hm(15), end: hm(19),
    room: 'void', rate: 1500, gst: true, option: 'half',
  });
  const c = await booking({
    name: 'Rhea Kapoor', mobile: '+91 98123 00005', date: d(12), start: hm(9), end: hm(11),
    room: 'outdoor', rate: 2000, unit: 'fixed', gst: false, option: 'full', travel: 500,
  });
  note(a, 'Rhea 1 of 3 unpaid - nothing paid, discount on');
  note(b, 'Rhea 2 of 3 unpaid - half option, GST');
  note(c, 'Rhea 3 of 3 unpaid - +91 mobile form, outdoor, travel charge');
}

/* 8. Cancelled, and it owes money: it must stay out of the dues panel. */
{
  const id = await booking({
    name: 'Rhea Kapoor', mobile: '9812300005', date: d(5), start: hm(13), end: hm(15),
    room: 'aura', rate: 1500, gst: false, option: 'full', status: 'cancelled',
  });
  note(id, 'cancelled but unpaid - must NOT appear in the dues panel');
}

/* 9. Multi-slot: Aura then Void on one day, one bill, one link. */
{
  const date = d(6);
  const id = await booking({
    name: 'Nandini Films', mobile: '9812300009', date, start: hm(10), end: hm(12),
    room: 'aura', rate: 1500, gst: true, option: 'full', svcName: 'Two-room shoot',
    sessions: [
      { id: 's1', room: 'aura', svcId: 'demo', svcName: 'Studio shoot', date, start: hm(10), end: hm(12), rate: 1500, unit: 'hour' },
      { id: 's2', room: 'void', svcId: 'demo', svcName: 'Studio shoot', date, start: hm(12), end: hm(15), rate: 1500, unit: 'hour' },
    ],
  });
  note(id, 'multi-slot: Aura 10-12 then Void 12-15, one booking');
}

/* 10. A screenshot waiting to be verified, on a part-paid booking. */
{
  const id = await booking({
    name: 'Tanvi Shah', mobile: '9812300010', date: d(2), start: hm(16), end: hm(20),
    room: 'void', rate: 1500, gst: false, option: 'half',
  });
  await payment(id, { amount: 3000, method: 'upsure', verified: true });
  await payment(id, {
    amount: 3000, method: 'upsure', by: 'client', verified: false,
    shot: 'https://placehold.co/600x900/efefe9/333?text=Demo+screenshot',
  });
  note(id, 'part paid, with a client screenshot awaiting verification');
}

/* 11. The discount already waived, so the switch starts in the off position. */
{
  const id = await booking({
    name: 'Imran Qureshi', mobile: '9812300011', date: d(4), start: hm(9), end: hm(12),
    room: 'aura', rate: 1500, gst: false, option: 'full', fullDisc: FD, fullDiscWaived: true,
  });
  note(id, 'full-payment discount already waived - switch starts off');
}

/* 12-13. One transfer split across two bookings, tied by a group id. */
{
  const group = 'grp_' + rid();
  const a = await booking({
    name: 'Leela Arts', mobile: '9812300012', date: d(-4), start: hm(10), end: hm(12),
    room: 'aura', rate: 1500, gst: false, option: 'full',
  });
  const b = await booking({
    name: 'Leela Arts', mobile: '9812300012', date: d(-2), start: hm(10), end: hm(13),
    room: 'void', rate: 1500, gst: false, option: 'full',
  });
  await payment(a, { amount: 3000, method: 'cash', groupId: group, note: 'Combined cash payment for 2 bookings' });
  await payment(b, { amount: 4500, method: 'cash', groupId: group, note: 'Combined cash payment for 2 bookings' });
  note(a, 'split payment 1 of 2 (one cash transfer, group id)');
  note(b, 'split payment 2 of 2');
}

/* 14. A promo code, and a past date, for the past-day editing path. */
{
  const id = await booking({
    name: 'Dev Patel', mobile: '9812300014', date: d(-14), start: hm(11), end: hm(14),
    room: 'aura', rate: 1500, gst: false, option: 'full',
    promo: { code: 'DEMO10', type: 'pct', value: 10 },
  });
  await payment(id, { amount: 4050, method: 'cash' });
  note(id, 'promo code on a past booking (past-day editing)');
}

const [{ nb }] = await sql`select count(*)::int as nb from bookings where id like ${TAG + '%'}`;
const [{ np }] = await sql`select count(*)::int as np from payments where booking_id like ${TAG + '%'}`;

console.log(`\n${nb} demo bookings, ${np} demo payments:\n`);
console.log(made.join('\n'));
console.log(
  `\nStart the desk with:  npm run dev` +
  `\nSign in at ${process.env.NEXT_PUBLIC_ADMIN_PATH || '/xyz'}/login as ${email}` +
  `\nClear it again with:  npm run db:demo -- --reset\n`,
);

await sql.end();
