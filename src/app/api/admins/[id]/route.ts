import { bad, body, fail, ok } from '@/lib/api';
import { hashPassword, requireSuperAdmin } from '@/lib/auth';
import { deleteAdmin, listAdmins, logAudit, setAdminActive, setAdminPassword } from '@/lib/repo';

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
      await logAudit({
        actorId: me.id,
        actorName: me.name,
        actorRole: me.role,
        action: active ? 'admin.enabled' : 'admin.disabled',
        entityType: 'admin',
        entityId: id,
        summary: `${active ? 'Enabled' : 'Disabled'} access for ${target.name} (${target.email})`,
      });
    } else if (input.action === 'password') {
      const password = input.password ?? '';
      if (password.length < 10) return bad('Choose a password of at least 10 characters.');
      await setAdminPassword(id, await hashPassword(password));
      await logAudit({
        actorId: me.id,
        actorName: me.name,
        actorRole: me.role,
        action: 'admin.password_reset',
        entityType: 'admin',
        entityId: id,
        summary: `Reset password for ${target.name} (${target.email})`,
      });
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
    await logAudit({
      actorId: me.id,
      actorName: me.name,
      actorRole: me.role,
      action: 'admin.deleted',
      entityType: 'admin',
      entityId: id,
      summary: `Removed ${target.name} (${target.email})`,
      beforeData: target,
    });
    return ok({ admins: await listAdmins() });
  } catch (e) {
    return fail(e);
  }
}
