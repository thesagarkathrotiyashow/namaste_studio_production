import { bad, body, fail, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import {
  getBooking, getSettings, setBookingStatus, setDataDelivery, slotIsFree, updateBooking,
} from '@/lib/repo';
import { parseDraft, type DraftInput } from '@/lib/validate';
import type { DataDelivery } from '@/lib/types';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const { id } = await params;
    const booking = await getBooking(id);
    if (!booking) return bad('That booking no longer exists.', 404);
    return ok({ booking });
  } catch (e) {
    return fail(e);
  }
}

/** Saving the edit form. */
export async function PUT(req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const existing = await getBooking(id);
    if (!existing) return bad('That booking no longer exists.', 404);

    const input = await body<DraftInput & { option?: unknown; status?: unknown }>(req);
    const settings = await getSettings();
    const parsed = parseDraft(input, settings, existing);
    if (!parsed.ok) return bad(parsed.error);
    const d = parsed.draft;

    if (!(await slotIsFree(d.room, d.date, d.start, d.end, id))) {
      return bad('This time overlaps another booking in this studio.', 409);
    }

    const option = input.option === 'full' || input.option === 'half' ? input.option : null;
    const status = input.status === 'cancelled' ? 'cancelled' : 'active';
    const booking = await updateBooking(id, d, option, status, admin.id);
    return ok({ booking });
  } catch (e) {
    return fail(e);
  }
}

/** Small changes from the bookings table: cancel, or the data-delivery note. */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    await requireAdmin();
    const { id } = await params;
    const existing = await getBooking(id);
    if (!existing) return bad('That booking no longer exists.', 404);

    const input = await body<{ action?: string; data?: DataDelivery | null }>(req);

    if (input.action === 'cancel') {
      await setBookingStatus(id, 'cancelled');
    } else if (input.action === 'reopen') {
      await setBookingStatus(id, 'active');
    } else if (input.action === 'data') {
      const d = input.data;
      if (d === null) {
        await setDataDelivery(id, null);
      } else {
        const physical = Boolean(d?.physical);
        const link = String(d?.link ?? '').trim();
        const date = String(d?.date ?? '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad('Pick the date you shared the data.');
        if (!physical && !/^https:\/\/\S+\.\S+/.test(link)) {
          return bad('Add the Drive link (starting with https://), or tick pen drive / hard drive.');
        }
        await setDataDelivery(id, { date, link: physical ? '' : link, physical });
      }
    } else {
      return bad('Unknown action.');
    }

    return ok({ booking: await getBooking(id) });
  } catch (e) {
    return fail(e);
  }
}
