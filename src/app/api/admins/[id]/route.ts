import { bad, body, fail, ok } from '@/lib/api';
import { hashPassword, requireSuperAdmin } from '@/lib/auth';
import { deleteAdmin, listAdmins, setAdminActive, setAdminPassword } from '@/lib/repo';

type Ctx = { params: Promise<{ id: string }> };

/** Turn access on or off, or set a new password. Super admin only. */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const me = await requireSuperAdmin();
    const { id } = await params;
    const all = await listAdmins();
    const target = all.find((a) => a.id === id);
    if (!target) return bad('That person no longer has an account.', 404);

    const input = await body<{ action?: string; password?: string }>(req);

    if (input.action === 'active' || input.action === 'inactive') {
      const active = input.action === 'active';
      if (!active && target.id === me.id) return bad('You cannot switch off your own access.');
      if (!active && target.role === 'super_admin' && all.filter((a) => a.role === 'super_admin' && a.active).length < 2) {
        return bad('Keep at least one super admin with access.');
      }
      await setAdminActive(id, active);
    } else if (input.action === 'password') {
      const password = input.password ?? '';
      if (password.length < 10) return bad('Choose a password of at least 10 characters.');
      await setAdminPassword(id, await hashPassword(password));
    } else {
      return bad('Unknown action.');
    }

    return ok({ admins: await listAdmins() });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const me = await requireSuperAdmin();
    const { id } = await params;
    const all = await listAdmins();
    const target = all.find((a) => a.id === id);
    if (!target) return bad('That person no longer has an account.', 404);
    if (target.id === me.id) return bad('You cannot remove your own account.');
    if (target.role === 'super_admin' && all.filter((a) => a.role === 'super_admin').length < 2) {
      return bad('Keep at least one super admin.');
    }

    await deleteAdmin(id);
    return ok({ admins: await listAdmins() });
  } catch (e) {
    return fail(e);
  }
}
