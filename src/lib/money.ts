/* Prices, payments and what counts as received.
   Ported from the preview app; the arithmetic is unchanged. */

import { r2, inr, dayNum, addDays } from './format';
import type { Acct, Booking, BookingSession, Item, Payment, Priceable, Room, Settings, SvcChoice } from './types';

export const ACCT: Record<Acct, string> = {
  upsure: 'Upsure account',
  akash: 'Akash account',
  cash: 'Cash',
};

/** With GST the money goes to the Upsure account, without GST to Akash. */
export const acctFor = (b: { gst: boolean }): Acct => (b.gst ? 'upsure' : 'akash');

export const unitWord = (u: string) => (u === 'minute' ? 'minute' : u === 'reel' ? 'reel' : 'item');

/** The services available for a room, with the price for that room. */
export const svcList = (S: Settings, r: Room): SvcChoice[] =>
  r === 'outdoor'
    ? S.outdoorSvc.map((s) => ({ id: s.id, name: s.name, price: s.price, unit: s.unit }))
    : S.studioSvc.map((s) => ({ id: s.id, name: s.name, price: s[r], unit: 'hour' as const }));

/** The full-payment discount that applies to a service today. */
export const fpFor = (S: Settings, id: string) => {
  const f = S.fullPay;
  return f && f.value > 0 && !(f.except || []).includes(id) ? { type: f.type, value: f.value } : null;
};

const lineSum = (a: Item[]) => a.reduce((s, i) => s + i.price * i.qty, 0);

export type Calc = {
  mins: number; svc: number; add: number; ed: number; tr: number; sub: number;
  disc: number; promo: number; net: number; gst: number; total: number;
  off: number; full: number; half: number;
};

/** Expands a booking (single or multi-slot) into its list of studio sessions. */
export function bookingSessions(b: {
  room: Room;
  svcId?: string;
  svcName?: string;
  rate: number;
  unit: string;
  date: string;
  start: number | null;
  end: number;
  sessions?: BookingSession[];
}): BookingSession[] {
  if (b.sessions && b.sessions.length > 0) return b.sessions;
  if (b.start == null) return [];
  return [
    {
      id: 's1',
      room: b.room,
      svcId: b.svcId ?? '',
      svcName: b.svcName ?? '',
      rate: b.rate,
      unit: b.unit === 'fixed' ? 'fixed' : 'hour',
      date: b.date,
      start: b.start,
      end: b.end,
    },
  ];
}

export const hasOutdoor = (b: { room: Room; sessions?: BookingSession[] }) =>
  b.sessions && b.sessions.length > 0 ? b.sessions.some((s) => s.room === 'outdoor') : b.room === 'outdoor';

/** Every amount shown anywhere comes from here. */
export function calc(b: Priceable): Calc {
  const hasSessions = Boolean(b.sessions && b.sessions.length > 0);
  const mins = hasSessions
    ? b.sessions!.reduce((s, x) => s + Math.max(0, x.end - x.start), 0)
    : b.start == null
      ? 0
      : b.end - b.start;
  const svc = hasSessions
    ? r2(
        b.sessions!.reduce(
          (s, x) => s + (x.unit === 'fixed' ? x.rate : (x.rate * Math.max(0, x.end - x.start)) / 60),
          0,
        ),
      )
    : r2(b.unit === 'fixed' ? b.rate : (b.rate * mins) / 60);
  const add = r2(lineSum(b.items.filter((i) => i.kind === 'addon')));
  const ed = r2(lineSum(b.items.filter((i) => i.kind === 'edit')));
  const tr = r2(b.travel || 0);
  const sub = r2(svc + add + ed + tr);
  const disc = r2(b.discType === 'pct' ? (sub * Math.min(100, b.discVal || 0)) / 100 : Math.min(b.discVal || 0, sub));
  const after = r2(sub - disc);
  const promo = b.promo
    ? r2(b.promo.type === 'pct' ? (after * Math.min(100, b.promo.value)) / 100 : Math.min(b.promo.value, after))
    : 0;
  const net = r2(after - promo);
  const gst = b.gst ? r2(net * 0.18) : 0;
  const total = r2(net + gst);
  // Staff can waive the full-payment discount per booking. The stored value is
  // left alone so putting it back restores the original amount.
  const fd = b.fullDiscWaived ? null : b.fullDisc;
  const off = fd
    ? Math.min(total, fd.type === 'pct' ? r2((total * Math.min(100, fd.value)) / 100) : fd.value)
    : 0;
  return { mins, svc, add, ed, tr, sub, disc, promo, net, gst, total, off, full: r2(total - off), half: r2(total / 2) };
}

export const pays = (b: Booking): Payment[] => b.payments || (b.payments = []);
export const vPays = (b: Booking) => pays(b).filter((p) => p.verified);
export const uPays = (b: Booking) => pays(b).filter((p) => !p.verified);
/* ---- what was received, and where it went ----

   A client may deduct tax at source. When they do, `amount` on the payment is
   the GROSS the booking is credited with and `tdsAmount` is what they held
   back, so three figures have to stay in step:

       collected()   gross   - what the booking is credited with, so it settles
       tdsHeld()     TDS     - held back by the client, recoverable later
       netReceived() net     - what actually reached the accounts

   and always  collected = netReceived + tdsHeld.

   `byAcct` reports the NET, because an account total is meant to match what the
   bank statement shows. Payments with no TDS are unaffected: tdsAmount is null,
   so net equals gross exactly as before. */

/** The gross credited to the booking. This is what clears the balance. */
export const collected = (b: Booking) => r2(vPays(b).reduce((s, p) => s + p.amount, 0));
/** Tax the clients held back on verified payments. Recoverable, not lost. */
export const tdsHeld = (b: Booking) => r2(vPays(b).reduce((s, p) => s + (p.tdsAmount ?? 0), 0));
/** What actually landed in the accounts. */
export const netReceived = (b: Booking) => r2(collected(b) - tdsHeld(b));
/** Net of TDS, so this reconciles with the bank. */
export const byAcct = (b: Booking, a: Acct) =>
  r2(vPays(b).filter((p) => p.method === a).reduce((s, p) => s + p.amount - (p.tdsAmount ?? 0), 0));

/** What the client owes in total, given the option they chose. */
export const due = (b: Booking, c: Calc) => (b.option === 'full' ? c.full : c.total);
/** A booking is confirmed once at least one payment is verified. */
export const confirmed = (b: Booking) => b.status !== 'cancelled' && vPays(b).length > 0;
export const balance = (b: Booking, c: Calc) => (confirmed(b) ? Math.max(0, r2(due(b, c) - collected(b))) : 0);

/** One client's mobile, as a bare 10-digit number, so "+91 98xxx" and "98xxx"
    are recognised as the same person. */
export const normMob = (m: string) => {
  const d = m.replace(/\D/g, '');
  return d.length === 12 && d.startsWith('91') ? d.slice(2) : d;
};

/** Every active booking of one client that still owes money, newest first.
    `exceptId` leaves out the booking you are already looking at.

    This is the single source for both the split-payment box in the drawer and
    the client's pending-payments panel, so the two can never disagree. */
export const clientDues = (
  all: Booking[],
  mobile: string,
  exceptId?: string | null,
): { booking: Booking; dueAmt: number }[] => {
  const mob = normMob(mobile);
  return all
    .filter((x) => x.id !== exceptId && x.status !== 'cancelled' && normMob(x.mobile) === mob)
    .map((x) => {
      const xc = calc(x);
      const xDue = confirmed(x) ? balance(x, xc) : due(x, xc);
      return { booking: x, dueAmt: r2(xDue) };
    })
    .filter((x) => x.dueAmt > 0)
    .sort((p, q) => q.booking.date.localeCompare(p.booking.date));
};

export const money0 = (p: number) => (p ? inr(p) : 'Included');
export const itemLabel = (i: Item) =>
  i.name + (i.unit === 'minute' ? ` (${i.qty} min)` : i.qty > 1 ? ` ×${i.qty}` : '');
export const hrsOf = (b: Booking) =>
  bookingSessions(b).reduce((s, x) => s + (x.end - x.start), 0) / 60;
export const gbFor = (S: Settings, b: Booking) => Math.ceil((S.gbPerHour || 60) * hrsOf(b));

/** Which UPI account this booking is paid into. */
export const payTo = (S: Settings, b: { gst: boolean }) =>
  b.gst ? { upi: S.upi1, pn: S.pn1 || S.studio } : { upi: S.upi0, pn: S.pn0 || S.studio };

export const upiLink = (S: Settings, b: Booking, amt: number, mode: string) => {
  const t = payTo(S, b);
  return (
    'upi://pay?pa=' +
    t.upi.trim().replace(/[^A-Za-z0-9.\-_@]/g, '') +
    '&pn=' + encodeURIComponent(t.pn.replace(/[^A-Za-z0-9 .]/g, '').trim()) +
    '&am=' + amt.toFixed(2) +
    '&cu=INR&tn=' + encodeURIComponent(b.id.replace(/-/g, '') + ' ' + mode)
  );
};

/** App-specific deep links built from a standard `upi://pay?...` URL. */
export function upiAppLinks(upiHref: string) {
  const q = upiHref.replace(/^upi:\/\/pay\?/, '');
  return {
    generic: upiHref,
    android: {
      gpay: `intent://pay?${q}#Intent;scheme=upi;package=com.google.android.apps.nbu.paisa.user;end;`,
      phonepe: `intent://pay?${q}#Intent;scheme=upi;package=com.phonepe.app;end;`,
      paytm: `intent://pay?${q}#Intent;scheme=upi;package=net.one97.paytm;end;`,
    },
    ios: {
      gpay: `tez://upi/pay?${q}`,
      phonepe: `phonepe://pay?${q}`,
      paytm: `paytmmp://pay?${q}`,
    },
  };
}

/* ---- status, shared by the table, the day schedule and the detail panel ---- */
export type StatusKey = 'sent' | 'check' | 'half' | 'full' | 'cancelled';

export const stKey = (b: Booking): StatusKey =>
  b.status === 'cancelled'
    ? 'cancelled'
    : uPays(b).length
      ? 'check'
      : confirmed(b)
        ? balance(b, calc(b)) > 0 ? 'half' : 'full'
        : 'sent';

export const stText = (b: Booking) => {
  const k = stKey(b);
  if (k === 'half') {
    const c = calc(b);
    const half = b.option === 'half' && vPays(b).length === 1 && Math.abs(collected(b) - c.half) < 1;
    return `${half ? 'Half paid' : 'Part paid'}, ${inr(balance(b, c))} due`;
  }
  if (k === 'check') return confirmed(b) ? 'Balance to verify' : 'Payment to verify';
  return { sent: 'Awaiting payment', full: 'Fully paid', cancelled: 'Cancelled' }[k];
};

/* ---- slot conflicts ---- */
export type SlotWindow = { room: Room; date: string; start: number; end: number };

const slotOverlap = (d1: string, a1: number, z1: number, d2: string, a2: number, z2: number) =>
  dayNum(d1) * 1440 + a1 < dayNum(d2) * 1440 + z2 && dayNum(d1) * 1440 + z1 > dayNum(d2) * 1440 + a2;

/** Does this room already have a booking (or sibling session) across [a,z) on day d? */
export const occupied = (
  list: Booking[],
  R: Room,
  d: string,
  a: number,
  z: number,
  exceptId?: string | null,
  extraSessions?: SlotWindow[],
) => {
  if (!d) return false;
  if (extraSessions?.some((s) => s.room === R && s.date && slotOverlap(d, a, z, s.date, s.start, s.end))) {
    return true;
  }
  return list.some(
    (b) =>
      b.id !== exceptId &&
      b.status !== 'cancelled' &&
      bookingSessions(b).some((s) => s.room === R && slotOverlap(d, a, z, s.date, s.start, s.end)),
  );
};
/** Outdoor shoots never block a studio room, so they are always free. */
export const isFree = (
  list: Booking[],
  R: Room,
  d: string,
  a: number,
  z: number,
  exceptId?: string | null,
  extraSessions?: SlotWindow[],
) => R === 'outdoor' || !occupied(list, R, d, a, z, exceptId, extraSessions);

export const sortedBookings = (L: Booking[]) =>
  [...L].sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
export const sessionOnDay = (s: { date: string; end: number }, d: string) =>
  s.date === d || (s.end > 1440 && addDays(s.date, 1) === d);
export const onDay = (b: Booking, d: string) => bookingSessions(b).some((s) => sessionOnDay(s, d));
