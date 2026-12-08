/* Sending one short email: the super admin's sign-in code.
   Plain SMTP, nothing else — any mailbox will do (Gmail with an app password,
   the studio's Hostinger mailbox, whatever you already have). Nothing else in
   the app sends email, and the volume is a handful of messages a week.
   Only ever imported from a route handler, never from a component. */

import type { Transporter } from 'nodemailer';

const str = (v: string | undefined) => (v ?? '').trim();

const host = () => str(process.env.SMTP_HOST);
const user = () => str(process.env.SMTP_USER);
const pass = () => process.env.SMTP_PASSWORD ?? '';
const port = () => Number(process.env.SMTP_PORT || 587);

/**
 * Who the code comes from. Most mail servers insist this matches the mailbox
 * you signed in with, so it falls back to the SMTP user — which is the right
 * answer for Gmail.
 */
export const mailFrom = () => str(process.env.MAIL_FROM) || user();

/** True once the mailbox is set up. Until then, no codes are asked for. */
export const mailReady = () => Boolean(host() && user() && pass() && mailFrom());

export type MailAttachment = {
  filename: string;
  content: string | Buffer;
  contentType?: string;
};

export type Mail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: MailAttachment[];
};

/* One transport, reused. Serverless keeps a warm instance around between
   requests, so the connection is not rebuilt for every sign-in. */
let transport: Transporter | null = null;
let transportFor = '';

async function getTransport(): Promise<Transporter> {
  const key = `${host()}:${port()}:${user()}`;
  if (transport && transportFor === key) return transport;
  const { createTransport } = await import('nodemailer');
  transport = createTransport({
    host: host(),
    port: port(),
    // 465 is TLS from the first byte; 587 starts plain and upgrades to TLS.
    secure: port() === 465,
    auth: { user: user(), pass: pass() },
  });
  transportFor = key;
  return transport;
}

export async function sendMail({ to, subject, text, html, attachments }: Mail): Promise<void> {
  if (!mailReady()) throw new Error('Email is not set up yet.');
  const t = await getTransport();
  await t.sendMail({ from: mailFrom(), to, subject, text, html, attachments });
}

/** Checks the mailbox details without sending anything. */
export async function verifyMail(): Promise<void> {
  if (!mailReady()) throw new Error('Email is not set up yet.');
  await (await getTransport()).verify();
}
