import { bad, body, fail, ok } from '@/lib/api';
import { signIn } from '@/lib/auth';
import {
  countLoginTry, deleteLoginCode, findAdminById, getLoginCode, replaceLoginCode, touchLogin,
} from '@/lib/repo';
import {
  CODE_TTL, MAX_SENDS, MAX_TRIES, checkCode, hashCode, maskEmail, newCode, sendCode,
} from '@/lib/login-code';

/**
 * The second half of a super admin signing in: the code that was emailed.
 *
 * POST { pending, code }   — check it and start the session
 * POST { pending, again }  — send a new code to the same address
 *
 * `pending` on its own is worth nothing: it names the attempt, and the code
 * only ever goes to the address on the account. An attempt that was never
 * real — the id handed out when an unknown address was typed — is refused in
 * exactly the same words as one that has run out, so neither says whether the
 * address exists.
 */
export async function POST(req: Request) {
  try {
    const { pending, code, again } = await body<{ pending?: string; code?: string; again?: boolean }>(req);
    if (!pending) return bad('Start again from the sign-in screen.', 400);

    const row = await getLoginCode(pending);
    const stale = 'That code has run out. Ask for a new one.';
    if (!row) return bad(stale, 410);
    if (row.expiresAt < Date.now()) {
      await deleteLoginCode(pending);
      return bad(stale, 410);
    }

    const admin = await findAdminById(row.adminId);
    if (!admin || !admin.active) {
      await deleteLoginCode(pending);
      return bad(stale, 410);
    }

    /* ---- send another one ---- */
    if (again) {
      if (row.sends >= MAX_SENDS) {
        return bad('We have sent that code a few times already. Please start again.', 429);
      }
      const fresh = newCode();
      await replaceLoginCode(pending, await hashCode(fresh), CODE_TTL);
      try {
        await sendCode(admin, fresh);
      } catch (e) {
        console.error('[login] the code could not be emailed again', e);
        return bad('We could not send your code just now. Please try again in a minute.', 502);
      }
      return ok({ step: 'code', pending, sentTo: maskEmail(admin.email) });
    }

    /* ---- check the one they typed ---- */
    const typed = (code ?? '').replace(/\D/g, '');
    if (typed.length !== 6) return bad('Enter the six-digit code from your email.');

    if (row.tries >= MAX_TRIES) {
      await deleteLoginCode(pending);
      return bad('Too many wrong codes. Please start again.', 429);
    }

    if (!(await checkCode(typed, row.codeHash))) {
      await countLoginTry(pending);
      const left = MAX_TRIES - row.tries - 1;
      if (left <= 0) {
        await deleteLoginCode(pending);
        return bad('Too many wrong codes. Please start again.', 429);
      }
      return bad(
        left === 1 ? 'That code is wrong. One more try.' : `That code is wrong. ${left} tries left.`,
        401,
      );
    }

    // Used once and gone.
    await deleteLoginCode(pending);
    await signIn(admin.id);
    await touchLogin(admin.id);
    return ok({ step: 'in', admin });
  } catch (e) {
    return fail(e);
  }
}
