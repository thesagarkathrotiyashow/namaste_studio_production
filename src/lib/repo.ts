/* Every database read and write lives here. Nothing else touches SQL. */

import { sql } from './db';
import { DEFAULT_SETTINGS } from './defaults';
import { addDays, dayNum, pad } from './format';
import { randomBytes } from 'node:crypto';
import type {
  Admin, AuditLog, BackupCounts, BackupPayload, BackupRecord, BackupSummary,
  Booking, BookingDraft, BookingSession, DataDelivery, Payment, Promo, Role, Settings,
} from './types';

/** The random tail of a client's link. Lower-case and digits, no lookalikes,
    so it survives being read aloud over the phone. */
function linkToken(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(10);
  let out = '';
  for (const byte of bytes) out += alphabet[byte % alphabet.length];
  return out;
}

/* ---------- settings ---------- */

export async function getSettings(): Promise<Settings> {
  const rows = (await sql()`select data from settings where id = 1`) as { data: Settings }[];
  if (!rows.length) {
    await sql()`insert into settings (id, data, updated_at) values (1, ${JSON.stringify(DEFAULT_SETTINGS)}::jsonb, ${Date.now()})
                on conflict (id) do nothing`;
    return { ...DEFAULT_SETTINGS };
  }
  // Merge over the defaults so a field added in a later version is never undefined.
  return { ...DEFAULT_SETTINGS, ...rows[0].data };
}

export async function saveSettings(data: Settings, adminId: string): Promise<void> {
  await sql()`insert into settings (id, data, updated_at, updated_by)
              values (1, ${JSON.stringify(data)}::jsonb, ${Date.now()}, ${adminId})
              on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at, updated_by = excluded.updated_by`;
}

/* ---------- bookings ---------- */

type BookingRow = {
  id: string; link: string; at: string | number; name: string; mobile: string; email: string;
  room: Booking['room']; svc_id: string; svc_name: string; rate: number; unit: Booking['unit'];
  date: string; start_min: number; end_min: number; items: Booking['items']; travel: number;
  disc_type: Booking['discType']; disc_val: number; gst: boolean;
  full_disc: Booking['fullDisc']; promo: Promo | null; status: Booking['status'];
  option: Booking['option']; rejected: boolean; data_delivery: DataDelivery | null;
  sessions?: BookingSession[] | null;
  full_disc_waived?: boolean | null;
};

type PaymentRow = {
  id: string; booking_id: string; amount: number; method: Payment['method']; by_who: Payment['by'];
  verified: boolean; at: string | number; verified_at: string | number | null;
  shot_url: string | null; shot_id: string | null; group_id?: string | null; note?: string | null;
  tds_pct?: number | null; tds_amount?: number | null; tds_section?: string | null;
};

const toPayment = (r: PaymentRow): Payment => ({
  id: r.id,
  amount: Number(r.amount),
  method: r.method,
  by: r.by_who,
  verified: r.verified,
  at: Number(r.at),
  verifiedAt: r.verified_at == null ? null : Number(r.verified_at),
  shot: r.shot_url,
  shotId: r.shot_id,
  groupId: r.group_id ?? null,
  note: r.note ?? null,
  tdsPct: r.tds_pct == null ? null : Number(r.tds_pct),
  tdsAmount: r.tds_amount == null ? null : Number(r.tds_amount),
  tdsSection: r.tds_section ?? null,
});

const toBooking = (r: BookingRow, payments: Payment[]): Booking => ({
  id: r.id,
  link: r.link,
  at: Number(r.at),
  name: r.name,
  mobile: r.mobile,
  email: r.email ?? '',
  room: r.room,
  svcId: r.svc_id,
  svcName: r.svc_name,
  rate: Number(r.rate),
  unit: r.unit,
  date: r.date,
  start: r.start_min,
  end: r.end_min,
  sessions: Array.isArray(r.sessions) && r.sessions.length > 0 ? r.sessions : undefined,
  items: Array.isArray(r.items) ? r.items : [],
  travel: Number(r.travel),
  discType: r.disc_type,
  discVal: Number(r.disc_val),
  gst: r.gst,
  fullDisc: r.full_disc ?? null,
  fullDiscWaived: r.full_disc_waived === true,
  promo: r.promo ?? null,
  status: r.status,
  option: r.option ?? null,
  rejected: r.rejected,
  data: r.data_delivery ?? null,
  dataShared: r.data_delivery?.date ?? null,
  payments: payments.sort((a, b) => a.at - b.at),
});

export async function listBookings(): Promise<Booking[]> {
  const [brows, prows] = (await Promise.all([
    sql()`select id, link, "at", name, mobile, email, room, svc_id, svc_name, rate, unit, "date",
                 start_min, end_min, sessions, items, travel, disc_type, disc_val, gst, full_disc,
                 full_disc_waived, promo,
                 status, "option", rejected, data_delivery
          from bookings order by "date" desc, start_min desc`,
    sql()`select * from payments`,
  ])) as [BookingRow[], PaymentRow[]];

  const byBooking = new Map<string, Payment[]>();
  for (const p of prows) {
    const list = byBooking.get(p.booking_id) ?? [];
    list.push(toPayment(p));
    byBooking.set(p.booking_id, list);
  }
  return brows.map((r) => toBooking(r, byBooking.get(r.id) ?? []));
}

export async function getBooking(id: string): Promise<Booking | null> {
  const brows = (await sql()`select id, link, "at", name, mobile, email, room, svc_id, svc_name, rate, unit, "date",
                                    start_min, end_min, sessions, items, travel, disc_type, disc_val, gst, full_disc,
                                    full_disc_waived, promo,
                                    status, "option", rejected, data_delivery
                             from bookings where id = ${id}`) as BookingRow[];
  if (!brows.length) return null;
  const prows = (await sql()`select * from payments where booking_id = ${id}`) as PaymentRow[];
  return toBooking(brows[0], prows.map(toPayment));
}

/** Looks a booking up by the secret link a client was sent. */
export async function getBookingByLink(link: string): Promise<Booking | null> {
  const brows = (await sql()`select id, link, "at", name, mobile, email, room, svc_id, svc_name, rate, unit, "date",
                                    start_min, end_min, sessions, items, travel, disc_type, disc_val, gst, full_disc,
                                    full_disc_waived, promo,
                                    status, "option", rejected, data_delivery
                             from bookings where link = ${link}`) as BookingRow[];
  if (!brows.length) return null;
  const prows = (await sql()`select * from payments where booking_id = ${brows[0].id}`) as PaymentRow[];
  return toBooking(brows[0], prows.map(toPayment));
}

/** The next free booking ID for a date: NPS-YYMMDD-01, -02, ... */
export async function nextBookingId(date: string): Promise<string> {
  const key = 'NPS-' + date.slice(2).replace(/-/g, '');
  const rows = (await sql()`select id from bookings where id like ${key + '-%'}`) as { id: string }[];
  const taken = new Set(rows.map((r) => r.id));
  let n = 1;
  while (taken.has(`${key}-${pad(n)}`)) n++;
  return `${key}-${pad(n)}`;
}

/** Are all requested sessions free across all active bookings? Re-checked on
    the server so two staff members cannot double-book the same slot. */
export async function slotIsFree(
  sessions: Pick<BookingSession, 'room' | 'date' | 'start' | 'end'>[],
  exceptId?: string | null,
): Promise<boolean> {
  const studioSlots = sessions.filter((s) => s.room !== 'outdoor');
  if (!studioSlots.length) return true;

  // Check self-overlap first.
  for (let i = 0; i < studioSlots.length; i++) {
    const a = studioSlots[i];
    const a0 = dayNum(a.date) * 1440 + a.start;
    const a1 = dayNum(a.date) * 1440 + a.end;
    for (let j = i + 1; j < studioSlots.length; j++) {
      const b = studioSlots[j];
      if (b.room !== a.room) continue;
      const b0 = dayNum(b.date) * 1440 + b.start;
      const b1 = dayNum(b.date) * 1440 + b.end;
      if (a0 < b1 && a1 > b0) return false;
    }
  }

  const dates = studioSlots.map((s) => s.date).sort();
  const from = addDays(dates[0], -1);
  const to = addDays(dates[dates.length - 1], 1);

  const rows = (await sql()`select id, room, "date", start_min, end_min, sessions
                            from bookings
                            where status <> 'cancelled'
                              and (sessions is not null or "date" between ${from} and ${to})`) as
    { id: string; room: Booking['room']; date: string; start_min: number; end_min: number; sessions: BookingSession[] | null }[];

  for (const r of rows) {
    if (r.id === exceptId) continue;
    const existing =
      Array.isArray(r.sessions) && r.sessions.length > 0
        ? r.sessions
        : [{ room: r.room, date: r.date, start: r.start_min, end: r.end_min }];
    for (const reqSlot of studioSlots) {
      const A = dayNum(reqSlot.date) * 1440 + reqSlot.start;
      const Z = dayNum(reqSlot.date) * 1440 + reqSlot.end;
      for (const ex of existing) {
        if (ex.room !== reqSlot.room) continue;
        if (A < dayNum(ex.date) * 1440 + ex.end && Z > dayNum(ex.date) * 1440 + ex.start) {
          return false;
        }
      }
    }
  }
  return true;
}

export async function createBooking(
  id: string, draft: BookingDraft, adminId: string,
): Promise<Booking> {
  const now = Date.now();
  const link = `${id}-${linkToken()}`;
  const sessionsJson = draft.sessions && draft.sessions.length > 0 ? JSON.stringify(draft.sessions) : null;
  await sql()`insert into bookings (id, link, "at", name, mobile, email, room, svc_id, svc_name, rate, unit,
                "date", start_min, end_min, sessions, items, travel, disc_type, disc_val, gst, full_disc, promo,
                status, "option", rejected, data_delivery, created_by, updated_at)
              values (${id}, ${link}, ${now}, ${draft.name}, ${draft.mobile}, ${draft.email ?? ''}, ${draft.room},
                ${draft.svcId}, ${draft.svcName}, ${draft.rate}, ${draft.unit}, ${draft.date},
                ${draft.start}, ${draft.end}, ${sessionsJson}::jsonb, ${JSON.stringify(draft.items)}::jsonb, ${draft.travel},
                ${draft.discType}, ${draft.discVal}, ${draft.gst},
                ${draft.fullDisc ? JSON.stringify(draft.fullDisc) : null}::jsonb,
                ${draft.promo ? JSON.stringify(draft.promo) : null}::jsonb,
                'active', null, false, null, ${adminId}, ${now})`;
  return (await getBooking(id))!;
}

export async function updateBooking(
  id: string, draft: BookingDraft, option: Booking['option'], status: Booking['status'], adminId: string,
): Promise<Booking | null> {
  const sessionsJson = draft.sessions && draft.sessions.length > 0 ? JSON.stringify(draft.sessions) : null;
  await sql()`update bookings set
                name = ${draft.name}, mobile = ${draft.mobile}, email = ${draft.email ?? ''},
                room = ${draft.room}, svc_id = ${draft.svcId}, svc_name = ${draft.svcName},
                rate = ${draft.rate}, unit = ${draft.unit}, "date" = ${draft.date},
                start_min = ${draft.start}, end_min = ${draft.end},
                sessions = ${sessionsJson}::jsonb,
                items = ${JSON.stringify(draft.items)}::jsonb, travel = ${draft.travel},
                disc_type = ${draft.discType}, disc_val = ${draft.discVal}, gst = ${draft.gst},
                full_disc = ${draft.fullDisc ? JSON.stringify(draft.fullDisc) : null}::jsonb,
                promo = ${draft.promo ? JSON.stringify(draft.promo) : null}::jsonb,
                "option" = ${option}, status = ${status},
                updated_at = ${Date.now()}, created_by = coalesce(created_by, ${adminId})
              where id = ${id}`;
  return getBooking(id);
}

export async function setBookingStatus(id: string, status: Booking['status']): Promise<void> {
  await sql()`update bookings set status = ${status}, updated_at = ${Date.now()} where id = ${id}`;
}

export async function setBookingOption(id: string, option: Booking['option']): Promise<void> {
  await sql()`update bookings set "option" = ${option}, updated_at = ${Date.now()} where id = ${id}`;
}

export async function setBookingPromo(id: string, promo: Promo | null): Promise<void> {
  await sql()`update bookings set promo = ${promo ? JSON.stringify(promo) : null}::jsonb,
              updated_at = ${Date.now()} where id = ${id}`;
}

/** Turn the full-payment discount off (or back on) for one booking. `full_disc`
    itself is left alone, so the original amount survives both flips. */
export async function setFullDiscWaived(id: string, waived: boolean): Promise<void> {
  await sql()`update bookings set full_disc_waived = ${waived}, updated_at = ${Date.now()} where id = ${id}`;
}

export async function setRejected(id: string, rejected: boolean): Promise<void> {
  await sql()`update bookings set rejected = ${rejected}, updated_at = ${Date.now()} where id = ${id}`;
}

export async function setDataDelivery(id: string, data: DataDelivery | null): Promise<void> {
  await sql()`update bookings set data_delivery = ${data ? JSON.stringify(data) : null}::jsonb,
              updated_at = ${Date.now()} where id = ${id}`;
}

export async function deleteBooking(id: string): Promise<void> {
  await sql()`delete from bookings where id = ${id}`;
}

/* ---------- payments ---------- */

export async function addPayment(bookingId: string, p: Payment, adminId: string | null): Promise<void> {
  await sql()`insert into payments (id, booking_id, amount, method, by_who, verified, "at", verified_at, verified_by, shot_url, shot_id, group_id, note,
                                   tds_pct, tds_amount, tds_section)
              values (${p.id}, ${bookingId}, ${p.amount}, ${p.method}, ${p.by}, ${p.verified}, ${p.at},
                      ${p.verified ? p.at : null}, ${p.verified ? adminId : null}, ${p.shot ?? null}, ${p.shotId ?? null},
                      ${p.groupId ?? null}, ${p.note ?? null},
                      ${p.tdsPct ?? null}, ${p.tdsAmount ?? null}, ${p.tdsSection ?? null})`;
}

export async function getPayment(bookingId: string, paymentId: string): Promise<Payment | null> {
  const rows = (await sql()`select * from payments where id = ${paymentId} and booking_id = ${bookingId}`) as PaymentRow[];
  return rows.length ? toPayment(rows[0]) : null;
}

export async function verifyPayment(
  bookingId: string,
  paymentId: string,
  adminId: string,
  patch?: {
    amount?: number; method?: Payment['method']; note?: string | null; groupId?: string | null;
    tdsPct?: number | null; tdsAmount?: number | null; tdsSection?: string | null;
  },
): Promise<void> {
  const touches = patch && (
    patch.amount !== undefined || patch.method !== undefined || patch.note !== undefined ||
    patch.groupId !== undefined || patch.tdsPct !== undefined || patch.tdsAmount !== undefined ||
    patch.tdsSection !== undefined
  );
  if (patch && touches) {
    await sql()`update payments set
                  verified = true,
                  verified_at = ${Date.now()},
                  verified_by = ${adminId},
                  amount = coalesce(${patch.amount ?? null}, amount),
                  method = coalesce(${patch.method ?? null}, method),
                  note = coalesce(${patch.note ?? null}, note),
                  group_id = coalesce(${patch.groupId ?? null}, group_id),
                  tds_pct = coalesce(${patch.tdsPct ?? null}, tds_pct),
                  tds_amount = coalesce(${patch.tdsAmount ?? null}, tds_amount),
                  tds_section = coalesce(${patch.tdsSection ?? null}, tds_section)
                where id = ${paymentId} and booking_id = ${bookingId}`;
    return;
  }
  await sql()`update payments set verified = true, verified_at = ${Date.now()}, verified_by = ${adminId}
              where id = ${paymentId} and booking_id = ${bookingId}`;
}

export async function deletePayment(bookingId: string, paymentId: string): Promise<void> {
  await sql()`delete from payments where id = ${paymentId} and booking_id = ${bookingId}`;
}

/** Forget the screenshot once the payment has been checked. */
export async function clearPaymentShot(bookingId: string, paymentId: string): Promise<void> {
  await sql()`update payments set shot_url = null, shot_id = null
              where id = ${paymentId} and booking_id = ${bookingId}`;
}

/* ---------- admins ---------- */

type AdminRow = {
  id: string; name: string; email: string; role: Role; active: boolean;
  created_at: string | number; last_login_at: string | number | null; password_hash?: string;
};

const toAdmin = (r: AdminRow): Admin => ({
  id: r.id, name: r.name, email: r.email, role: r.role, active: r.active,
  createdAt: Number(r.created_at),
  lastLoginAt: r.last_login_at == null ? null : Number(r.last_login_at),
});

export async function listAdmins(): Promise<Admin[]> {
  const rows = (await sql()`select id, name, email, role, active, created_at, last_login_at
                            from admins order by role, created_at`) as AdminRow[];
  return rows.map(toAdmin);
}

export async function countAdmins(): Promise<number> {
  const rows = (await sql()`select count(*)::int as n from admins`) as { n: number }[];
  return rows[0]?.n ?? 0;
}

export async function findAdminByEmail(email: string): Promise<(Admin & { passwordHash: string }) | null> {
  const rows = (await sql()`select * from admins where lower(email) = lower(${email})`) as AdminRow[];
  if (!rows.length) return null;
  return { ...toAdmin(rows[0]), passwordHash: rows[0].password_hash! };
}

export async function findAdminById(id: string): Promise<Admin | null> {
  const rows = (await sql()`select * from admins where id = ${id}`) as AdminRow[];
  return rows.length ? toAdmin(rows[0]) : null;
}

export async function createAdmin(a: {
  id: string; name: string; email: string; passwordHash: string; role: Role; createdBy: string | null;
}): Promise<Admin> {
  const now = Date.now();
  await sql()`insert into admins (id, name, email, password_hash, role, active, created_at, created_by)
              values (${a.id}, ${a.name}, ${a.email.toLowerCase()}, ${a.passwordHash}, ${a.role}, true, ${now}, ${a.createdBy})`;
  return { id: a.id, name: a.name, email: a.email.toLowerCase(), role: a.role, active: true, createdAt: now, lastLoginAt: null };
}

export async function setAdminActive(id: string, active: boolean): Promise<void> {
  await sql()`update admins set active = ${active} where id = ${id}`;
  if (!active) await sql()`delete from sessions where admin_id = ${id}`;
}

export async function setAdminPassword(id: string, passwordHash: string): Promise<void> {
  await sql()`update admins set password_hash = ${passwordHash} where id = ${id}`;
  await sql()`delete from sessions where admin_id = ${id}`;
}

export async function deleteAdmin(id: string): Promise<void> {
  await sql()`delete from admins where id = ${id}`;
}

export async function touchLogin(id: string): Promise<void> {
  await sql()`update admins set last_login_at = ${Date.now()} where id = ${id}`;
}

/* ---------- sessions ---------- */

export async function createSession(token: string, adminId: string, ttlMs: number): Promise<void> {
  const now = Date.now();
  await sql()`insert into sessions (token, admin_id, created_at, expires_at)
              values (${token}, ${adminId}, ${now}, ${now + ttlMs})`;
}

export async function findSession(token: string): Promise<Admin | null> {
  const rows = (await sql()`select a.id, a.name, a.email, a.role, a.active, a.created_at, a.last_login_at
                            from sessions s join admins a on a.id = s.admin_id
                            where s.token = ${token} and s.expires_at > ${Date.now()} and a.active = true`) as AdminRow[];
  return rows.length ? toAdmin(rows[0]) : null;
}

export async function deleteSession(token: string): Promise<void> {
  await sql()`delete from sessions where token = ${token}`;
}

export async function purgeSessions(): Promise<void> {
  await sql()`delete from sessions where expires_at < ${Date.now()}`;
}

/* ---------- sign-in codes ---------- */

export type LoginCode = {
  id: string;
  adminId: string;
  codeHash: string;
  createdAt: number;
  expiresAt: number;
  tries: number;
  sends: number;
};

type LoginCodeRow = {
  id: string;
  admin_id: string;
  code_hash: string;
  created_at: string | number;
  expires_at: string | number;
  tries: number;
  sends: number;
};

const toLoginCode = (r: LoginCodeRow): LoginCode => ({
  id: r.id,
  adminId: r.admin_id,
  codeHash: r.code_hash,
  createdAt: Number(r.created_at),
  expiresAt: Number(r.expires_at),
  tries: r.tries,
  sends: r.sends,
});

/**
 * Starts the code step. Any code this admin was already waiting on is thrown
 * away, so only the newest one can ever work, and expired rows from anyone
 * else go with it.
 */
export async function createLoginCode(
  id: string,
  adminId: string,
  codeHash: string,
  ttlMs: number,
): Promise<void> {
  const now = Date.now();
  await sql()`delete from login_codes where admin_id = ${adminId} or expires_at < ${now}`;
  await sql()`insert into login_codes (id, admin_id, code_hash, created_at, expires_at)
              values (${id}, ${adminId}, ${codeHash}, ${now}, ${now + ttlMs})`;
}

/** The code this admin is already waiting on, if it is still alive. Used to
    stop a second email going out the moment someone taps the button twice. */
export async function getLiveLoginCode(adminId: string): Promise<LoginCode | null> {
  const rows = (await sql()`select * from login_codes
                            where admin_id = ${adminId} and expires_at > ${Date.now()}
                            order by created_at desc limit 1`) as LoginCodeRow[];
  return rows.length ? toLoginCode(rows[0]) : null;
}

export async function getLoginCode(id: string): Promise<LoginCode | null> {
  const rows = (await sql()`select * from login_codes where id = ${id}`) as LoginCodeRow[];
  return rows.length ? toLoginCode(rows[0]) : null;
}

/** Counts a wrong guess. The route gives up once this passes the limit. */
export async function countLoginTry(id: string): Promise<void> {
  await sql()`update login_codes set tries = tries + 1 where id = ${id}`;
}

/** Puts a fresh code on the same row and clears the wrong guesses. */
export async function replaceLoginCode(id: string, codeHash: string, ttlMs: number): Promise<void> {
  const now = Date.now();
  await sql()`update login_codes
              set code_hash = ${codeHash}, created_at = ${now}, expires_at = ${now + ttlMs},
                  tries = 0, sends = sends + 1
              where id = ${id}`;
}

export async function deleteLoginCode(id: string): Promise<void> {
  await sql()`delete from login_codes where id = ${id}`;
}

/* ---------- audit logs ---------- */

type AuditRow = {
  id: string;
  at: string | number;
  actor_id: string | null;
  actor_name: string;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  before_data: unknown;
  after_data: unknown;
};

const toAudit = (r: AuditRow): AuditLog => ({
  id: r.id,
  at: Number(r.at),
  actorId: r.actor_id,
  actorName: r.actor_name,
  actorRole: r.actor_role,
  action: r.action,
  entityType: r.entity_type,
  entityId: r.entity_id,
  summary: r.summary,
  beforeData: r.before_data ?? null,
  afterData: r.after_data ?? null,
});

/** Records an activity entry. Never throws so a missing migration never blocks booking operations. */
export async function logAudit(entry: {
  actorId?: string | null;
  actorName: string;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  beforeData?: unknown;
  afterData?: unknown;
}): Promise<void> {
  try {
    const id = 'aud_' + randomBytes(9).toString('base64url');
    await sql()`insert into audit_logs
                  (id, "at", actor_id, actor_name, actor_role, action, entity_type, entity_id, summary, before_data, after_data)
                values (
                  ${id}, ${Date.now()}, ${entry.actorId ?? null}, ${entry.actorName}, ${entry.actorRole ?? null},
                  ${entry.action}, ${entry.entityType}, ${entry.entityId}, ${entry.summary},
                  ${entry.beforeData !== undefined ? JSON.stringify(entry.beforeData) : null}::jsonb,
                  ${entry.afterData !== undefined ? JSON.stringify(entry.afterData) : null}::jsonb
                )`;
  } catch (e) {
    console.error('[audit] logAudit failed', e);
  }
}

export async function listAuditLogs(limit = 100): Promise<AuditLog[]> {
  try {
    const rows = (await sql()`select id, "at", actor_id, actor_name, actor_role, action, entity_type, entity_id,
                                     summary, before_data, after_data
                              from audit_logs order by "at" desc limit ${limit}`) as AuditRow[];
    return rows.map(toAudit);
  } catch (e) {
    console.error('[audit] listAuditLogs failed', e);
    return [];
  }
}

/* ---------- backups ---------- */

type BackupRow = {
  id: string;
  backup_date: string;
  created_at: string | number;
  trigger: 'auto' | 'manual';
  counts: BackupCounts;
  data?: BackupPayload;
  size_bytes: number;
  emailed_to: string | null;
  created_by: string | null;
};

const toBackupSummary = (r: BackupRow): BackupSummary => ({
  id: r.id,
  backupDate: r.backup_date,
  createdAt: Number(r.created_at),
  trigger: r.trigger,
  counts: r.counts,
  sizeBytes: Number(r.size_bytes),
  emailedTo: r.emailed_to,
  createdBy: r.created_by,
});

export async function hasBackupForDate(backupDate: string): Promise<boolean> {
  const rows = (await sql()`select 1 as ok from backups
                            where backup_date = ${backupDate} and trigger = 'auto'
                            limit 1`) as { ok: number }[];
  return rows.length > 0;
}

export async function createBackupSnapshot(opts: {
  backupDate: string;
  trigger: 'auto' | 'manual';
  createdBy?: string | null;
  retainCount?: number;
}): Promise<{ backup: BackupRecord; created: boolean }> {
  const now = Date.now();
  const [bookings, settings, admins] = await Promise.all([
    listBookings(),
    getSettings(),
    listAdmins(),
  ]);
  const counts: BackupCounts = {
    bookings: bookings.length,
    payments: bookings.reduce((sum, b) => sum + b.payments.length, 0),
    admins: admins.length,
  };
  const payload: BackupPayload = {
    version: 1,
    exportedAt: now,
    backupDate: opts.backupDate,
    settings,
    bookings,
    admins,
  };
  const json = JSON.stringify(payload);
  const sizeBytes = Buffer.byteLength(json, 'utf8');
  const id =
    opts.trigger === 'auto'
      ? `bak_auto_${opts.backupDate.replace(/-/g, '')}`
      : `bak_${opts.backupDate.replace(/-/g, '')}_${randomBytes(4).toString('hex')}`;

  const inserted = (await sql()`insert into backups (id, backup_date, created_at, trigger, counts, data, size_bytes, emailed_to, created_by)
                                  values (${id}, ${opts.backupDate}, ${now}, ${opts.trigger}, ${JSON.stringify(counts)}::jsonb,
                                          ${json}::jsonb, ${sizeBytes}, null, ${opts.createdBy ?? null})
                                  on conflict (id) do nothing
                                  returning id`) as { id: string }[];

  if (!inserted.length) {
    const existing = await getBackup(id);
    if (existing) return { backup: existing, created: false };
  }

  const retain = opts.retainCount ?? 90;
  await sql()`delete from backups
              where id in (
                select id from backups order by created_at desc offset ${retain}
              )`;

  return {
    created: true,
    backup: {
      id,
      backupDate: opts.backupDate,
      createdAt: now,
      trigger: opts.trigger,
      counts,
      sizeBytes,
      emailedTo: null,
      createdBy: opts.createdBy ?? null,
      data: payload,
    },
  };
}

export async function setBackupEmailed(id: string, emailedTo: string): Promise<void> {
  await sql()`update backups set emailed_to = ${emailedTo} where id = ${id}`;
}

export async function listBackups(limit = 30): Promise<BackupSummary[]> {
  try {
    const rows = (await sql()`select id, backup_date, created_at, trigger, counts, size_bytes, emailed_to, created_by
                              from backups order by created_at desc limit ${limit}`) as BackupRow[];
    return rows.map(toBackupSummary);
  } catch (e) {
    console.error('[backups] listBackups failed', e);
    return [];
  }
}

export async function getBackup(id: string): Promise<BackupRecord | null> {
  const rows = (await sql()`select * from backups where id = ${id}`) as BackupRow[];
  if (!rows.length || !rows[0].data) return null;
  return { ...toBackupSummary(rows[0]), data: rows[0].data };
}
