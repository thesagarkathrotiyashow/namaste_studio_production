import { bad, body, fail, ok } from '@/lib/api';
import { checkPassword, newId, signIn } from '@/lib/auth';
import { createLoginCode, findAdminByEmail, touchLogin } from '@/lib/repo';
import { mailReady } from '@/lib/mail';
import { CODE_TTL, hashCode, maskEmail, newCode, sendCode } from '@/lib/login-code';

/**
 * Step one of signing in.
 *
 * An admin is signed in straight away. A super admin — who can move the
 * payment accounts and hand out access — gets a code by email first, and this
 * answers with `step: "code"` instead of a session. The second step is
 * /api/auth/code.
 *
 * If no email is set up, a super admin signs in on the password alone, so a
 * missing key can never lock the studio out of its own desk.
 */
export async function POST(req: Request) {
  try {
    const { email, password } = await body<{ email?: string; password?: string }>(req);
    if (!email || !password) return bad('Enter your email and password.');

    const admin = await findAdminByEmail(email.trim());
    // Same message either way, so the form never reveals which emails exist.
    const wrong = 'That email and password do not match.';
    if (!admin || !admin.active) return bad(wrong, 401);
    if (!(await checkPassword(password, admin.passwordHash))) return bad(wrong, 401);

    const needsCode = admin.role === 'super_admin' && mailReady();
    if (!needsCode) {
      await signIn(admin.id);
      await touchLogin(admin.id);
      return ok({ step: 'in', admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role } });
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

    return ok({ step: 'code', pending, sentTo: maskEmail(admin.email) });
  } catch (e) {
    return fail(e);
  }
}
