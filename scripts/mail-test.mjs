/* Checks the mailbox details and sends one test message.
   Run: npm run mail:test            (sends to SEED_SUPER_ADMIN_EMAIL)
        npm run mail:test -- a@b.com (sends to that address instead) */
import './env.mjs';
import { createTransport } from 'nodemailer';

const host = (process.env.SMTP_HOST || '').trim();
const user = (process.env.SMTP_USER || '').trim();
const pass = process.env.SMTP_PASSWORD || '';
const port = Number(process.env.SMTP_PORT || 587);
const from = (process.env.MAIL_FROM || '').trim() || user;
const to = (process.argv[2] || process.env.SEED_SUPER_ADMIN_EMAIL || '').trim();

if (!host || !user || !pass) {
  console.error('\nSet SMTP_HOST, SMTP_USER and SMTP_PASSWORD in .env.local first.\n');
  process.exit(1);
}
if (!to) {
  console.error('\nNo address to send to. Pass one: npm run mail:test -- you@example.com\n');
  process.exit(1);
}

console.log(`Server : ${host}:${port} (${port === 465 ? 'TLS' : 'STARTTLS'})`);
console.log(`Sign in: ${user}`);
console.log(`From   : ${from}`);
console.log(`To     : ${to}\n`);

const transport = createTransport({ host, port, secure: port === 465, auth: { user, pass } });

try {
  await transport.verify();
  console.log('The mailbox accepted the sign-in.');
} catch (e) {
  console.error('\nThe mailbox refused the sign-in: ' + e.message);
  console.error('\nGmail: the password must be a 16-character App Password, not the account password,');
  console.error('and 2-Step Verification has to be on before App Passwords appear.\n');
  process.exit(1);
}

try {
  const info = await transport.sendMail({
    from,
    to,
    subject: '123456 is your booking desk sign-in code',
    text: 'This is a test. If it reached you, sign-in codes will too.',
    html: '<p style="font:16px/1.5 sans-serif">This is a test. '
        + 'If it reached you, sign-in codes will too.</p>',
  });
  console.log('Sent. Message id: ' + info.messageId);
  console.log('\nCheck the inbox, and the spam folder the first time.\n');
} catch (e) {
  console.error('\nThe message was refused: ' + e.message + '\n');
  process.exit(1);
}
