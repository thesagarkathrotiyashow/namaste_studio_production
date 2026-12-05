import { bad, body, fail, ok } from '@/lib/api';
import { newId } from '@/lib/auth';
import { createLoginCode, findAdminByEmail, getLiveLoginCode } from '@/lib/repo';
import { mailReady } from '@/lib/mail';
import { CODE_TTL, hashCode, maskEmail, newCode, sendCode } from '@/lib/login-code';

/**
 * A super admin signing in: they type their email, we email them a code, and
 * /api/auth/code finishes the job. There is no password anywhere in this.
 *
 * The answer is the same whatever address is typed — an attempt id and the
 * address masked — so the screen never tells anyone which addresses can sign
 * in. A code only actually goes out to an active super admin.
 */

/** Don't send a second code while a fresh one is still in flight. */
const QUIET = 1000 * 45;

export async function POST(req: Request) {
  try {
    const { email } = await body<{ email?: string }>(req);
    const typed = (email ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) return bad('Enter your email address.');

    if (!mailReady()) {
      return bad(
        'Sign-in codes are not set up yet. Use your password for now, and ask whoever set this up to add the mailbox.',
        503,
      );
    }

    const masked = maskEmail(typed);
    const admin = await findAdminByEmail(typed);

    // Anything that is not an active super admin gets an attempt id that will
    // never match a code. The screen looks identical either way.
    if (!admin || !admin.active || admin.role !== 'super_admin') {
      return ok({ step: 'code', pending: newId('lc'), sentTo: masked });
    }

    const live = await getLiveLoginCode(admin.id);
    if (live && Date.now() - live.createdAt < QUIET) {
      // One is already on its way. Hand back the same attempt so the screen
      // they are looking at keeps working.
      return ok({ step: 'code', pending: live.id, sentTo: masked, already: true });
    }

    const pending = newId('lc');
    const code = newCode();
    await createLoginCode(pending, admin.id, await hashCode(code), CODE_TTL);
    try {
      await sendCode(admin, code);
    } catch (e) {
      console.error('[login] the code could not be emailed', e);
      return bad('We could not send your code just now. Please try again in a minute.', 502);
    }

    return ok({ step: 'code', pending, sentTo: masked });
  } catch (e) {
    return fail(e);
  }
}
