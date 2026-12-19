/* What the client's own booking page is allowed to see.
   The price list, promo codes, other bookings and the screenshots
   never leave the server. */

import { r2 } from './format';
import { balance, calc, collected, confirmed, due, upiLink, payTo, uPays } from './money';
import { driveNote } from './wa';
import type { Booking, Settings } from './types';

export type PublicView = {
  booking: {
    id: string; name: string; mobile: string; email: string;
    room: Booking['room']; svcName: string; date: string; start: number; end: number;
    rate: number; unit: Booking['unit']; sessions?: Booking['sessions']; items: Booking['items']; travel: number;
    discType: Booking['discType']; discVal: number; gst: boolean;
    fullDisc: Booking['fullDisc']; promo: Booking['promo'];
    status: Booking['status']; option: Booking['option'];
    rejected: boolean; dataShared: string | null;
  };
  amounts: ReturnType<typeof calc> & { collected: number; balance: number; due: number };
  /** awaiting = nothing paid; checking = a screenshot is waiting to be verified. */
  state: 'cancelled' | 'awaiting' | 'checking' | 'confirmed';
  pendingAmount: number;
  canPay: boolean;
  canUsePromo: boolean;
  studio: { name: string; phone: string; address: string; map: string };
  pay: { upi: string; pn: string; links: { full: string; half: string; balance: string } };
  drive: string[] | null;
};

export function publicView(S: Settings, b: Booking): PublicView {
  const c = calc(b);
  const isConfirmed = confirmed(b);
  const pending = uPays(b);
  const pendingAmount = r2(pending.reduce((s, p) => s + p.amount, 0));
  const bal = balance(b, c);
  const t = payTo(S, b);

  const state: PublicView['state'] =
    b.status === 'cancelled' ? 'cancelled'
      : pending.length ? 'checking'
        : isConfirmed ? 'confirmed'
          : 'awaiting';

  return {
    booking: {
      id: b.id, name: b.name, mobile: b.mobile, email: b.email,
      room: b.room, svcName: b.svcName, date: b.date, start: b.start, end: b.end,
      rate: b.rate, unit: b.unit, sessions: b.sessions, items: b.items, travel: b.travel,
      discType: b.discType, discVal: b.discVal, gst: b.gst,
      // The effective discount, so this can never contradict `amounts` below
      // when staff have waived it. TDS fields are deliberately absent from this
      // whole view: nothing about a client's own deduction is sent back to them.
      fullDisc: b.fullDiscWaived ? null : b.fullDisc, promo: b.promo ?? null,
      status: b.status, option: b.option,
      rejected: Boolean(b.rejected), dataShared: b.dataShared ?? null,
    },
    amounts: { ...c, collected: collected(b), balance: bal, due: due(b, c) },
    state,
    pendingAmount,
    // Nothing to pay while a screenshot is being checked, or once it is settled.
    canPay: b.status !== 'cancelled' && !pending.length && (!isConfirmed || bal > 0),
    canUsePromo: b.status !== 'cancelled' && !isConfirmed && !pending.length,
    studio: { name: S.studio, phone: S.phone, address: S.address, map: S.map },
    pay: {
      upi: t.upi,
      pn: t.pn,
      links: {
        full: t.upi ? upiLink(S, b, c.full, 'Full') : '',
        half: t.upi ? upiLink(S, b, c.half, 'Half') : '',
        balance: t.upi && bal > 0 ? upiLink(S, b, bal, 'Balance') : '',
      },
    },
    drive: isConfirmed && !b.dataShared ? driveNote(S, b) : null,
  };
}
