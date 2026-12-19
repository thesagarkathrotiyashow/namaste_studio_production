import { bad, body, fail, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import {
  addPayment, deletePayment, getBooking, getPayment, logAudit, setBookingOption, setRejected, verifyPayment,
} from '@/lib/repo';
import { destroyImage } from '@/lib/cloudinary';
import { ACCT } from '@/lib/money';
import { parseTds, tdsNote } from '@/lib/tds';
import { r2, uid } from '@/lib/format';
import type { Acct, Booking, Payment } from '@/lib/types';

type Ctx = { params: Promise<{ id: string; pid: string }> };
type SplitInput = { bookingId?: unknown; amount?: unknown };

/** Verify a payment the client sent, optionally customizing amount/account/note
    or splitting part of the transfer onto other bookings of the same client. */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin();
    const { id, pid } = await params;
    const payment = await getPayment(id, pid);
    if (!payment) return bad('That payment is no longer there.', 404);

    const input = await body<{
      action?: string;
      amount?: unknown;
      method?: unknown;
      note?: unknown;
      splits?: SplitInput[];
      tdsPct?: unknown;
      tdsAmount?: unknown;
      tdsSection?: unknown;
    }>(req);

    if (input.action !== 'verify') return bad('Unknown action.');
    if (payment.verified) {
      const existing = await getBooking(id);
      return ok({ booking: existing, updatedBookings: existing ? [existing] : [] });
    }

    const customAmount =
      input.amount !== undefined ? r2(typeof input.amount === 'number' ? input.amount : parseFloat(String(input.amount))) : payment.amount;
    if (!(customAmount > 0)) return bad('Enter a valid verified amount.');

    const method: Acct =
      input.method !== undefined && (['cash', 'akash', 'upsure'] as Acct[]).includes(input.method as Acct)
        ? (input.method as Acct)
        : payment.method;

    // Tax the client deducted. The verified amount stays the gross credited to
    // the booking, so a fully-deducted payment still closes it; the cut comes
    // off the account total instead.
    const tds = parseTds(input, customAmount);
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

    const totalCombined = r2(customAmount + splits.reduce((sum, s) => sum + s.amount, 0));
    const groupId = splits.length ? uid('grp') : null;
    const rawNote = typeof input.note === 'string' ? input.note.trim().slice(0, 200) : '';
    const autoNote = splits.length
      ? `Combined ₹${totalCombined} transfer across ${[id, ...splits.map((s) => s.bookingId)].join(', ')}`
      : null;
    const mainNote = rawNote && autoNote ? `${rawNote} — ${autoNote}` : rawNote || autoNote;
    // Kept out of the payment note on purpose; the row renders it from the TDS
    // columns. The audit log gets the breakdown in words.
    const tdsText = tdsNote(customAmount, tds.value, ACCT[method]);

    await verifyPayment(id, pid, admin.id, {
      amount: customAmount,
      method,
      note: mainNote,
      groupId,
      tdsPct: tds.value.tdsPct,
      tdsAmount: tds.value.tdsAmount,
      tdsSection: tds.value.tdsSection,
    });
    await setRejected(id, false);
    const updatedMain = (await getBooking(id))!;

    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: 'payment.verified',
      entityType: 'booking',
      entityId: id,
      summary: `Verified ₹${customAmount} (${ACCT[method]}) on ${id}` +
        [mainNote, tdsText].filter(Boolean).map((t) => ` — ${t}`).join(''),
      beforeData: payment,
      afterData: { amount: customAmount, method, note: mainNote, groupId },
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
        at: payment.at,
        shot: null,
        shotId: null,
        groupId,
        note: rawNote || `Split from ₹${totalCombined} transfer verified on ${id}`,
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
        summary: `Applied split ₹${sp.amount} (${ACCT[method]}) to ${sp.bookingId} from ${id}`,
        afterData: spPayment,
      });
    }

    return ok({ booking: updatedMain, updatedBookings });
  } catch (e) {
    return fail(e);
  }
}

/**
 * Removes a payment. With ?reject=1 the client page asks them to pay again.
 * The screenshot is deleted from Cloudinary at the same time.
 */
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin();
    const { id, pid } = await params;
    const payment = await getPayment(id, pid);
    if (!payment) return bad('That payment is no longer there.', 404);

    if (payment.shotId) await destroyImage(payment.shotId);
    await deletePayment(id, pid);

    const reject = new URL(req.url).searchParams.get('reject') === '1';
    if (reject) await setRejected(id, true);

    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: reject ? 'payment.rejected' : 'payment.removed',
      entityType: 'booking',
      entityId: id,
      summary: `${reject ? 'Rejected' : 'Removed'} payment of ₹${payment.amount} on ${id}`,
      beforeData: payment,
    });

    return ok({ booking: await getBooking(id) });
  } catch (e) {
    return fail(e);
  }
}
