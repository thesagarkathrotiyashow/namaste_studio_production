'use client';

import { useMemo, useState } from 'react';
import ClientDues from './ClientDues';
import DateButton from './DateButton';
import Drawer from './Drawer';
import { addDays, fDs, pad, todayStr } from '@/lib/format';
import { calc, stKey } from '@/lib/money';
import {
  COLS, DEFCOLS, inPeriod, periodRange, renderCal, renderDay, renderStats, renderTable, visibleCols,
  type Period,
} from '@/lib/render';
import * as api from '@/lib/client';
import type { Booking, Room, Settings } from '@/lib/types';

type Props = {
  bookings: Booking[];
  settings: Settings;
  canDelete: boolean;
  onChanged: (b: Booking | Booking[]) => void;
  onDeleted: (id: string) => void;
  onEdit: (id: string) => void;
  onNewOnDay: (day: string) => void;
  openClientPage: (id: string) => void;
  notify: (text: string, bad?: boolean) => void;
  openId: string | null;
  setOpenId: (id: string | null) => void;
};

const COLS_KEY = 'nps-cols4';

export default function Bookings({
  bookings, settings: S, canDelete, onChanged, onDeleted, onEdit, onNewOnDay, openClientPage, notify, openId, setOpenId,
}: Props) {
  const today = todayStr();
  const [view, setView] = useState<'table' | 'cal' | 'day'>('table');
  const [period, setPeriod] = useState<Period>({ mode: 'this', from: today.slice(0, 8) + '01', to: today });
  const [q, setQ] = useState('');
  const [room, setRoom] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const [showCols, setShowCols] = useState(false);
  const [copyLabel, setCopyLabel] = useState('Copy for Excel');
  const [drawerInit, setDrawerInit] = useState<{ verify?: string | null; rec?: boolean; data?: boolean }>({});
  // The client whose pending payments are on screen, if any.
  const [dues, setDues] = useState<{ mobile: string; name: string } | null>(null);

  // Which columns the table shows. Remembered in this browser only; it is a
  // view preference, not studio data.
  const [vis, setVis] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set(DEFCOLS);
    try {
      const saved = JSON.parse(localStorage.getItem(COLS_KEY) ?? 'null');
      const keep = Array.isArray(saved) ? saved.filter((k: string) => COLS.some((c) => c[0] === k)) : [];
      return new Set(keep.length ? keep : DEFCOLS);
    } catch {
      return new Set(DEFCOLS);
    }
  });

  const saveVis = (next: Set<string>) => {
    setVis(next);
    try {
      localStorage.setItem(COLS_KEY, JSON.stringify([...next]));
    } catch {
      /* a browser that blocks storage still works, it just forgets */
    }
  };

  const searched = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return bookings.filter(
      (b) =>
        (!room || b.room === room) &&
        (!needle || [b.id, b.name, b.mobile, b.email].join(' ').toLowerCase().includes(needle)),
    );
  }, [bookings, q, room]);

  const byStatus = useMemo(
    () => searched.filter((b) => !statusFilter || stKey(b) === statusFilter),
    [searched, statusFilter],
  );

  const inRange = useMemo(() => byStatus.filter((b) => inPeriod(b, period, today)), [byStatus, period, today]);
  const statsList = useMemo(() => searched.filter((b) => inPeriod(b, period, today)), [searched, period, today]);

  const range = periodRange(period, today);
  const rangeText = period.mode === 'custom' ? '' : range ? `${fDs(range[0])} to ${fDs(range[1])}` : 'Every booking';

  const open = openId ? bookings.find((b) => b.id === openId) ?? null : null;

  /* All the clicks inside the rendered table, calendar and day schedule. */
  function onBodyClick(e: React.MouseEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement;

    const shot = t.closest('.shot');
    if (shot) { shot.classList.toggle('big'); return; }

    const client = t.closest('[data-client]') as HTMLElement | null;
    if (client) {
      setDues({ mobile: client.dataset.client!, name: client.dataset.clientName ?? '' });
      return;
    }

    const detail = t.closest('[data-detail]') as HTMLElement | null;
    if (detail) { setDrawerInit({}); setOpenId(detail.dataset.detail!); return; }

    const verify = t.closest('[data-verify]') as HTMLElement | null;
    if (verify) {
      const [bid, pid] = verify.dataset.verify!.split('|');
      setDrawerInit({ verify: pid });
      setOpenId(bid);
      return;
    }

    const edit = t.closest('[data-edit]') as HTMLElement | null;
    if (edit) { onEdit(edit.dataset.edit!); return; }

    const rec = t.closest('[data-rec]') as HTMLElement | null;
    if (rec) { setDrawerInit({ rec: true }); setOpenId(rec.dataset.rec!); return; }

    const data = t.closest('[data-data]') as HTMLElement | null;
    if (data) { setDrawerInit({ data: true }); setOpenId(data.dataset.data!); return; }

    const cancel = t.closest('[data-cancel]') as HTMLElement | null;
    if (cancel) {
      const btn = cancel as HTMLButtonElement;
      if (!btn.dataset.armed) {
        btn.dataset.armed = '1';
        btn.textContent = 'Tap again to cancel';
        return;
      }
      api.cancelBooking(cancel.dataset.cancel!)
        .then(({ booking }) => onChanged(booking))
        .catch((err) => notify(err instanceof Error ? err.message : 'Could not cancel.', true));
      return;
    }

    const cal = t.closest('[data-cal]') as HTMLElement | null;
    if (cal) {
      const n = Number(cal.dataset.cal);
      if (!n) setMonth(today.slice(0, 7));
      else {
        const [y, m] = month.split('-').map(Number);
        const d = new Date(y, m - 1 + n, 1);
        setMonth(d.getFullYear() + '-' + pad(d.getMonth() + 1));
      }
      return;
    }

    const dayBtn = t.closest('[data-day]') as HTMLElement | null;
    if (dayBtn) { setDay(dayBtn.dataset.day!); setView('day'); return; }

    const step = t.closest('[data-dd]') as HTMLElement | null;
    if (step) {
      const n = Number(step.dataset.dd);
      setDay(n ? addDays(day, n) : today);
      return;
    }
  }

  async function copyForExcel() {
    const cols = visibleCols(vis);
    const rows = [
      cols.map((c) => c[1]),
      ...[...inRange]
        .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
        .map((b) => {
          const c = calc(b);
          return cols.map((col) => String(col[2](b, c)).replace(/[\t\n]/g, ' '));
        }),
    ];
    try {
      await navigator.clipboard.writeText(rows.map((r) => r.join('\t')).join('\n'));
      setCopyLabel('Copied. Paste into Excel');
    } catch {
      setCopyLabel('Copying is blocked here');
    }
    setTimeout(() => setCopyLabel('Copy for Excel'), 4000);
  }

  const bodyHtml =
    view === 'table'
      ? renderTable(S, inRange, vis)
      : view === 'cal'
        ? renderCal(byStatus, month, today)
        : renderDay(S, bookings, byStatus, day);

  return (
    <section>
      <div className="head">
        <h2>All bookings</h2>
        <p className="hint">Tap a booking ID to see everything about it.</p>
      </div>

      <div className="deck">
        <div className="ptop" role="group" aria-label="Period">
          <span className="pl">Period</span>
          {([['this', 'This month'], ['last', 'Last month'], ['all', 'All dates'], ['custom', 'Custom dates']] as const).map(
            ([mode, label]) => (
              <button
                key={mode} type="button" className="chip" aria-pressed={period.mode === mode}
                onClick={() => {
                  const next = { ...period, mode };
                  setPeriod(next);
                  const r = periodRange(next, today);
                  if (r && mode !== 'custom') setMonth(r[0].slice(0, 7));
                }}
              >
                {label}
              </button>
            ),
          )}
          {period.mode === 'custom' && (
            <span className="range">
              <DateButton className="datebtn" value={period.from} placeholder="From"
                onPick={(d) => setPeriod((p) => ({ ...p, from: d }))} />
              <span className="hint">to</span>
              <DateButton className="datebtn" value={period.to} placeholder="To"
                onPick={(d) => setPeriod((p) => ({ ...p, to: d }))} />
            </span>
          )}
          <span className="ptxt">{rangeText}</span>
        </div>
        <div className="ledger" dangerouslySetInnerHTML={{ __html: renderStats(statsList) }} />
      </div>

      <div className="bar">
        <div className="vt" role="group" aria-label="View">
          {([['table', 'Table'], ['cal', 'Calendar'], ['day', 'Day schedule']] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{label}</button>
          ))}
        </div>

        {view === 'table' && (
          <div className="tools">
            <button className="tool" type="button" aria-expanded={showCols} onClick={() => setShowCols((s) => !s)}>
              Columns
            </button>
            <button className="tool" type="button" onClick={copyForExcel}><span>{copyLabel}</span></button>
          </div>
        )}

        <div className="fl">
          <label className="srch">
            <span className="vh">Search bookings</span>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" />
            </svg>
            <input type="search" placeholder="Search name, mobile or booking ID" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <select aria-label="Studio" value={room} onChange={(e) => setRoom(e.target.value as Room | '')}>
            <option value="">All studios</option>
            <option value="aura">Aura Studio</option>
            <option value="void">Void Studio</option>
            <option value="outdoor">Outdoor shoot</option>
          </select>
          <select aria-label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="sent">Awaiting payment</option>
            <option value="check">Payment to verify</option>
            <option value="half">Balance due</option>
            <option value="full">Fully paid</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {showCols && view === 'table' && (
        <div className="colsp">
          <b>Columns to show in the table</b>
          <div className="cg">
            {COLS.map((c) => (
              <label key={c[0]}>
                <input
                  type="checkbox" checked={vis.has(c[0])}
                  onChange={(e) => {
                    const next = new Set(vis);
                    if (e.target.checked) next.add(c[0]); else next.delete(c[0]);
                    if (!next.size) next.add('id');
                    saveVis(next);
                  }}
                />
                {c[1]}
              </label>
            ))}
          </div>
          <div className="acts">
            <button type="button" className="mini" onClick={() => saveVis(new Set(COLS.map((c) => c[0])))}>Show all</button>
            <button type="button" className="mini" onClick={() => saveVis(new Set(DEFCOLS))}>Default columns</button>
            <button type="button" className="mini" onClick={() => setShowCols(false)}>Done</button>
          </div>
        </div>
      )}

      {view === 'day' && (
        <div className="calbar" style={{ marginBottom: 0 }}>
          <span className="lab">Jump to a day</span>
          <span style={{ maxWidth: 260 }}>
            <DateButton value={day} onPick={setDay} ariaLabel="Choose day" />
          </span>
          <button className="btn sm" type="button" style={{ marginLeft: 'auto' }} onClick={() => onNewOnDay(day)}>
            + Add booking for {fDs(day)}
          </button>
        </div>
      )}

      <div onClick={onBodyClick} dangerouslySetInnerHTML={{ __html: bodyHtml }} />

      {open && (
        <Drawer
          booking={open}
          allBookings={bookings}
          settings={S}
          canDelete={canDelete}
          initial={drawerInit}
          onClose={() => setOpenId(null)}
          onChanged={onChanged}
          onDeleted={onDeleted}
          onEdit={onEdit}
          openClientPage={openClientPage}
          notify={notify}
          onShowDues={(mobile, name) => setDues({ mobile, name })}
        />
      )}

      {dues && (
        <ClientDues
          mobile={dues.mobile}
          name={dues.name}
          allBookings={bookings}
          settings={S}
          onOpenBooking={(id) => { setDues(null); setDrawerInit({}); setOpenId(id); }}
          onClose={() => setDues(null)}
        />
      )}
    </section>
  );
}
