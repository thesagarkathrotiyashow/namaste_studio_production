import { bad, body, fail, ok } from '@/lib/api';
import { checkPassword, signIn } from '@/lib/auth';
import { findAdminByEmail, touchLogin } from '@/lib/repo';

export async function POST(req: Request) {
  try {
    const { email, password } = await body<{ email?: string; password?: string }>(req);
    if (!email || !password) return bad('Enter your email and password.');

    const admin = await findAdminByEmail(email.trim());
    // Same message either way, so the form never reveals which emails exist.
    const wrong = 'That email and password do not match.';
    if (!admin || !admin.active) return bad(wrong, 401);
    if (!(await checkPassword(password, admin.passwordHash))) return bad(wrong, 401);

    await signIn(admin.id);
    await touchLogin(admin.id);
    return ok({ admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role } });
  } catch (e) {
    return fail(e);
  }
}
