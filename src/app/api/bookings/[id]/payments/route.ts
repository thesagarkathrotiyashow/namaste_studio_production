import { bad, body, fail, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { addPayment, getBooking, logAudit, setBookingOption, setRejected } from '@/lib/repo';
import { ACCT, balance, calc, confirmed } from '@/lib/money';
import { parseTds, tdsNote } from '@/lib/tds';
import { r2, uid } from '@/lib/format';
import type { Acct, Booking, Payment } from '@/lib/types';

type Ctx = { params: Promise<{ id: string }> };
type SplitInput = { bookingId?: unknown; amount?: unknown };

/** Cash at the studio, or a transfer the studio has already checked.
    Supports recording across multiple bookings of a client in one step. */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const booking = await getBooking(id);
    if (!booking) return bad('That booking no longer exists.', 404);
    if (booking.status === 'cancelled') return bad('This booking is cancelled.');

    const input = await body<{
      amount?: unknown;
      method?: unknown;
      date?: unknown;
      option?: unknown;
      note?: unknown;
      allowOver?: unknown;
      splits?: SplitInput[];
      tdsPct?: unknown;
      tdsAmount?: unknown;
      tdsSection?: unknown;
    }>(req);

    const amount = r2(typeof input.amount === 'number' ? input.amount : parseFloat(String(input.amount)));
    if (!(amount > 0)) return bad('Enter the amount received.');

    const method = (['cash', 'akash', 'upsure'] as Acct[]).includes(input.method as Acct)
      ? (input.method as Acct)
      : null;
    if (!method) return bad('Choose where the money was received.');

    const date = String(input.date ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad('Pick the date the money was received.');
    const [y, m, d] = date.split('-').map(Number);
    const payAt = new Date(y, m - 1, d, 12).getTime();

    // Tax the client deducted at source. `amount` above stays the gross the
    // booking is credited with, so it still settles in full; the cut is carried
    // alongside and comes off the account total instead.
    const tds = parseTds(input, amount);
    if (!tds.ok) return bad(tds.error);

    const rawSplits = Array.isArray(input.splits) ? input.splits : [];
    const splits: { bookingId: string; amount: number; target: Booking }[] = [];
    for (const s of rawSplits) {
      const targetId = String(s.bookingId ?? '').trim();
      const splitAmt = r2(typeof s.amount === 'number' ? s.amount : parseFloat(String(s.amount)));
      if (!targetId || targetId === id || !(splitAmt > 0)) continue;
      const target = await getBooking(targetId);
      if (!target) return bad(`Booking ${targetId} no longer exists.`, 404);
      if (target.status === 'cancelled') return bad(`Booking ${targetId} is cancelled.`);
      splits.push({ bookingId: targetId, amount: splitAmt, target });
    }

    const over = confirmed(booking) ? balance(booking, calc(booking)) : null;
    if (!splits.length && !input.allowOver && over !== null && over > 0 && amount > over + 1) {
      return bad(`That is more than the balance of ₹${over}. Tick "Allow overpayment" or split across another booking.`);
    }

    if (!booking.option) {
      const option = input.option === 'full' ? 'full' : 'half';
      await setBookingOption(id, option);
      booking.option = option;
    }

    const totalCombined = r2(amount + splits.reduce((sum, s) => sum + s.amount, 0));
    const groupId = splits.length ? uid('grp') : null;
    const rawNote = typeof input.note === 'string' ? input.note.trim().slice(0, 200) : '';
    const autoNote = splits.length
      ? `Combined ₹${totalCombined} payment across ${[id, ...splits.map((s) => s.bookingId)].join(', ')}`
      : null;
    const mainNote = rawNote && autoNote ? `${rawNote} — ${autoNote}` : rawNote || autoNote;
    // The TDS breakdown is not written onto the payment: the row, the drawer
    // totals and the Excel columns all render it from tds_pct/tds_amount, and
    // repeating it in the note printed the same three figures twice. The audit
    // log is prose, so it carries the breakdown in full.
    const tdsText = tdsNote(amount, tds.value, ACCT[method]);

    const payment: Payment = {
      id: uid('p'),
      amount,
      method,
      by: 'admin',
      verified: true,
      at: payAt,
      shot: null,
      shotId: null,
      groupId,
      note: mainNote,
      tdsPct: tds.value.tdsPct,
      tdsAmount: tds.value.tdsAmount,
      tdsSection: tds.value.tdsSection,
    };
    await addPayment(id, payment, admin.id);
    await setRejected(id, false);
    const updatedMain = (await getBooking(id))!;

    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: 'payment.recorded',
      entityType: 'booking',
      entityId: id,
      summary: `Recorded ₹${amount} (${ACCT[method]}) on ${id}` +
        [mainNote, tdsText].filter(Boolean).map((t) => ` — ${t}`).join(''),
      afterData: payment,
    });

    const updatedBookings: Booking[] = [updatedMain];

    for (const sp of splits) {
      if (!sp.target.option) {
        await setBookingOption(sp.bookingId, 'half');
      }
      const spPayment: Payment = {
        id: uid('p'),
        amount: sp.amount,
        method,
        by: 'admin',
        verified: true,
        at: payAt,
        shot: null,
        shotId: null,
        groupId,
        note: rawNote || `Part of ₹${totalCombined} combined payment (with ${id})`,
      };
      await addPayment(sp.bookingId, spPayment, admin.id);
      await setRejected(sp.bookingId, false);
      const freshTarget = (await getBooking(sp.bookingId))!;
      updatedBookings.push(freshTarget);

      await logAudit({
        actorId: admin.id,
        actorName: admin.name,
        actorRole: admin.role,
        action: 'payment.recorded',
        entityType: 'booking',
        entityId: sp.bookingId,
        summary: `Recorded split ₹${sp.amount} (${ACCT[method]}) on ${sp.bookingId} from ${id}`,
        afterData: spPayment,
      });
    }

    return ok({ booking: updatedMain, updatedBookings, paymentId: payment.id }, 201);
  } catch (e) {
    return fail(e);
  }
}
