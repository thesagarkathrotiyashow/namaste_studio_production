/* Prices, payments and what counts as received.
   Ported from the preview app; the arithmetic is unchanged. */

import { r2, inr, dayNum, addDays } from './format';
import type { Acct, Booking, Item, Payment, Priceable, Room, Settings, SvcChoice } from './types';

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

/** Every amount shown anywhere comes from here. */
export function calc(b: Priceable): Calc {
  const mins = b.start == null ? 0 : b.end - b.start;
  const svc = r2(b.unit === 'fixed' ? b.rate : (b.rate * mins) / 60);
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
  const fd = b.fullDisc;
  const off = fd
    ? Math.min(total, fd.type === 'pct' ? r2((total * Math.min(100, fd.value)) / 100) : fd.value)
    : 0;
  return { mins, svc, add, ed, tr, sub, disc, promo, net, gst, total, off, full: r2(total - off), half: r2(total / 2) };
}

export const pays = (b: Booking): Payment[] => b.payments || (b.payments = []);
export const vPays = (b: Booking) => pays(b).filter((p) => p.verified);
export const uPays = (b: Booking) => pays(b).filter((p) => !p.verified);
export const collected = (b: Booking) => r2(vPays(b).reduce((s, p) => s + p.amount, 0));
export const byAcct = (b: Booking, a: Acct) =>
  r2(vPays(b).filter((p) => p.method === a).reduce((s, p) => s + p.amount, 0));

/** What the client owes in total, given the option they chose. */
export const due = (b: Booking, c: Calc) => (b.option === 'full' ? c.full : c.total);
/** A booking is confirmed once at least one payment is verified. */
export const confirmed = (b: Booking) => b.status !== 'cancelled' && vPays(b).length > 0;
export const balance = (b: Booking, c: Calc) => (confirmed(b) ? Math.max(0, r2(due(b, c) - collected(b))) : 0);

export const money0 = (p: number) => (p ? inr(p) : 'Included');
export const itemLabel = (i: Item) =>
  i.name + (i.unit === 'minute' ? ` (${i.qty} min)` : i.qty > 1 ? ` ×${i.qty}` : '');
export const hrsOf = (b: Booking) => (b.end - b.start) / 60;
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
/** Does this room already have a booking across [a,z) on day d? */
export const occupied = (list: Booking[], R: Room, d: string, a: number, z: number, exceptId?: string | null) => {
  if (!d) return false;
  const A = dayNum(d) * 1440 + a;
  const Z = dayNum(d) * 1440 + z;
  return list.some(
    (b) =>
      b.room === R &&
      b.id !== exceptId &&
      b.status !== 'cancelled' &&
      A < dayNum(b.date) * 1440 + b.end &&
      Z > dayNum(b.date) * 1440 + b.start,
  );
};
/** Outdoor shoots never block a studio room, so they are always free. */
export const isFree = (list: Booking[], R: Room, d: string, a: number, z: number, exceptId?: string | null) =>
  R === 'outdoor' || !occupied(list, R, d, a, z, exceptId);

export const sortedBookings = (L: Booking[]) =>
  [...L].sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
export const onDay = (b: Booking, d: string) => b.date === d || (b.end > 1440 && addDays(b.date, 1) === d);
