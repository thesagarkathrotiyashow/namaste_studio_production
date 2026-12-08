'use client';

import { useEffect, useState } from 'react';
import { fDs, pdt } from '@/lib/format';
import * as api from '@/lib/client';
import type { AuditLog, BackupSummary } from '@/lib/types';

const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(2)} MB`);

export default function Backups({ notify }: { notify: (text: string, bad?: boolean) => void }) {
  const [backups, setBackups] = useState<BackupSummary[] | null>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [mailReady, setMailReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [emailingId, setEmailingId] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  async function refresh() {
    try {
      const r = await api.loadBackups();
      setBackups(r.backups);
      setLogs(r.logs);
      setMailReady(r.mailReady);
      setErr('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not load backups.');
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function runNow(downloadAfter: boolean) {
    setBusy(true);
    try {
      const r = await api.runBackupNow();
      notify(
        r.emailedTo
          ? `Excel backup created and emailed to ${r.emailedTo}.`
          : 'Excel backup created and saved.',
      );
      if (downloadAfter) {
        const a = document.createElement('a');
        a.href = `/api/backups/${encodeURIComponent(r.backup.id)}?format=xlsx`;
        a.download = '';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      await refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not create backup.', true);
    } finally {
      setBusy(false);
    }
  }

  async function emailExisting(id: string) {
    setEmailingId(id);
    try {
      const res = await fetch(`/api/backups/${encodeURIComponent(id)}`, { method: 'POST' });
      const data = (await res.json().catch(() => null)) as { emailedTo?: string; error?: string } | null;
      if (!res.ok) throw new Error(data?.error || 'Could not email backup.');
      notify(`Excel backup emailed to ${data?.emailedTo}.`);
      await refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not email backup.', true);
    } finally {
      setEmailingId(null);
    }
  }

  if (err) {
    return (
      <section>
        <div className="head"><h2>Backups and activity</h2></div>
        <p className="warn">{err}</p>
      </section>
    );
  }

  if (!backups) return <p className="loading">Loading backups and activity…</p>;

  const latest = backups[0] ?? null;

  return (
    <section>
      <div className="head">
        <div>
          <h2>Backups and activity</h2>
          <p className="hint">
            Daily auto-backups run automatically on the first booking-desk or client activity each day, save a full snapshot in the database,
            {mailReady ? ' and email an Excel (.xlsx) file to the super admin.' : ' (configure SMTP to also email the Excel file automatically).'}
          </p>
        </div>
        <div className="acts">
          <button className="btn sm" type="button" disabled={busy} onClick={() => runNow(true)}>
            {busy ? <><span className="spin" /> Creating Excel…</> : 'Backup & download Excel (.xlsx)'}
          </button>
          {mailReady && (
            <button className="btn ghost sm" type="button" disabled={busy} onClick={() => runNow(false)}>
              Create & email Excel only
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <h3>Daily snapshots</h3>
        {latest ? (
          <p className="hint" style={{ marginBottom: 12 }}>
            Latest backup: <strong>{fDs(latest.backupDate)}</strong> ({pdt(latest.createdAt)}) ·{' '}
            {latest.counts.bookings} bookings, {latest.counts.payments} payments · {fmtBytes(latest.sizeBytes)}
          </p>
        ) : (
          <p className="hint" style={{ marginBottom: 12 }}>
            No backups yet. Click &ldquo;Backup &amp; download Excel (.xlsx)&rdquo; to create your first Excel backup.
          </p>
        )}

        {backups.length > 0 && (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Created</th>
                  <th>Type</th>
                  <th className="num">Bookings</th>
                  <th className="num">Payments</th>
                  <th className="num">Size</th>
                  <th>Emailed to</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {backups.map((bk) => (
                  <tr key={bk.id}>
                    <td><b>{fDs(bk.backupDate)}</b></td>
                    <td>{pdt(bk.createdAt)}</td>
                    <td>
                      <span className={`pill ${bk.trigger === 'auto' ? 'p-ok' : 'p-half'}`}>
                        {bk.trigger === 'auto' ? 'Auto' : 'Manual'}
                      </span>
                    </td>
                    <td className="num">{bk.counts.bookings}</td>
                    <td className="num">{bk.counts.payments}</td>
                    <td className="num">{fmtBytes(bk.sizeBytes)}</td>
                    <td className="w">{bk.emailedTo || <span className="hint">—</span>}</td>
                    <td>
                      <a className="mini" href={`/api/backups/${encodeURIComponent(bk.id)}?format=xlsx`}>Excel (.xlsx)</a>
                      <a className="mini" href={`/api/backups/${encodeURIComponent(bk.id)}?format=json`}>JSON</a>
                      {mailReady && (
                        <button
                          type="button"
                          className="mini"
                          disabled={emailingId === bk.id}
                          onClick={() => emailExisting(bk.id)}
                        >
                          {emailingId === bk.id ? 'Emailing…' : 'Email Excel'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h3>Activity log</h3>
        <p className="hint" style={{ marginBottom: 12 }}>
          Every booking creation, edit, cancellation, payment verification, settings update and permanent deletion is recorded here.
        </p>

        {logs.length === 0 ? (
          <p className="hint">No activity recorded yet.</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>Action</th>
                  <th>ID</th>
                  <th>What changed</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => {
                  const hasData = Boolean(l.beforeData || l.afterData);
                  const isOpen = expanded === l.id;
                  return (
                    <tr key={l.id}>
                      <td>{pdt(l.at)}</td>
                      <td>
                        <b>{l.actorName}</b>
                        {l.actorRole && <span className="tag">{l.actorRole}</span>}
                      </td>
                      <td>
                        <span className={`pill ${l.action.includes('deleted') ? 'p-x' : l.action.includes('verified') || l.action.includes('created') ? 'p-ok' : 'p-half'}`}>
                          {l.action}
                        </span>
                      </td>
                      <td>{l.entityId}</td>
                      <td className="w">{l.summary}</td>
                      <td>
                        {hasData ? (
                          <div>
                            <button
                              type="button"
                              className="mini"
                              onClick={() => setExpanded(isOpen ? null : l.id)}
                            >
                              {isOpen ? 'Hide snapshot' : 'View snapshot'}
                            </button>
                            {isOpen && (
                              <pre className="msg" style={{ maxWidth: 420, marginTop: 6 }}>
                                {JSON.stringify({ before: l.beforeData, after: l.afterData }, null, 2)}
                              </pre>
                            )}
                          </div>
                        ) : (
                          <span className="hint">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
