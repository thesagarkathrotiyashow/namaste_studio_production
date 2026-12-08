import { fail, ok } from '@/lib/api';
import { requireSuperAdmin } from '@/lib/auth';
import { runDailyBackup } from '@/lib/backup';
import { mailReady } from '@/lib/mail';
import { listAuditLogs, listBackups, logAudit } from '@/lib/repo';

export async function GET() {
  try {
    await requireSuperAdmin();
    const [backups, logs] = await Promise.all([listBackups(40), listAuditLogs(120)]);
    return ok({ backups, logs, mailReady: mailReady() });
  } catch (e) {
    return fail(e);
  }
}

export async function POST() {
  try {
    const admin = await requireSuperAdmin();
    const res = await runDailyBackup({ trigger: 'manual', createdBy: admin.id });
    const { data: _omit, ...summary } = res.backup;
    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: 'backup.manual_created',
      entityType: 'backup',
      entityId: res.backup.id,
      summary: `Manual Excel backup ${res.backup.backupDate} (${res.backup.counts.bookings} bookings, ${res.backup.counts.payments} payments)${res.emailedTo ? ` emailed to ${res.emailedTo}` : ''}`,
    });
    return ok({ backup: summary, emailedTo: res.emailedTo }, 201);
  } catch (e) {
    return fail(e);
  }
}
