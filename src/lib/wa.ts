/* The WhatsApp messages the studio sends.
   Formatted with plain WhatsApp bold/bullets (no 4-byte emojis or variation
   selectors) so links never render replacement characters across Windows,
   WhatsApp Web or phones. */

import { fD, fH, fT, fTn, inr, r2, ROOMS } from './format';
import { bookingLink } from './site';
import { bookingSessions, calc, collected, due, gbFor, hrsOf, itemLabel, pays } from './money';
import type { Booking, Settings } from './types';

export const driveNote = (S: Settings, b: Booking) => [
  'Please share your Google Drive link with us.',
  `We need ${S.gbPerHour || 60} GB of space for every 1 hour of shoot. For your ${+hrsOf(b).toFixed(1)}-hour booking, please keep at least ${gbFor(S, b)} GB free.`,
  'Make sure the link is open to anyone, or give us Editor access, so we can upload your data.',
];

function slotLines(b: Booking): string[] {
  const ss = bookingSessions(b);
  if (ss.length <= 1) {
    return [
      `*Service:* ${b.svcName}`,
      b.room === 'outdoor' ? '*Location:* Outdoor shoot' : `*Studio:* ${ROOMS[b.room].name}`,
      `*Date:* ${fD(b.date)}`,
      `*Time:* ${fT(b.start)} - ${fTn(b.end)} (${fH(b.end - b.start)})`,
    ];
  }
  return [
    `*Slots (${ss.length}):*`,
    ...ss.map(
      (s, i) =>
        `${i + 1}. ${s.room === 'outdoor' ? 'Outdoor shoot' : ROOMS[s.room].name} - ${s.svcName} (${fD(s.date)}, ${fT(s.start)} - ${fTn(s.end)}, ${fH(s.end - s.start)})`,
    ),
  ];
}

/** First message: booking details and the payment link. */
export function waMsg(S: Settings, b: Booking) {
  const c = calc(b);
  const ss = bookingSessions(b);
  const hasStudio = ss.some((s) => s.room !== 'outdoor');
  const L = [
    `Namaste ${b.name},`, '',
    `Thank you for choosing ${S.studio}. Here are your booking details:`, '',
    `*Booking ID:* ${b.id}`,
    ...slotLines(b),
  ];
  const ad = b.items.filter((i) => i.kind === 'addon');
  const ed = b.items.filter((i) => i.kind === 'edit');
  if (ad.length) L.push(`*Add-ons:* ${ad.map(itemLabel).join(', ')}`);
  if (ed.length) L.push(`*Editing:* ${ed.map(itemLabel).join(', ')}`);
  if (c.tr) L.push(`*Travel:* ${inr(c.tr)}`);
  L.push(
    '',
    `*Total:* ${inr(c.total)}${b.gst ? ' (incl. 18% GST)' : ''}${c.disc ? `, you save ${inr(c.disc)}` : ''}`,
    c.off ? `- Pay in full and save ${inr(c.off)}: ${inr(c.full)}` : `- Pay in full: ${inr(c.full)}`,
    `- Or pay half now: ${inr(c.half)}`,
  );
  L.push('', 'View your booking and pay here:', bookingLink(b.link));
  if (hasStudio) L.push('', `*Address:* ${S.address}`, `Map: ${S.map}`);
  L.push(
    '',
    "For us, this isn't just a booking. It's the start of a creative partnership, and we can't wait to create something great together.",
    '',
    `Team ${S.studio}`,
    `Phone: ${S.phone}`,
  );
  return L.join('\n');
}

/** Chasing the remaining amount. */
export function waBalMsg(S: Settings, b: Booking, bal: number) {
  return [
    `Namaste ${b.name},`, '',
    `Thank you for your payment of ${inr(collected(b))} for booking ${b.id}.`, '',
    ...slotLines(b), '',
    `*Remaining amount:* ${inr(bal)}`,
    'You can pay the remaining amount here:',
    bookingLink(b.link), '',
    "Once it's paid, upload the screenshot on the same page and we'll confirm it.", '',
    `Team ${S.studio}`,
    `Phone: ${S.phone}`,
  ].join('\n');
}

/** Everything one client still owes, across all of their bookings, each with
    its own payment link. Sent from the client's pending-payments panel. */
export function waDuesMsg(S: Settings, rows: { booking: Booking; dueAmt: number }[], name: string) {
  const total = r2(rows.reduce((s, x) => s + x.dueAmt, 0));
  const L = [
    `Namaste ${name},`, '',
    rows.length === 1
      ? 'Here is the pending amount on your booking:'
      : `Here are the pending amounts on your ${rows.length} bookings:`,
    '',
  ];
  rows.forEach(({ booking: b, dueAmt }, i) => {
    L.push(
      `*${i + 1}. Booking ${b.id}*`,
      ...slotLines(b),
      `*Pending:* ${inr(dueAmt)}`,
      `Pay here: ${bookingLink(b.link)}`,
      '',
    );
  });
  if (rows.length > 1) L.push(`*Total pending:* ${inr(total)}`, '');
  L.push(
    "Once paid, upload the screenshot on the same page and we'll confirm it.", '',
    `Team ${S.studio}`,
    `Phone: ${S.phone}`,
  );
  return L.join('\n');
}

/** Confirmation after a payment is verified. pid is the payment being verified now. */
export function waConfirmMsg(S: Settings, b: Booking, pid: string) {
  const c = calc(b);
  const ps = pays(b);
  const now = ps.find((p) => p.id === pid);
  const ok = ps.filter((p) => p.verified || p.id === pid);
  const got = r2(ok.reduce((s, p) => s + p.amount, 0));
  const first = ok.length === 1 || !ps.some((p) => p.verified && p.id !== pid);
  const pend = Math.max(0, r2(due(b, c) - got));
  const hasStudio = bookingSessions(b).some((s) => s.room !== 'outdoor');
  const L = [`Namaste ${b.name},`, ''];
  if (first) L.push(pend ? '*Your booking is confirmed!*' : '*Your booking is confirmed and fully paid!*');
  else L.push(`*We've received your payment of ${inr(now ? now.amount : got)}.*` + (pend ? '' : ' Your booking is now fully paid.'));
  L.push(
    '',
    `*Booking ID:* ${b.id}`,
    ...slotLines(b),
    '',
  );
  const kind = !pend
    ? b.option === 'full' ? 'full payment' : 'fully paid'
    : b.option === 'half' && ok.length === 1 && Math.abs(got - c.half) < 1 ? 'half payment' : 'part payment';
  L.push(`*Payment received:* ${inr(got)} (${kind})`);
  L.push(pend ? `*Pending:* ${inr(pend)}. You can pay it at the studio or here: ${bookingLink(b.link)}` : 'Nothing pending. Thank you!');
  if (!b.dataShared) L.push('', ...driveNote(S, b).map((t) => `*${t}*`));
  if (hasStudio) L.push('', `*Address:* ${S.address}`, `Map: ${S.map}`);
  L.push('', `Team ${S.studio}`, `Phone: ${S.phone}`);
  return L.join('\n');
}

const wa = (mobile: string, text: string) =>
  `https://api.whatsapp.com/send?phone=91${mobile}&text=${encodeURIComponent(text)}`;
export const waLink = (S: Settings, b: Booking) => wa(b.mobile, waMsg(S, b));
export const waBalLink = (S: Settings, b: Booking, bal: number) => wa(b.mobile, waBalMsg(S, b, bal));
export const waDuesLink = (S: Settings, rows: { booking: Booking; dueAmt: number }[], mobile: string, name: string) =>
  wa(mobile, waDuesMsg(S, rows, name));
export const waConfirmLink = (S: Settings, b: Booking, pid: string) => wa(b.mobile, waConfirmMsg(S, b, pid));
