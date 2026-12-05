import type { Metadata } from 'next';
import ClientPage from '@/components/ClientPage';
import { publicView } from '@/lib/public-view';
import { getBookingByLink, getSettings } from '@/lib/repo';
import { dbConfigured } from '@/lib/db';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Your booking · Namaste Production Studio',
  // A booking page is personal, so keep it out of search results.
  robots: { index: false, follow: false },
};

/**
 * The page a client opens from the WhatsApp link:
 *   /b/NPS-251210-01-k7f3p9qx
 * The tail is a random token. Without it the page is not reachable, so
 * trying a neighbouring booking number gets nowhere.
 */
export default async function PublicBookingPage({ params }: { params: Promise<{ link: string }> }) {
  const { link } = await params;

  if (dbConfigured()) {
    try {
      const booking = await getBookingByLink(link);
      if (booking) {
        const settings = await getSettings();
        return <ClientPage link={link} initial={publicView(settings, booking)} />;
      }
    } catch {
      // Fall through to the friendly "not found" below.
    }
  }

  return <ClientPage link={link} notFound />;
}
