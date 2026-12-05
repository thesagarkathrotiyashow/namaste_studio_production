/* Small helpers shared by the route handlers. */

import { NextResponse } from 'next/server';
import { AuthError } from './auth';

export const ok = <T>(data: T, status = 200) => NextResponse.json(data, { status });
export const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

/** Turns a thrown error into the right response, so routes stay readable. */
export function fail(e: unknown) {
  if (e instanceof AuthError) return bad(e.message, e.status);
  const message = e instanceof Error ? e.message : 'Something went wrong.';
  if (/DATABASE_URL/.test(message)) return bad(message, 503);
  console.error('[api]', e);
  return bad('Something went wrong on our side. Please try again.', 500);
}

/** Reads a JSON body and never throws. */
export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
