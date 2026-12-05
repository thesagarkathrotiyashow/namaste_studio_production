import type { NextConfig } from 'next';

/*
  Three separate doors on one deployment:

    /              the studio's public landing page
    /b/<link>      a client's own booking page, opened from WhatsApp
    /xyz           the staff booking desk (sign-in)

  Clients only ever see the first two, so nothing in a client's link hints
  that the booking desk exists. To move the desk, rename src/app/xyz and
  set NEXT_PUBLIC_ADMIN_PATH to match.
*/
const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: { remotePatterns: [{ protocol: 'https', hostname: 'res.cloudinary.com' }] },
};

export default nextConfig;
