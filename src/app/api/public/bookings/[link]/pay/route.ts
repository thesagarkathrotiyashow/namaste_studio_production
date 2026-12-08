import { after } from 'next/server';
import { bad, body, fail, ok } from '@/lib/api';
import { uid, r2 } from '@/lib/format';
import { ensureDailyAutoBackup } from '@/lib/backup';
import { addPayment, getBookingByLink, getSettings, logAudit, setBookingOption, setRejected } from '@/lib/repo';
import { acctFor, balance, calc, confirmed, uPays } from '@/lib/money';
import { uploadImage, cloudinaryReady } from '@/lib/cloudinary';
import { publicView } from '@/lib/public-view';
import type { Payment } from '@/lib/types';

type Ctx = { params: Promise<{ link: string }> };

/** The browser shrinks the screenshot to ~520px before sending, so this is
    roughly 100 KB. The cap stops anything larger reaching Cloudinary. */
const MAX_DATA_URL = 700_000;

export async function POST(req: Request, { params }: Ctx) {
  try {
    const { link } = await params;
    const booking = await getBookingByLink(link);
    if (!booking) return bad('We could not find that booking.', 404);
    if (booking.status === 'cancelled') return bad('This booking was cancelled.');

    // One screenshot at a time: while one is waiting, the page shows
    // "payment receipt received" instead of the upload box.
    if (uPays(booking).length) return bad('We already have a receipt from you and are checking it.');

    const input = await body<{ choice?: string; shot?: string }>(req);
    const settings = await getSettings();
    const c = calc(booking);
    const isBalance = confirmed(booking);

    let amount: number;
    if (isBalance) {
      amount = balance(booking, c);
      if (!(amount > 0)) return bad('Nothing is pending on this booking.');
    } else {
      const choice = input.choice === 'full' ? 'full' : input.choice === 'half' ? 'half' : null;
      if (!choice) return bad('Choose how you want to pay.');
      amount = choice === 'full' ? c.full : c.half;
      await setBookingOption(booking.id, choice);
      booking.option = choice;
    }

    const shot = typeof input.shot === 'string' ? input.shot : '';
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(shot)) {
      return bad('Please choose a screenshot of your payment.');
    }
    if (shot.length > MAX_DATA_URL) {
      return bad('That image is too large. Please send a screenshot straight from your gallery.');
    }
    if (!cloudinaryReady()) return bad('We cannot accept screenshots just now. Please call the studio.', 503);

    const paymentId = uid('p');
    const uploaded = await uploadImage(shot, `${booking.id.replace(/-/g, '_')}_${paymentId}`);

    const payment: Payment = {
      id: paymentId,
      amount: r2(amount),
      method: acctFor(booking),
      by: 'client',
      verified: false,
      at: Date.now(),
      shot: uploaded.url,
      shotId: uploaded.publicId,
    };
    await addPayment(booking.id, payment, null);
    await setRejected(booking.id, false);
    await logAudit({
      actorId: null,
      actorName: `Client (${booking.name})`,
      actorRole: 'client',
      action: 'payment.submitted_by_client',
      entityType: 'booking',
      entityId: booking.id,
      summary: `Client uploaded screenshot for ₹${payment.amount} on ${booking.id}`,
      afterData: payment,
    });

    const fresh = await getBookingByLink(link);
    after(() => ensureDailyAutoBackup());
    return ok({ view: publicView(settings, fresh!) }, 201);
  } catch (e) {
    return fail(e);
  }
}
