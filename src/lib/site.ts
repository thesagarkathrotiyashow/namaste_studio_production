/* Where each part of this product lives. */

/**
 * The staff booking desk. Clients never see this path: it appears in no
 * client link, message or public page.
 * If you change it, rename the `src/app/xyz` folder to match.
 */
export const ADMIN_PATH = process.env.NEXT_PUBLIC_ADMIN_PATH ?? '/xyz';

const envSite = process.env.NEXT_PUBLIC_SITE_URL;

/** The public site root, with no trailing slash. */
export function siteUrl(): string {
  if (envSite) return envSite.replace(/\/+$/, '');
  if (typeof window !== 'undefined') return window.location.origin;
  return 'http://localhost:3000';
}

/**
 * The page a client opens from WhatsApp, for example
 *   https://www.namasteproductionstudio.com/b/NPS-251210-01-k7f3p9qx
 * The last part is a random token, so the link cannot be guessed from
 * another client's booking.
 */
export const bookingLink = (link: string) => `${siteUrl()}/b/${link}`;

export const adminUrl = (path = '') => ADMIN_PATH + path;
