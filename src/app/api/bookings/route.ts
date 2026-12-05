import { bad, body, fail, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { createBooking, getSettings, listBookings, nextBookingId, slotIsFree } from '@/lib/repo';
import { parseDraft, type DraftInput } from '@/lib/validate';

/** One call gives the admin screens everything they need. */
export async function GET() {
  try {
    const admin = await requireAdmin();
    const [bookings, settings] = await Promise.all([listBookings(), getSettings()]);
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

    if (!(await slotIsFree(d.room, d.date, d.start, d.end))) {
      return bad('This time overlaps another booking in this studio.', 409);
    }

    const id = await nextBookingId(d.date);
    const booking = await createBooking(id, d, admin.id);
    return ok({ booking }, 201);
  } catch (e) {
    return fail(e);
  }
}
