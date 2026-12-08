import { bad, body, fail, ok } from '@/lib/api';
import { isSuper, requireAdmin } from '@/lib/auth';
import { getSettings, logAudit, saveSettings } from '@/lib/repo';
import { parseSettings } from '@/lib/settings-validate';

export async function GET() {
  try {
    const admin = await requireAdmin();
    return ok({ settings: await getSettings(), canEditUpi: isSuper(admin) });
  } catch (e) {
    return fail(e);
  }
}

export async function PUT(req: Request) {
  try {
    const admin = await requireAdmin();
    const current = await getSettings();
    const input = await body<unknown>(req);

    // An admin may change prices, add-ons and promo codes.
    // Only a super admin may change the UPI IDs and the names on the QR.
    const canEditUpi = isSuper(admin);
    const parsed = parseSettings(input, current, canEditUpi);
    if (!parsed.ok) return bad(parsed.error);

    await saveSettings(parsed.settings, admin.id);
    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: 'settings.updated',
      entityType: 'settings',
      entityId: '1',
      summary: `${admin.name} updated studio settings and prices`,
      beforeData: current,
      afterData: parsed.settings,
    });
    return ok({ settings: parsed.settings, canEditUpi });
  } catch (e) {
    return fail(e);
  }
}
