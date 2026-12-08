/* Daily full backup orchestration:
   - Saves a snapshot to Neon (and keeps the latest 90).
   - Builds an Excel workbook (.xlsx) and emails it to the super admin(s)
     when SMTP is configured.
   - `ensureDailyAutoBackup()` runs lazily on the first activity of each IST day. */

import { mailReady, sendMail } from './mail';
import {
  createBackupSnapshot,
  hasBackupForDate,
  listAdmins,
  listAuditLogs,
  logAudit,
  setBackupEmailed,
} from './repo';
import { buildBackupXlsx } from './xlsx';
import type { BackupRecord } from './types';

export function todayIST(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

async function resolveBackupRecipients(): Promise<string[]> {
  const configured = (process.env.BACKUP_EMAIL ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.length) return configured;

  const admins = await listAdmins();
  return admins
    .filter((a) => a.role === 'super_admin' && a.active && a.email)
    .map((a) => a.email);
}

export async function emailBackupExcel(
  backup: BackupRecord,
  trigger: 'auto' | 'manual',
): Promise<string | null> {
  if (!mailReady()) return null;
  const recipients = await resolveBackupRecipients();
  if (!recipients.length) return null;

  const to = recipients.join(', ');
  const logs = await listAuditLogs(200);
  const xlsxBuf = buildBackupXlsx(backup.data, logs);
  const kb = Math.max(1, Math.round(xlsxBuf.length / 1024));

  try {
    await sendMail({
      to,
      subject: `Namaste Studio Backup (${backup.backupDate})`,
      text:
        `Here is the ${trigger} studio Excel backup for ${backup.backupDate}.\n\n` +
        `Bookings: ${backup.counts.bookings}\n` +
        `Payments: ${backup.counts.payments}\n` +
        `Staff accounts: ${backup.counts.admins}\n` +
        `Excel file size: ${kb} KB\n\n` +
        `Sheets included: Bookings, Payments, Settings and Prices${logs.length ? ', Activity Log' : ''}.`,
      html:
        `<p>Here is the <b>${trigger}</b> studio Excel backup for <b>${backup.backupDate}</b>.</p>` +
        `<ul>` +
        `<li>Bookings: <b>${backup.counts.bookings}</b></li>` +
        `<li>Payments: <b>${backup.counts.payments}</b></li>` +
        `<li>Staff accounts: <b>${backup.counts.admins}</b></li>` +
        `<li>Excel file size: <b>${kb} KB</b></li>` +
        `</ul>` +
        `<p style="color:#555">Open the attached <b>.xlsx</b> file in Excel or Google Sheets. This snapshot is also saved in the studio database.</p>`,
      attachments: [
        {
          filename: `namaste-studio-backup-${backup.backupDate}.xlsx`,
          content: xlsxBuf,
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      ],
    });
    await setBackupEmailed(backup.id, to);
    backup.emailedTo = to;
    return to;
  } catch (e) {
    console.error('[backup] email delivery failed', e);
    return null;
  }
}

export async function runDailyBackup(opts: {
  trigger: 'auto' | 'manual';
  createdBy?: string | null;
}): Promise<{ backup: BackupRecord; created: boolean; emailedTo: string | null }> {
  const backupDate = todayIST();

  if (opts.trigger === 'auto' && (await hasBackupForDate(backupDate))) {
    return {
      backup: {
        id: `bak_auto_${backupDate.replace(/-/g, '')}`,
        backupDate,
        createdAt: Date.now(),
        trigger: 'auto',
        counts: { bookings: 0, payments: 0, admins: 0 },
        sizeBytes: 0,
        emailedTo: null,
        createdBy: null,
        data: { version: 1, exportedAt: Date.now(), backupDate, settings: {} as never, bookings: [], admins: [] },
      },
      created: false,
      emailedTo: null,
    };
  }

  const { backup, created } = await createBackupSnapshot({
    backupDate,
    trigger: opts.trigger,
    createdBy: opts.createdBy ?? null,
    retainCount: 90,
  });

  if (!created) {
    return { backup, created: false, emailedTo: backup.emailedTo };
  }

  const emailedTo = await emailBackupExcel(backup, opts.trigger);
  return { backup, created: true, emailedTo };
}

let inflightAuto: Promise<void> | null = null;

/** Runs at most once per IST day on app activity; never throws to callers. */
export async function ensureDailyAutoBackup(): Promise<void> {
  if (inflightAuto) return inflightAuto;
  inflightAuto = (async () => {
    try {
      const today = todayIST();
      if (await hasBackupForDate(today)) return;
      const res = await runDailyBackup({ trigger: 'auto', createdBy: 'activity' });
      if (res.created) {
        await logAudit({
          actorId: null,
          actorName: 'Auto Backup',
          actorRole: 'system',
          action: 'backup.auto_created',
          entityType: 'backup',
          entityId: res.backup.id,
          summary: `Daily auto-backup ${res.backup.backupDate} (${res.backup.counts.bookings} bookings, ${res.backup.counts.payments} payments)${res.emailedTo ? ` emailed to ${res.emailedTo}` : ''}`,
        });
      }
    } catch (e) {
      console.error('[backup] ensureDailyAutoBackup failed', e);
    } finally {
      inflightAuto = null;
    }
  })();
  return inflightAuto;
}
