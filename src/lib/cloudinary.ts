/* Payment screenshots live in Cloudinary only until the studio has checked
   them. `destroyImage` is what the admin's "Delete screenshot" button calls,
   so the free tier stays comfortable. */

import { createHash } from 'node:crypto';

const cloud = () => process.env.CLOUDINARY_CLOUD_NAME ?? '';
const key = () => process.env.CLOUDINARY_API_KEY ?? '';
const secret = () => process.env.CLOUDINARY_API_SECRET ?? '';
const folder = () => process.env.CLOUDINARY_FOLDER || 'namaste-studio/payments';

export const cloudinaryReady = () => Boolean(cloud() && key() && secret());

/** Cloudinary signs requests with sha1(sorted params + api_secret). */
function sign(params: Record<string, string | number>): string {
  const base = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('sha1').update(base + secret()).digest('hex');
}

export type Uploaded = { url: string; publicId: string };

/**
 * Uploads a data URL (the browser already shrinks the screenshot to ~520px,
 * so these are tens of kilobytes).
 */
export async function uploadImage(dataUrl: string, publicIdHint: string): Promise<Uploaded> {
  if (!cloudinaryReady()) throw new Error('Screenshot storage is not configured yet.');
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder: folder(), public_id: publicIdHint, timestamp };
  const form = new URLSearchParams({
    file: dataUrl,
    api_key: key(),
    folder: params.folder,
    public_id: params.public_id,
    timestamp: String(timestamp),
    signature: sign(params),
  });

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud()}/image/upload`, {
    method: 'POST',
    body: form,
  });
  const json = (await res.json()) as { secure_url?: string; public_id?: string; error?: { message: string } };
  if (!res.ok || !json.secure_url || !json.public_id) {
    throw new Error(json.error?.message || 'The screenshot could not be stored.');
  }
  return { url: json.secure_url, publicId: json.public_id };
}

/**
 * Removes the image for good. Safe to call when it is already gone.
 * `invalidate` also clears the copies sitting on Cloudinary's CDN, so the
 * old URL stops working instead of lingering for hours.
 */
export async function destroyImage(publicId: string): Promise<void> {
  if (!cloudinaryReady() || !publicId) return;
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { invalidate: 'true', public_id: publicId, timestamp };
  const form = new URLSearchParams({
    public_id: publicId,
    invalidate: 'true',
    api_key: key(),
    timestamp: String(timestamp),
    signature: sign(params),
  });
  try {
    await fetch(`https://api.cloudinary.com/v1_1/${cloud()}/image/destroy`, { method: 'POST', body: form });
  } catch (e) {
    console.error('[cloudinary] destroy failed', e);
  }
}
