'use client';

import { useCallback, useEffect, useState } from 'react';
import Backups from './Backups';
import Bookings from './Bookings';
import ClientPage from './ClientPage';
import NewBooking from './NewBooking';
import People from './People';
import SettingsForm from './SettingsForm';
import Toast, { type Note } from './Toast';
import * as api from '@/lib/client';
import { ADMIN_PATH, bookingLink } from '@/lib/site';
import type { Admin, Booking, Settings } from '@/lib/types';

type Tab = 'new' | 'client' | 'bookings' | 'settings' | 'people' | 'backups';

const TABS: [Tab, string, boolean?][] = [
  ['new', 'New booking'],
  ['client', 'Client page'],
  ['bookings', 'All bookings'],
  ['settings', 'Settings and prices'],
  ['people', 'People with access'],
  ['backups', 'Backups and activity', true],
];


export default function AdminApp({ admin }: { admin: Admin }) {
  const [tab, setTab] = useState<Tab>('new');
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [fatal, setFatal] = useState('');
  const [note, setNote] = useState<Note>(null);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [presetDate, setPresetDate] = useState<string | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const superAdmin = admin.role === 'super_admin';

  const notify = useCallback((text: string, bad = false) => setNote({ text, bad }), []);

  useEffect(() => {
    api.loadAll()
      .then((r) => { setBookings(r.bookings); setSettings(r.settings); })
      .catch((e) => setFatal(e instanceof Error ? e.message : 'Could not load the booking desk.'));
  }, []);

  /** Puts changed booking(s) back into the list without a full reload. */
  const onChanged = useCallback((changed: Booking | Booking[]) => {
    const incoming = Array.isArray(changed) ? changed : [changed];
    const byId = new Map(incoming.map((b) => [b.id, b]));
    setBookings((prev) => {
      if (!prev) return incoming;
      const seen = new Set<string>();
      const next = prev.map((x) => {
        const hit = byId.get(x.id);
        if (hit) { seen.add(x.id); return hit; }
        return x;
      });
      for (const b of incoming) if (!seen.has(b.id)) next.unshift(b);
      return next;
    });
    setEditing((cur) => (cur && byId.has(cur.id) ? byId.get(cur.id)! : cur));
  }, []);

  const onDeleted = useCallback((id: string) => {
    setBookings((prev) => (prev ? prev.filter((x) => x.id !== id) : prev));
    setOpenId((cur) => (cur === id ? null : cur));
    setEditing((cur) => (cur && cur.id === id ? null : cur));
    setClientId((cur) => (cur === id ? null : cur));
    notify(`Booking ${id} deleted permanently.`);
  }, [notify]);

  const go = (t: Tab) => {
    setTab(t);
    window.scrollTo(0, 0);
  };

  const startEdit = (id: string) => {
    const b = bookings?.find((x) => x.id === id);
    if (!b) return;
    setOpenId(null);
    setPresetDate(null);
    setEditing(b);
    go('new');
  };

  const newOnDay = (day: string) => {
    setOpenId(null);
    setEditing(null);
    setPresetDate(day);
    go('new');
  };

  const openClientPage = (id: string) => {
    setClientId(id);
    setOpenId(null);
    go('client');
  };

  if (fatal) {
    return (
      <div className="fatal">
        <h1>The booking desk cannot start</h1>
        <p>{fatal}</p>
        <p className="hint">
          If this is a new install, add <code>DATABASE_URL</code> to <code>.env.local</code>, then run{' '}
          <code>npm run db:migrate</code> and <code>npm run db:seed</code>.
        </p>
      </div>
    );
  }

  if (!bookings || !settings) {
    return (
      <>
        <Header admin={admin} tab={tab} go={go} editing={Boolean(editing)} />
        <main><p className="loading">Loading the booking desk…</p></main>
      </>
    );
  }

  return (
    <>
      <Header admin={admin} tab={tab} go={go} editing={Boolean(editing)} />
      <main>
        {tab === 'new' && (
          <NewBooking
            settings={settings}
            bookings={bookings}
            editing={editing}
            presetDate={presetDate}
            onSaved={(b, edited) => {
              onChanged(b);
              setPresetDate(null);
              if (edited) setEditing(null);
              notify(edited ? `Booking ${b.id} updated.` : `Booking ${b.id} saved.`);
            }}
            onCancelEdit={() => { const id = editing?.id; setEditing(null); if (id) { setOpenId(id); go('bookings'); } }}
            openClientPage={openClientPage}
            openDetail={(id) => { setOpenId(id); go('bookings'); }}
          />
        )}

        {tab === 'client' && (
          <ClientPreview
            bookings={bookings}
            clientId={clientId}
            setClientId={setClientId}
          />
        )}

        {tab === 'bookings' && (
          <Bookings
            bookings={bookings}
            settings={settings}
            canDelete={superAdmin}
            onChanged={onChanged}
            onDeleted={onDeleted}
            onEdit={startEdit}
            onNewOnDay={newOnDay}
            openClientPage={openClientPage}
            notify={notify}
            openId={openId}
            setOpenId={setOpenId}
          />
        )}

        {tab === 'settings' && (
          <SettingsForm
            settings={settings}
            admin={admin}
            onSaved={(s) => { setSettings(s); notify('Settings saved.'); }}
          />
        )}

        {tab === 'people' && <People admin={admin} notify={notify} />}

        {tab === 'backups' && superAdmin && <Backups notify={notify} />}
      </main>
      <Toast note={note} clear={() => setNote(null)} />
    </>
  );
}

function Header({
  admin, tab, go, editing,
}: { admin: Admin; tab: Tab; go: (t: Tab) => void; editing: boolean }) {
  const [out, setOut] = useState(false);
  return (
    <header className="top">
      <div className="in">
        <div className="brandbar">
          <img src={'/mark.svg'} alt="" width={58} height={46} />
          <div>
            <b>namaste production studio</b>
            <small>Booking desk</small>
          </div>
        </div>
        <span className="who">
          <b>{admin.name}</b>
          <span className={`rolepill${admin.role === 'super_admin' ? ' sup' : ''}`}>
            {admin.role === 'super_admin' ? 'Super admin' : 'Admin'}
          </span>
          <button
            className="mini" type="button" disabled={out}
            onClick={async () => {
              setOut(true);
              try {
                await api.logout();
              } finally {
                window.location.href = ADMIN_PATH + '/login';
              }
            }}
          >
            {out ? 'Signing out…' : 'Sign out'}
          </button>
        </span>
        <nav className="tabs" role="tablist">
          {TABS.filter(([, , superOnly]) => !superOnly || admin.role === 'super_admin').map(([t, label]) => (
            <button
              key={t} role="tab" aria-selected={tab === t} onClick={() => go(t)}
            >
              {t === 'new' && editing ? 'Edit booking' : label}
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
}

/** The Client page tab: the studio looking at exactly what a client sees. */
function ClientPreview({
  bookings, clientId, setClientId,
}: { bookings: Booking[]; clientId: string | null; setClientId: (id: string) => void }) {
  const live = bookings.filter((b) => b.status !== 'cancelled');
  const current = clientId ?? live[0]?.id ?? null;
  const booking = live.find((b) => b.id === current) ?? null;

  useEffect(() => {
    if (!clientId && current) setClientId(current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  if (!current || !booking) {
    return <p className="empty">No bookings yet. Create one in New booking, then open its client page.</p>;
  }

  return (
    <div>
      <div className="cw" style={{ marginBottom: 10 }}>
        <div className="f">
          <label htmlFor="cbk">The client page for</label>
          <select id="cbk" value={current} onChange={(e) => setClientId(e.target.value)}>
            {live.map((b) => (
              <option key={b.id} value={b.id}>{b.id} · {b.name}</option>
            ))}
          </select>
        </div>
        <p className="hint">
          This is the page your client opens. Their own link is{' '}
          <a href={bookingLink(booking.link)} target="_blank" rel="noopener">{bookingLink(booking.link)}</a>
        </p>
      </div>
      <ClientPage key={booking.link} link={booking.link} />
    </div>
  );
}
