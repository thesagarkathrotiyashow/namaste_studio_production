import type { Metadata } from 'next';
import { DEFAULT_SETTINGS } from '@/lib/defaults';
import { getSettings } from '@/lib/repo';
import { dbConfigured } from '@/lib/db';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Namaste Production Studio · Podcast studio in Ahmedabad',
  description:
    'Podcast and interview studio in Ahmedabad. Two shoot-ready sets, cameras, lights and mics. Call or message us on WhatsApp to book.',
  // The rest of the app is private; this one page is the public face.
  robots: { index: true, follow: true },
};

/* The three photos on the front page. Same order on every screen. */
const PHOTOS = [
  { src: '/photos/white-room.jpg', alt: 'The white room set up for a two-chair podcast, lit panel behind.' },
  { src: '/photos/black-room.jpg', alt: 'The black room: dark curtain, table and two broadcast microphones.' },
  { src: '/photos/interview-set.jpg', alt: 'A single interview chair with a boom microphone and warm light.' },
];

/**
 * The studio's front page. One screen, no scrolling: the name, what the place
 * looks like, and the three ways to reach it. Nothing here hints that the
 * booking desk exists.
 */
export default async function HomePage() {
  // The address and phone are the ones the team keeps in Settings, so a change
  // there shows up here too. If the database is not up yet, show the defaults.
  let studio = DEFAULT_SETTINGS;
  if (dbConfigured()) {
    try {
      studio = await getSettings();
    } catch {
      /* keep the defaults */
    }
  }

  const tel = studio.phone.replace(/[^\d+]/g, '');
  const wa = tel.replace(/^\+/, '');
  const hasMap = /^https:\/\//.test(studio.map);

  return (
    <main className="home">
      <header className="home-top">
        <img src="/mark.svg" alt="" width={52} height={41} />
        <div>
          <h1>{studio.studio}</h1>
          <p>Podcast &amp; interview studio · Ahmedabad</p>
        </div>
      </header>

      <div className="home-shots">
        {PHOTOS.map((p) => (
          <figure key={p.src}>
            <img src={p.src} alt={p.alt} />
          </figure>
        ))}
      </div>

      <footer className="home-foot">
        <p className="home-addr">
          {hasMap ? (
            <a href={studio.map} target="_blank" rel="noopener">{studio.address}</a>
          ) : (
            studio.address
          )}
        </p>
        <div className="home-acts">
          <a className="home-btn" href={`tel:${tel}`}>{studio.phone}</a>
          <a className="home-btn wa" href={`https://wa.me/${wa}`} target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
              <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.96L2 22l5.2-1.5A9.9 9.9 0 1 0 12.04 2Zm0 1.8a8.1 8.1 0 1 1-4.1 15.08l-.3-.17-3.1.9.9-3-.2-.31A8.1 8.1 0 0 1 12.04 3.8Zm4.66 10.3c-.25-.13-1.48-.73-1.71-.81-.23-.09-.4-.13-.56.12s-.64.8-.79.97c-.14.17-.29.19-.54.06a6.65 6.65 0 0 1-3.32-2.9c-.25-.43.25-.4.72-1.33.08-.17.04-.31-.02-.44s-.56-1.35-.77-1.85c-.2-.48-.4-.41-.56-.42h-.47a.9.9 0 0 0-.65.3 2.73 2.73 0 0 0-.85 2.03 4.75 4.75 0 0 0 1 2.52 10.86 10.86 0 0 0 4.16 3.67c1.55.67 2.16.73 2.94.61.47-.07 1.48-.6 1.69-1.19.2-.59.2-1.09.15-1.19-.06-.1-.23-.17-.48-.29Z" />
            </svg>
            WhatsApp
          </a>
        </div>
      </footer>
    </main>
  );
}
