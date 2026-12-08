import { after } from 'next/server';
import { bad, body, fail, ok } from '@/lib/api';
import { ensureDailyAutoBackup } from '@/lib/backup';
import { getBookingByLink, getSettings, logAudit, setBookingPromo } from '@/lib/repo';
import { confirmed, uPays } from '@/lib/money';
import { publicView } from '@/lib/public-view';

type Ctx = { params: Promise<{ link: string }> };

/** The client typing a promo code on their own page, before they pay. */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const { link } = await params;
    const booking = await getBookingByLink(link);
    if (!booking) return bad('We could not find that booking.', 404);

    const settings = await getSettings();
    const input = await body<{ code?: string; remove?: boolean }>(req);

    // A promo code can only change the price before any money is in.
    if (booking.status === 'cancelled' || confirmed(booking) || uPays(booking).length) {
      return bad('This booking can no longer take a promo code.');
    }

    if (input.remove) {
      await setBookingPromo(booking.id, null);
      await logAudit({
        actorId: null,
        actorName: `Client (${booking.name})`,
        actorRole: 'client',
        action: 'booking.promo_removed',
        entityType: 'booking',
        entityId: booking.id,
        summary: `Client removed promo code on ${booking.id}`,
      });
      const fresh = await getBookingByLink(link);
      return ok({ view: publicView(settings, fresh!) });
    }

    const code = (input.code ?? '').trim().toUpperCase().replace(/\s+/g, '');
    if (!code) return bad('Type a promo code first.');

    const p = settings.promos.find((x) => x.active && x.code === code);
    if (!p) return bad("This code isn't valid. Please check it and try again.");

    await setBookingPromo(booking.id, { code: p.code, type: p.type, value: p.value });
    await logAudit({
      actorId: null,
      actorName: `Client (${booking.name})`,
      actorRole: 'client',
      action: 'booking.promo_applied',
      entityType: 'booking',
      entityId: booking.id,
      summary: `Client applied promo code ${p.code} on ${booking.id}`,
    });
    const fresh = await getBookingByLink(link);
    after(() => ensureDailyAutoBackup());
    return ok({ view: publicView(settings, fresh!) });
  } catch (e) {
    return fail(e);
  }
}
