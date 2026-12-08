import { bad, body, fail, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { addPayment, getBooking, logAudit, setBookingOption, setRejected } from '@/lib/repo';
import { ACCT, balance, calc, confirmed } from '@/lib/money';
import { r2 } from '@/lib/format';
import { uid } from '@/lib/format';
import type { Acct, Payment } from '@/lib/types';

type Ctx = { params: Promise<{ id: string }> };

/** Cash at the studio, or a transfer the studio has already checked.
    These count as received straight away. */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const booking = await getBooking(id);
    if (!booking) return bad('That booking no longer exists.', 404);
    if (booking.status === 'cancelled') return bad('This booking is cancelled.');

    const input = await body<{ amount?: unknown; method?: unknown; date?: unknown; option?: unknown }>(req);

    const amount = r2(typeof input.amount === 'number' ? input.amount : parseFloat(String(input.amount)));
    if (!(amount > 0)) return bad('Enter the amount received.');

    const method = (['cash', 'akash', 'upsure'] as Acct[]).includes(input.method as Acct)
      ? (input.method as Acct)
      : null;
    if (!method) return bad('Choose where the money was received.');

    const date = String(input.date ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad('Pick the date the money was received.');
    const [y, m, d] = date.split('-').map(Number);

    // The client's choice of full or half is set the first time money arrives.
    if (!booking.option) {
      const option = input.option === 'full' ? 'full' : 'half';
      await setBookingOption(id, option);
      booking.option = option;
    }

    const over = confirmed(booking) ? balance(booking, calc(booking)) : null;
    if (over !== null && over > 0 && amount > over + 1) {
      return bad(`That is more than the ${ACCT[method].toLowerCase()} balance of ₹${over}.`);
    }

    const payment: Payment = {
      id: uid('p'),
      amount,
      method,
      by: 'admin',
      verified: true,
      at: new Date(y, m - 1, d, 12).getTime(),
      shot: null,
      shotId: null,
    };
    await addPayment(id, payment, admin.id);
    await setRejected(id, false);
    const updated = await getBooking(id);
    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: 'payment.recorded',
      entityType: 'booking',
      entityId: id,
      summary: `Recorded ₹${amount} (${ACCT[method]}) on ${id}`,
      afterData: payment,
    });

    return ok({ booking: updated, paymentId: payment.id }, 201);
  } catch (e) {
    return fail(e);
  }
}
