import { after } from 'next/server';
import { bad, body, fail, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { ensureDailyAutoBackup } from '@/lib/backup';
import { createBooking, getSettings, listBookings, logAudit, nextBookingId, slotIsFree } from '@/lib/repo';
import { parseDraft, type DraftInput } from '@/lib/validate';

/** One call gives the admin screens everything they need. */
export async function GET() {
  try {
    const admin = await requireAdmin();
    const [bookings, settings] = await Promise.all([listBookings(), getSettings()]);
    after(() => ensureDailyAutoBackup());
    return ok({ bookings, settings, admin });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const input = await body<DraftInput>(req);
    const settings = await getSettings();

    const parsed = parseDraft(input, settings, null);
    if (!parsed.ok) return bad(parsed.error);
    const d = parsed.draft;

    const slots = d.sessions ?? [{ room: d.room, date: d.date, start: d.start, end: d.end }];
    if (!(await slotIsFree(slots))) {
      return bad('This time overlaps another booking in this studio.', 409);
    }

    const id = await nextBookingId(d.date);
    const booking = await createBooking(id, d, admin.id);
    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: 'booking.created',
      entityType: 'booking',
      entityId: booking.id,
      summary: `Created booking ${booking.id} for ${booking.name} on ${booking.date} (${booking.room})`,
      afterData: booking,
    });
    return ok({ booking }, 201);
  } catch (e) {
    return fail(e);
  }
}
