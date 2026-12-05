/* The sign-in code a super admin types in after their password.
   A six-digit number, good for ten minutes, five guesses, three sends. */

import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { mailFrom, sendMail } from './mail';
import type { Admin } from './types';

export const CODE_TTL = 1000 * 60 * 10;
export const MAX_TRIES = 5;
export const MAX_SENDS = 3;

/** Six digits, never starting with a zero, so it reads the same everywhere. */
export const newCode = () => String(randomInt(100000, 1000000));

export const hashCode = (code: string) => bcrypt.hash(code, 10);
export const checkCode = (code: string, hash: string) => bcrypt.compare(code, hash);

/** Shows the address as "sag•••••@gmail.com", enough to recognise, not to read. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return email;
  const name = email.slice(0, at);
  const rest = email.slice(at);
  const keep = Math.min(3, Math.max(1, name.length - 1));
  return name.slice(0, keep) + '•'.repeat(Math.max(3, name.length - keep)) + rest;
}

export async function sendCode(admin: Admin, code: string): Promise<void> {
  const minutes = Math.round(CODE_TTL / 60000);
  const text =
    `Your sign-in code for the Namaste Production Studio booking desk is ${code}.\n\n` +
    `It works for ${minutes} minutes and only once.\n\n` +
    `If you did not just try to sign in, someone else has your password. ` +
    `Change it as soon as you are back in.`;

  const html =
    `<div style="font:16px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#121212">` +
    `<p style="margin:0 0 18px">Your sign-in code for the booking desk:</p>` +
    `<p style="margin:0 0 18px;font:600 34px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:6px">${code}</p>` +
    `<p style="margin:0 0 18px;color:#5f6168;font-size:14px">` +
    `It works for ${minutes} minutes and only once.</p>` +
    `<p style="margin:0;color:#5f6168;font-size:14px">` +
    `If you did not just try to sign in, someone else has your password. ` +
    `Change it as soon as you are back in.</p>` +
    `</div>`;

  await sendMail({
    to: admin.email,
    subject: `${code} is your booking desk sign-in code`,
    text,
    html,
  });
}

/** Only used by the setup screen, to say which address codes come from. */
export const codeSender = mailFrom;
