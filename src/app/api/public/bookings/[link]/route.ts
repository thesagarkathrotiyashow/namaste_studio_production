import { bad, fail, ok } from '@/lib/api';
import { getBookingByLink, getSettings } from '@/lib/repo';
import { publicView } from '@/lib/public-view';

type Ctx = { params: Promise<{ link: string }> };

/** The client's own booking, opened from the WhatsApp link. No sign-in. */
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { link } = await params;
    const booking = await getBookingByLink(link);
    if (!booking) return bad('We could not find that booking.', 404);
    const settings = await getSettings();
    return ok({ view: publicView(settings, booking) });
  } catch (e) {
    return fail(e);
  }
}
