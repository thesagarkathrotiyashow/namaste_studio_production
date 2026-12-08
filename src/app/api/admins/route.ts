import { bad, body, fail, ok } from '@/lib/api';
import { hashPassword, newId, requireAdmin, requireSuperAdmin, isSuper } from '@/lib/auth';
import { createAdmin, findAdminByEmail, listAdmins, logAudit } from '@/lib/repo';
import type { Role } from '@/lib/types';

/** Any admin can see who else has access; only a super admin can change it. */
export async function GET() {
  try {
    const admin = await requireAdmin();
    return ok({ admins: await listAdmins(), canManage: isSuper(admin) });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    const me = await requireSuperAdmin();
    const input = await body<{ name?: string; email?: string; password?: string; role?: string }>(req);

    const name = (input.name ?? '').trim();
    const email = (input.email ?? '').trim().toLowerCase();
    const password = input.password ?? '';
    const role: Role = input.role === 'super_admin' ? 'super_admin' : 'admin';

    if (!name) return bad('Enter a name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad('Enter a valid email address.');
    if (password.length < 10) return bad('Choose a password of at least 10 characters.');
    if (await findAdminByEmail(email)) return bad('Someone already has access with that email.');

    const admin = await createAdmin({
      id: newId('adm'),
      name,
      email,
      passwordHash: await hashPassword(password),
      role,
      createdBy: me.id,
    });
    await logAudit({
      actorId: me.id,
      actorName: me.name,
      actorRole: me.role,
      action: 'admin.created',
      entityType: 'admin',
      entityId: admin.id,
      summary: `Added ${role === 'super_admin' ? 'super admin' : 'admin'} ${admin.name} (${admin.email})`,
      afterData: admin,
    });
    return ok({ admin }, 201);
  } catch (e) {
    return fail(e);
  }
}
