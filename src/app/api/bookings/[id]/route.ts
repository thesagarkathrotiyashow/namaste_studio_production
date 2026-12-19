import { bad, body, fail, ok } from '@/lib/api';
import { requireAdmin, requireSuperAdmin } from '@/lib/auth';
import { destroyImage } from '@/lib/cloudinary';
import {
  deleteBooking, getBooking, getSettings, logAudit, setBookingStatus, setDataDelivery, setFullDiscWaived,
  slotIsFree, updateBooking,
} from '@/lib/repo';
import { parseDraft, type DraftInput } from '@/lib/validate';
import { calc } from '@/lib/money';
import { inr } from '@/lib/format';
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

    const slots = d.sessions ?? [{ room: d.room, date: d.date, start: d.start, end: d.end }];
    if (!(await slotIsFree(slots, id))) {
      return bad('This time overlaps another booking in this studio.', 409);
    }

    const option = input.option === 'full' || input.option === 'half' ? input.option : null;
    const status = input.status === 'cancelled' ? 'cancelled' : 'active';
    const booking = await updateBooking(id, d, option, status, admin.id);
    if (booking) {
      await logAudit({
        actorId: admin.id,
        actorName: admin.name,
        actorRole: admin.role,
        action: 'booking.updated',
        entityType: 'booking',
        entityId: id,
        summary: `Updated booking ${id} (${booking.name}, ${booking.date})`,
        beforeData: existing,
        afterData: booking,
      });
    }
    return ok({ booking });
  } catch (e) {
    return fail(e);
  }
}

/** Small changes from the bookings table: cancel, or the data-delivery note. */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const existing = await getBooking(id);
    if (!existing) return bad('That booking no longer exists.', 404);

    const input = await body<{ action?: string; data?: DataDelivery | null; waived?: unknown }>(req);
    // What the full-payment discount is worth right now, for the audit trail.
    const discWas = calc(existing).off;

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
    } else if (input.action === 'fulldisc') {
      // Turn the full-payment discount off, or put it back. The stored value is
      // untouched either way, so the original amount always comes back.
      if (typeof input.waived !== 'boolean') return bad('Say whether the discount is waived.');
      if (!existing.fullDisc) return bad('This booking has no full-payment discount to change.');
      await setFullDiscWaived(id, input.waived);
    } else {
      return bad('Unknown action.');
    }

    const updated = await getBooking(id);
    let actionName = 'booking.data_updated';
    let summary = input.data === null ? `Cleared data delivery on ${id}` : `Updated data delivery on ${id}`;
    if (input.action === 'cancel') {
      actionName = 'booking.cancelled';
      summary = `Cancelled booking ${id}`;
    } else if (input.action === 'reopen') {
      actionName = 'booking.reopened';
      summary = `Reopened booking ${id}`;
    } else if (input.action === 'fulldisc') {
      const worth = input.waived ? discWas : updated ? calc(updated).off : discWas;
      actionName = input.waived ? 'booking.fulldisc_waived' : 'booking.fulldisc_restored';
      summary = `${input.waived ? 'Waived' : 'Restored'} the ${inr(worth)} full-payment discount on ${id}`;
    }
    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: actionName,
      entityType: 'booking',
      entityId: id,
      summary,
      beforeData: existing,
      afterData: updated,
    });

    return ok({ booking: updated });
  } catch (e) {
    return fail(e);
  }
}

/** Permanent deletion. Super admin only; destroys any payment screenshots first. */
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const admin = await requireSuperAdmin();
    const { id } = await params;
    const existing = await getBooking(id);
    if (!existing) return bad('That booking no longer exists.', 404);

    for (const p of existing.payments) {
      if (p.shotId) await destroyImage(p.shotId);
    }

    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: 'booking.deleted_permanently',
      entityType: 'booking',
      entityId: id,
      summary: `Permanently deleted booking ${id} (${existing.name}, ${existing.date})`,
      beforeData: existing,
    });

    await deleteBooking(id);
    return ok({ deleted: true, id });
  } catch (e) {
    return fail(e);
  }
}
