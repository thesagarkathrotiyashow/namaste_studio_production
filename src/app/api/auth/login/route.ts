import { bad, body, fail, ok } from '@/lib/api';
import { checkPassword, signIn } from '@/lib/auth';
import { findAdminByEmail, touchLogin } from '@/lib/repo';
import { mailReady } from '@/lib/mail';

/**
 * Signing in with a password. This is how an admin gets in — the password a
 * super admin set for them.
 *
 * A super admin has no password sign-in: they use /api/auth/start and the code
 * that lands in their email. The refusal here is word-for-word the same as a
 * wrong password, so the form never tells anyone which addresses are super
 * admin accounts.
 *
 * The one exception is a studio with no mailbox set up yet. Then a code could
 * never arrive, so the password still works and nobody is locked out of their
 * own desk.
 */
export async function POST(req: Request) {
  try {
    const { email, password } = await body<{ email?: string; password?: string }>(req);
    if (!email || !password) return bad('Enter your email and password.');

    const admin = await findAdminByEmail(email.trim());
    // Same message every time, so the form gives nothing away.
    const wrong = 'That email and password do not match.';
    if (!admin || !admin.active) return bad(wrong, 401);
    if (!(await checkPassword(password, admin.passwordHash))) return bad(wrong, 401);
    if (admin.role === 'super_admin' && mailReady()) return bad(wrong, 401);

    await signIn(admin.id);
    await touchLogin(admin.id);
    return ok({ step: 'in', admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role } });
  } catch (e) {
    return fail(e);
  }
}
