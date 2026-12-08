import { bad, fail, ok } from '@/lib/api';
import { requireSuperAdmin } from '@/lib/auth';
import { emailBackupExcel } from '@/lib/backup';
import { getBackup, listAuditLogs } from '@/lib/repo';
import { buildBackupXlsx } from '@/lib/xlsx';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  try {
    await requireSuperAdmin();
    const { id } = await params;
    const backup = await getBackup(id);
    if (!backup) return bad('Backup not found.', 404);

    const format = new URL(req.url).searchParams.get('format') || 'xlsx';

    if (format === 'json') {
      const filename = `namaste-studio-backup-${backup.backupDate}-${backup.id.slice(-4)}.json`;
      return new Response(JSON.stringify(backup.data, null, 2), {
        status: 200,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'content-disposition': `attachment; filename="${filename}"`,
        },
      });
    }

    const logs = await listAuditLogs(200);
    const xlsx = buildBackupXlsx(backup.data, logs);
    const filename = `namaste-studio-backup-${backup.backupDate}-${backup.id.slice(-4)}.xlsx`;
    return new Response(new Uint8Array(xlsx), {
      status: 200,
      headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(_req: Request, { params }: Ctx) {
  try {
    await requireSuperAdmin();
    const { id } = await params;
    const backup = await getBackup(id);
    if (!backup) return bad('Backup not found.', 404);

    const emailedTo = await emailBackupExcel(backup, 'manual');
    if (!emailedTo) {
      return bad('Email is not configured or no super admin email was found.', 400);
    }
    return ok({ emailedTo });
  } catch (e) {
    return fail(e);
  }
}
