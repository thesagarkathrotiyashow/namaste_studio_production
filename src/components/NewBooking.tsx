'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import DateButton from './DateButton';
import { addDays, fD, fDs, fH, fT, fTn, inr, r2, ROOMS, rc, todayStr } from '@/lib/format';
import { bookingSessions, calc, fpFor, isFree, money0, svcList, unitWord, type SlotWindow } from '@/lib/money';
import { renderAllView, renderDayStrip, renderLines } from '@/lib/render';
import { waLink, waMsg } from '@/lib/wa';
import * as api from '@/lib/client';
import type { Booking, BookingDraft, BookingSession, Item, Room, Settings } from '@/lib/types';

type ItemState = { on: boolean; qty: number | string; price: number | string };

type PastClient = {
  name: string;
  mobile: string;
  email: string;
  count: number;
  lastAt: number;
};

type SessionForm = {
  id: string;
  room: Room;
  svcId: string;
  rate: string;
  date: string;
  start: number | null;
  end: number | null;
  pick: 'start' | 'end';
};

type Props = {
  settings: Settings;
  bookings: Booking[];
  editing: Booking | null;
  presetDate?: string | null;
  onSaved: (b: Booking, edited: boolean) => void;
  onCancelEdit: () => void;
  openClientPage: (id: string) => void;
  openDetail: (id: string) => void;
};

const blankErrors = { name: '', mobile: '', date: '', time: '', rate: '', disc: '', gst: '' };

function makeSlot(S: Settings, room: Room, date: string, id: string): SessionForm {
  const first = svcList(S, room)[0];
  return {
    id,
    room,
    svcId: first?.id ?? '',
    rate: String(first?.price ?? ''),
    date,
    start: null,
    end: null,
    pick: 'start',
  };
}

export default function NewBooking({
  settings: S, bookings, editing, presetDate, onSaved, onCancelEdit, openClientPage, openDetail,
}: Props) {
  const today = todayStr();

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [slots, setSlots] = useState<SessionForm[]>(() => [makeSlot(S, 'aura', addDays(today, 1), 's1')]);
  const [items, setItems] = useState<Record<string, ItemState>>({});
  const [travel, setTravel] = useState('');
  const [dtype, setDtype] = useState<'pct' | 'amt'>('pct');
  const [dval, setDval] = useState('');
  const [gst, setGst] = useState(false);
  const [option, setOption] = useState<'' | 'half' | 'full'>('');
  const [status, setStatus] = useState<'active' | 'cancelled'>('active');

  const [errors, setErrors] = useState(blankErrors);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<{ booking: Booking; edited: boolean } | null>(null);
  const [copied, setCopied] = useState('Copy message');
  const [clientQuery, setClientQuery] = useState('');
  const [clientOpen, setClientOpen] = useState(false);
  const [clientHi, setClientHi] = useState(0);
  const [pickedMobile, setPickedMobile] = useState<string | null>(null);
  const clientBoxRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  /* Unique returning clients (keyed by mobile so same-name clients stay distinct). */
  const pastClients = useMemo(() => {
    const map = new Map<string, PastClient>();
    const byRecent = [...bookings].sort((a, b) => b.at - a.at);
    for (const b of byRecent) {
      const mob = b.mobile.replace(/\D/g, '');
      if (!mob) continue;
      const cur = map.get(mob);
      if (!cur) {
        map.set(mob, {
          name: b.name,
          mobile: mob,
          email: b.email || '',
          count: 1,
          lastAt: b.at,
        });
      } else {
        cur.count += 1;
        if (!cur.email && b.email) cur.email = b.email;
      }
    }
    return [...map.values()].sort((a, b) => b.lastAt - a.lastAt);
  }, [bookings]);

  const filteredClients = useMemo(() => {
    const needle = clientQuery.trim().toLowerCase();
    const digits = clientQuery.replace(/\D/g, '');
    const list = !needle
      ? pastClients
      : pastClients.filter(
          (c) =>
            c.name.toLowerCase().includes(needle) ||
            (digits ? c.mobile.includes(digits) : c.mobile.includes(needle)) ||
            c.email.toLowerCase().includes(needle),
        );
    return list.slice(0, 30);
  }, [pastClients, clientQuery]);

  useEffect(() => {
    if (!clientOpen) return;
    const away = (e: MouseEvent) => {
      if (clientBoxRef.current && !clientBoxRef.current.contains(e.target as Node)) setClientOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClientOpen(false);
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [clientOpen]);

  const pickClient = (cl: PastClient) => {
    setName(cl.name);
    setMobile(cl.mobile);
    setEmail(cl.email);
    setPickedMobile(cl.mobile);
    setClientQuery(`${cl.name} · ${cl.mobile}`);
    setClientOpen(false);
    setErrors((p) => ({ ...p, name: '', mobile: '' }));
  };

  const clearPickedClient = () => {
    setPickedMobile(null);
    setClientQuery('');
    setName('');
    setMobile('');
    setEmail('');
  };

  /* Services available for a room, keeping any legacy service saved on the edited booking. */
  const servicesFor = (r: Room) => {
    const list = svcList(S, r);
    const saved = editing ? bookingSessions(editing).filter((s) => s.room === r) : [];
    const extras = saved
      .filter((s) => !list.some((x) => x.id === s.svcId))
      .map((s) => ({ id: s.svcId, name: s.svcName, price: s.rate, unit: s.unit }));
    return [...extras, ...list];
  };

  /* The add-on and editing catalogues, plus anything saved on this booking. */
  const catalogue = useMemo(() => {
    const addons = S.addons.map((a) => ({ ...a, unit: 'item' as const, kind: 'addon' as const }));
    const edits = S.editing.map((e) => ({ ...e, kind: 'edit' as const }));
    const extra = (editing?.items ?? [])
      .filter((i) => !addons.some((a) => a.id === i.id) && !edits.some((e) => e.id === i.id))
      .map((i) => ({ id: i.id, name: i.name, price: i.price, unit: i.unit, kind: i.kind }));
    return {
      addons: [...addons, ...extra.filter((i) => i.kind === 'addon')],
      edits: [...edits, ...extra.filter((i) => i.kind === 'edit')],
    };
  }, [S, editing]);

  /* ---- load a booking into the form, or start fresh ---- */
  useEffect(() => {
    if (editing) {
      setName(editing.name);
      setMobile(editing.mobile);
      setEmail(editing.email || '');
      const savedSlots = bookingSessions(editing);
      setSlots(
        savedSlots.map((s, idx) => ({
          id: s.id || `s${idx + 1}`,
          room: s.room,
          svcId: s.svcId,
          rate: String(s.rate),
          date: s.date,
          start: s.start,
          end: s.end,
          pick: 'start' as const,
        })),
      );
      setTravel(editing.travel ? String(editing.travel) : '');
      setDtype(editing.discType);
      setDval(editing.discVal ? String(editing.discVal) : '');
      setGst(editing.gst);
      setOption(editing.option ?? '');
      setStatus(editing.status);
      const map: Record<string, ItemState> = {};
      for (const i of editing.items) map[i.id] = { on: true, qty: i.qty, price: i.price };
      setItems(map);
      setDone(null);
      setErrors(blankErrors);
    } else {
      setName(''); setMobile(''); setEmail('');
      setSlots([makeSlot(S, 'aura', presetDate || addDays(today, 1), 's1')]);
      setItems({}); setTravel(''); setDtype('pct'); setDval(''); setGst(false);
      setOption(''); setStatus('active'); setErrors(blankErrors);
      setClientQuery(''); setPickedMobile(null); setClientOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, presetDate]);

  const others = useMemo(() => bookings, [bookings]);
  const exId = editing?.id ?? null;

  const siblingWindows = (skipIdx: number, list: SessionForm[] = slots): SlotWindow[] =>
    list
      .filter((s, j) => j !== skipIdx && s.start != null && s.end != null)
      .map((s) => ({ room: s.room, date: s.date, start: s.start!, end: s.end! }));

  const patchSlot = (idx: number, fn: (cur: SessionForm) => SessionForm) => {
    setSlots((prev) => prev.map((s, j) => (j === idx ? fn(s) : s)));
  };

  const changeSlotRoom = (idx: number, r: Room) => {
    const list = servicesFor(r);
    patchSlot(idx, (cur) => {
      const keep = list.find((s) => s.id === cur.svcId);
      const next = keep ?? list[0];
      const sibs = siblingWindows(idx);
      const keepTime =
        cur.start != null && cur.end != null && isFree(others, r, cur.date, cur.start, cur.end, exId, sibs);
      return {
        ...cur,
        room: r,
        svcId: next?.id ?? '',
        rate: String(next?.price ?? ''),
        start: keepTime ? cur.start : null,
        end: keepTime ? cur.end : null,
        pick: keepTime ? cur.pick : 'start',
      };
    });
  };

  const changeSlotSvc = (idx: number, id: string) => {
    patchSlot(idx, (cur) => {
      const list = servicesFor(cur.room);
      const s = list.find((x) => x.id === id);
      return { ...cur, svcId: id, rate: s ? String(s.price) : cur.rate };
    });
  };

  const changeSlotDate = (idx: number, d: string) => {
    patchSlot(idx, (cur) => {
      const sibs = siblingWindows(idx);
      const keepTime =
        cur.start != null && cur.end != null && isFree(others, cur.room, d, cur.start, cur.end, exId, sibs);
      return {
        ...cur,
        date: d,
        start: keepTime ? cur.start : null,
        end: keepTime ? cur.end : null,
        pick: 'start',
      };
    });
    setErrors((p) => ({ ...p, date: '', time: '' }));
  };

  const addAnotherSlot = () => {
    setSlots((prev) => {
      const last = prev[prev.length - 1];
      const nextRoom: Room = last.room === 'aura' ? 'void' : last.room === 'void' ? 'aura' : 'aura';
      const nextDate = last.date || addDays(today, 1);
      const base = makeSlot(S, nextRoom, nextDate, 's' + Date.now().toString(36));
      const sibs: SlotWindow[] = prev
        .filter((s) => s.start != null && s.end != null)
        .map((s) => ({ room: s.room, date: s.date, start: s.start!, end: s.end! }));
      // Suggest the immediate next 1-hour slot if free in the next studio.
      if (last.end != null && last.end <= 1380 && isFree(others, nextRoom, nextDate, last.end, last.end + 60, exId, sibs)) {
        base.start = last.end;
        base.end = last.end + 60;
      }
      return [...prev, base];
    });
  };

  const removeSlot = (idx: number) => {
    setSlots((prev) => (prev.length > 1 ? prev.filter((_, j) => j !== idx) : prev));
  };

  const itemState = (id: string, unit: string): ItemState =>
    items[id] ?? { on: false, qty: unit === 'minute' ? 60 : 1, price: 0 };

  const setItem = (id: string, patch: Partial<ItemState>, fallbackPrice: number, unit: string) => {
    setItems((prev) => {
      const cur = prev[id] ?? { on: false, qty: unit === 'minute' ? 60 : 1, price: fallbackPrice };
      return { ...prev, [id]: { ...cur, ...patch } };
    });
  };

  const anyOutdoor = slots.some((s) => s.room === 'outdoor');

  /* ---- what the form currently adds up to ---- */
  const draft: BookingDraft = useMemo(() => {
    const chosen: Item[] = [...catalogue.addons, ...catalogue.edits]
      .filter((it) => items[it.id]?.on)
      .map((it) => {
        const st = items[it.id];
        return {
          kind: it.kind,
          id: it.id,
          name: it.name,
          unit: it.unit,
          price: Math.max(0, +st.price || 0),
          qty: Math.max(1, Math.round(+st.qty || 1)),
        };
      });

    const parsedSessions: BookingSession[] = slots.map((sl) => {
      const list = servicesFor(sl.room);
      const svc = list.find((x) => x.id === sl.svcId) ?? list[0];
      return {
        id: sl.id,
        room: sl.room,
        svcId: svc?.id ?? '',
        svcName: svc?.name ?? '',
        rate: Math.max(0, parseFloat(sl.rate) || 0),
        unit: svc?.unit ?? 'hour',
        date: sl.date,
        start: sl.start ?? 0,
        end: sl.end ?? 0,
      };
    });

    const primary = parsedSessions[0];
    const keptFullDisc =
      editing && editing.svcId === primary.svcId ? editing.fullDisc : fpFor(S, primary.svcId);

    return {
      name: name.trim(),
      mobile: mobile.replace(/\D/g, ''),
      email: email.trim(),
      room: primary.room,
      svcId: primary.svcId,
      svcName: primary.svcName,
      rate: primary.rate,
      unit: primary.unit,
      date: primary.date,
      start: primary.start,
      end: primary.end,
      sessions: parsedSessions,
      items: chosen,
      travel: anyOutdoor ? Math.max(0, parseFloat(travel) || 0) : 0,
      discType: dtype,
      discVal: Math.max(0, parseFloat(dval) || 0),
      gst,
      fullDisc: keptFullDisc,
      promo: editing?.promo ?? null,
      data: editing?.data ?? null,
      dataShared: editing?.dataShared ?? null,
      rejected: editing?.rejected ?? false,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogue, items, name, mobile, email, slots, anyOutdoor, travel, dtype, dval, gst, editing, S]);

  const c = useMemo(
    () =>
      calc({
        ...draft,
        start: slots[0]?.start ?? null,
        sessions: draft.sessions?.map((s, idx) => ({
          ...s,
          start: slots[idx]?.start ?? 0,
          end: slots[idx]?.start != null ? (slots[idx]?.end ?? 0) : 0,
        })),
      }),
    [draft, slots],
  );
  const payUpi = gst ? S.upi1 : S.upi0;

  const primarySlot = slots[0];
  const allHtml = renderAllView(
    others,
    primarySlot.room,
    primarySlot.date,
    primarySlot.start,
    primarySlot.end,
    exId,
    siblingWindows(0),
  );

  /* ---- saving ---- */
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    let mob = mobile.replace(/\D/g, '');
    if (mob.length === 12 && mob.startsWith('91')) mob = mob.slice(2);

    let timeErr = '';
    for (let i = 0; i < slots.length; i++) {
      const sl = slots[i];
      if (!sl.date) { timeErr = 'Choose a date for every slot.'; break; }
      if (sl.start == null || sl.end == null) {
        timeErr = slots.length > 1 ? `Choose a start and end time for Slot ${i + 1}.` : 'Choose a start and end time.';
        break;
      }
      if (!isFree(others, sl.room, sl.date, sl.start, sl.end, exId, siblingWindows(i))) {
        timeErr =
          slots.length > 1
            ? `Slot ${i + 1} overlaps another booking or another slot in this studio.`
            : 'This time overlaps another booking in this studio.';
        break;
      }
    }

    const rateErr = slots.some((sl) => sl.rate === '') ? 'Enter the studio price for every slot.' : '';
    const dateErr = slots.some((sl) => !sl.date) ? 'Choose a date.' : '';

    const next = {
      name: name.trim() ? '' : "Enter the client's name.",
      mobile: /^\d{10}$/.test(mob) ? '' : 'Enter a 10-digit mobile number.',
      date: dateErr,
      time: timeErr,
      rate: rateErr,
      disc:
        dtype === 'pct' && draft.discVal > 100
          ? 'A percent discount can be at most 100%.'
          : dtype === 'amt' && draft.discVal > c.sub
            ? 'The discount is more than the total price.'
            : '',
      gst: gst && !S.upi1 ? 'A GST UPI ID has not been set up yet. Ask a super admin to add it in Settings.' : '',
    };
    setErrors(next);
    const bad = (Object.keys(next) as (keyof typeof next)[]).find((k) => next[k]);
    if (bad) {
      document.getElementById('e-' + bad)?.scrollIntoView({ block: 'center' });
      return;
    }

    setSaving(true);
    try {
      const payload = { ...draft, mobile: mob, option: option || null, status };
      if (editing) {
        const { booking } = await api.saveBooking(editing.id, payload);
        setDone({ booking, edited: true });
        onSaved(booking, true);
      } else {
        const { booking } = await api.createBooking(payload);
        setDone({ booking, edited: false });
        onSaved(booking, false);
        // Start a clean form for the next booking.
        setName(''); setMobile(''); setEmail('');
        setClientQuery(''); setPickedMobile(null); setClientOpen(false);
        setSlots([makeSlot(S, 'aura', addDays(today, 1), 's1')]);
        setItems({}); setTravel(''); setDval(''); setGst(false);
      }
      setCopied('Copy message');
      setTimeout(() => doneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save.';
      setErrors((p) => ({ ...p, time: msg }));
    } finally {
      setSaving(false);
    }
  }

  const itemRow = (
    it: { id: string; name: string; price: number; unit: string; kind: 'addon' | 'edit' },
  ) => {
    const st = itemState(it.id, it.unit);
    const u = it.unit || 'item';
    const qty = Math.max(1, Math.round(+st.qty || 1));
    const price = Math.max(0, +st.price || 0);
    return (
      <div className={`item${st.on ? ' on' : ''}`} key={it.id}>
        <label className="chk">
          <input
            type="checkbox"
            checked={st.on}
            onChange={(e) =>
              setItem(it.id, { on: e.target.checked, price: items[it.id]?.price ?? it.price }, it.price, u)
            }
          />
          <span>
            <b>{it.name}</b>
            <small>{!it.price ? 'No charge' : inr(it.price) + (u === 'minute' ? ' per minute' : u === 'reel' ? ' per reel' : '')}</small>
          </span>
        </label>
        {st.on && (
          <div className="ctl">
            <label>
              {u === 'minute' ? 'Minutes' : u === 'reel' ? 'Reels' : 'Quantity'}
              <input
                type="number" className="qty" min="1" step="1" inputMode="numeric"
                value={st.qty}
                onChange={(e) => setItem(it.id, { qty: e.target.value }, it.price, u)}
              />
            </label>
            <label>
              ₹ per {unitWord(u)}
              <input
                type="number" className="pr" min="0" step="1" inputMode="decimal"
                value={st.price}
                onChange={(e) => setItem(it.id, { price: e.target.value }, it.price, u)}
              />
            </label>
            <span className="lt">{money0(r2(qty * price))}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <section>
      {editing && (
        <div className="editbar" role="status">
          <span>Editing booking <b>{editing.id}</b>. Change anything or add another slot, then press Save changes.</span>
          <button type="button" className="btn ghost sm" onClick={onCancelEdit}>Cancel editing</button>
        </div>
      )}

      {done && (
        <div className="done" ref={doneRef} aria-live="polite">
          <h2>
            {done.edited
              ? `Booking ${done.booking.id} updated.`
              : `Booking ${done.booking.id} saved. The slot is on hold.`}
          </h2>
          <p className="hint">
            {done.booking.name} ·{' '}
            {bookingSessions(done.booking)
              .map((s) => `${ROOMS[s.room].name} (${fD(s.date)}, ${fT(s.start)} – ${fTn(s.end)})`)
              .join(' + ')}
          </p>
          {!done.edited && <div className="msg" aria-label="WhatsApp message">{waMsg(S, done.booking)}</div>}
          <div className="acts" style={done.edited ? { marginTop: 14 } : undefined}>
            {done.edited ? (
              <>
                <button className="btn" type="button" onClick={() => openDetail(done.booking.id)}>View booking</button>
                <a className="btn ghost" href={waLink(S, done.booking)} target="_blank" rel="noopener">
                  Send updated details on WhatsApp
                </a>
              </>
            ) : (
              <>
                <a className="btn" href={waLink(S, done.booking)} target="_blank" rel="noopener">Send on WhatsApp</a>
                <button
                  className="btn ghost" type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(waMsg(S, done.booking));
                      setCopied('Copied');
                    } catch {
                      setCopied('Copying is blocked here');
                    }
                  }}
                >
                  {copied}
                </button>
                <button className="btn ghost" type="button" onClick={() => openClientPage(done.booking.id)}>
                  Open client page
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="grid">
        <form onSubmit={submit} noValidate>
          <fieldset>
            <legend>Client</legend>
            {!editing && pastClients.length > 0 && (
              <div className="f" ref={clientBoxRef}>
                <div className="clh">
                  <label htmlFor="client-lookup">Returning client <span className="opt">(optional)</span></label>
                  {pickedMobile && (
                    <button type="button" className="linkb" style={{ minHeight: 0, padding: 0 }} onClick={clearPickedClient}>
                      Clear selection
                    </button>
                  )}
                </div>
                <div className="clwrap">
                  <svg className="clico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" />
                  </svg>
                  <input
                    id="client-lookup"
                    type="search"
                    role="combobox"
                    aria-expanded={clientOpen}
                    aria-controls="client-lookup-list"
                    aria-autocomplete="list"
                    autoComplete="off"
                    placeholder="Search past client by name or mobile…"
                    value={clientQuery}
                    onFocus={() => { setClientOpen(true); setClientHi(0); }}
                    onChange={(e) => {
                      setClientQuery(e.target.value);
                      setPickedMobile(null);
                      setClientOpen(true);
                      setClientHi(0);
                    }}
                    onKeyDown={(e) => {
                      if (!clientOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
                        setClientOpen(true);
                        return;
                      }
                      if (!filteredClients.length) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setClientHi((i) => Math.min(filteredClients.length - 1, i + 1));
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setClientHi((i) => Math.max(0, i - 1));
                      } else if (e.key === 'Enter' && clientOpen) {
                        e.preventDefault();
                        pickClient(filteredClients[clientHi] ?? filteredClients[0]);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="cltgl"
                    aria-label={clientOpen ? 'Close returning clients list' : 'Show returning clients list'}
                    onClick={() => { setClientOpen((o) => !o); setClientHi(0); }}
                  >
                    ▾
                  </button>
                  {clientOpen && (
                    <div id="client-lookup-list" className="clpop" role="listbox" aria-label="Returning clients">
                      {filteredClients.length === 0 ? (
                        <div className="clempty">No matching past clients. Enter their details below.</div>
                      ) : (
                        filteredClients.map((cl, idx) => (
                          <button
                            key={cl.mobile}
                            type="button"
                            role="option"
                            aria-selected={pickedMobile === cl.mobile}
                            className={`clopt${idx === clientHi ? ' hi' : ''}${pickedMobile === cl.mobile ? ' sel' : ''}`}
                            onMouseEnter={() => setClientHi(idx)}
                            onClick={() => pickClient(cl)}
                          >
                            <span className="cln">{cl.name}</span>
                            <span className="clm">{cl.mobile}</span>
                            <span className="clmeta">
                              {cl.email ? `${cl.email} · ` : ''}
                              {cl.count} {cl.count === 1 ? 'booking' : 'bookings'}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
            <div className="f">
              <label htmlFor="name">Client name <span className="req">*</span></label>
              <input id="name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
              <span className="err" id="e-name">{errors.name}</span>
            </div>
            <div className="two">
              <div className="f">
                <label htmlFor="mobile">Mobile number <span className="req">*</span></label>
                <input id="mobile" type="tel" inputMode="numeric" placeholder="10-digit number" autoComplete="off"
                  value={mobile} onChange={(e) => setMobile(e.target.value)} />
                <span className="err" id="e-mobile">{errors.mobile}</span>
              </div>
              <div className="f">
                <label htmlFor="email">Email ID <span className="opt">(optional)</span></label>
                <input id="email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
          </fieldset>

          <fieldset>
            <legend>Booking information</legend>

            {slots.map((sl, idx) => {
              const services = servicesFor(sl.room);
              const svc = services.find((x) => x.id === sl.svcId) ?? services[0];
              const sibs = siblingWindows(idx);
              const startOptions: { t: number; ok: boolean }[] = [];
              for (let t = 0; t < 1440; t += 30) {
                startOptions.push({ t, ok: isFree(others, sl.room, sl.date, t, t + 30, exId, sibs) });
              }
              const endOptions: number[] = [];
              if (sl.start != null) {
                for (let t = sl.start + 30; t <= sl.start + 1440; t += 30) {
                  if (!isFree(others, sl.room, sl.date, sl.start, t, exId, sibs)) break;
                  endOptions.push(t);
                }
              }
              const stripHtml = renderDayStrip(others, sl.room, sl.date, sl.start, sl.end, true, exId, sibs);

              const onStrip = (e: React.MouseEvent<HTMLDivElement>) => {
                const btn = (e.target as HTMLElement).closest('button[data-t]') as HTMLButtonElement | null;
                if (!btn || btn.classList.contains('bk')) return;
                const t = Number(btn.dataset.t);
                patchSlot(idx, (cur) => {
                  if (cur.pick === 'end' && cur.start != null && t >= cur.start && isFree(others, cur.room, cur.date, cur.start, t + 30, exId, sibs)) {
                    return { ...cur, end: t + 30, pick: 'start' };
                  }
                  return { ...cur, start: t, end: t + 30, pick: 'end' };
                });
                setErrors((p) => ({ ...p, time: '' }));
              };

              return (
                <div className={slots.length > 1 ? 'slotbox' : undefined} key={sl.id}>
                  {slots.length > 1 && (
                    <div className="sloth">
                      <strong>Slot {idx + 1} · {ROOMS[sl.room].name}</strong>
                      <button type="button" className="mini" style={{ margin: 0 }} onClick={() => removeSlot(idx)}>
                        Remove slot
                      </button>
                    </div>
                  )}

                  <div className="f">
                    <span className="lab">Studio room <span className="req">*</span></span>
                    <div className="seg">
                      {(['aura', 'void', 'outdoor'] as Room[]).map((r) => (
                        <button key={r} type="button" data-r={r} aria-pressed={sl.room === r} onClick={() => changeSlotRoom(idx, r)}>
                          {ROOMS[r].name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="f">
                    <label htmlFor={`service-${sl.id}`}>Service <span className="req">*</span></label>
                    <select id={`service-${sl.id}`} value={svc?.id ?? ''} onChange={(e) => changeSlotSvc(idx, e.target.value)}>
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} · {inr(s.price)}{s.unit === 'hour' ? '/hr' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="f">
                    <span className="lab">Date <span className="req">*</span></span>
                    <DateButton value={sl.date} min={null} onPick={(d) => changeSlotDate(idx, d)} />
                  </div>

                  <div className="two">
                    <div className="f">
                      <label htmlFor={`start-${sl.id}`}>Start time <span className="req">*</span></label>
                      <select id={`start-${sl.id}`} value={sl.start ?? ''} onChange={(e) => {
                        const v = e.target.value;
                        patchSlot(idx, (cur) =>
                          v === ''
                            ? { ...cur, start: null, end: null, pick: 'end' }
                            : { ...cur, start: +v, end: +v + 30, pick: 'end' },
                        );
                        setErrors((p) => ({ ...p, time: '' }));
                      }}>
                        <option value="">Choose</option>
                        {startOptions.map((o) => (
                          <option key={o.t} value={o.t} disabled={!o.ok}>
                            {fT(o.t)}{o.ok ? '' : ' (booked)'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="f">
                      <label htmlFor={`end-${sl.id}`}>End time <span className="req">*</span></label>
                      <select id={`end-${sl.id}`} value={sl.end ?? ''} onChange={(e) => {
                        const v = e.target.value;
                        patchSlot(idx, (cur) => (v !== '' ? { ...cur, end: +v, pick: 'start' } : { ...cur, pick: 'start' }));
                      }}>
                        <option value="">Choose</option>
                        {endOptions.map((t) => <option key={t} value={t}>{fTn(t)}</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="dvh">
                    <span className="lab">Day view · {ROOMS[sl.room].name}</span>
                    <span className="opt">
                      {sl.start != null && sl.end != null ? `${fT(sl.start)} to ${fTn(sl.end)} · ${fH(sl.end - sl.start)}` : ''}
                    </span>
                  </div>
                  <div onClick={onStrip} dangerouslySetInnerHTML={{ __html: stripHtml }} />
                  <div className="key">
                    <span><i />Free</span><span><i className="k2" />Already booked</span><span><i className="k3" />This slot</span>
                  </div>
                  <p className="hint">
                    {sl.room === 'outdoor'
                      ? "Outdoor shoots don't use a studio room, so they never block Aura or Void. Pick the shoot time."
                      : 'Tap a free half-hour to set the start, then tap a later one to set the end. For a booking past midnight, pick the end time from the list.'}
                  </p>
                </div>
              );
            })}

            <span className="err" id="e-date">{errors.date}</span>
            <span className="err" id="e-time">{errors.time}</span>

            <div style={{ marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={addAnotherSlot}>
                + Add another studio / slot
              </button>
              <span className="hint" style={{ marginLeft: 10 }}>
                Combine Aura, Void or another day under this same booking and bill.
              </span>
            </div>

            <div className="allv" dangerouslySetInnerHTML={{ __html: allHtml }} />
          </fieldset>

          <fieldset>
            <legend>Add-ons</legend>
            <p className="hint" style={{ margin: '-6px 0 12px' }}>
              Tick what the client wants. Quantity and price can be changed for this booking.
            </p>
            <div className="items">{catalogue.addons.map(itemRow)}</div>
          </fieldset>

          <fieldset>
            <legend>Editing</legend>
            <div className="items">{catalogue.edits.map(itemRow)}</div>
          </fieldset>

          {anyOutdoor && (
            <fieldset>
              <legend>Travel cost</legend>
              <div className="f">
                <label htmlFor="travel">Travel cost for this outdoor shoot (₹)</label>
                <input id="travel" type="number" min="0" step="1" inputMode="decimal" placeholder="0"
                  value={travel} onChange={(e) => setTravel(e.target.value)} />
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend>Price</legend>
            <div className="pb">
              {slots.map((sl, idx) => {
                const services = servicesFor(sl.room);
                const svc = services.find((x) => x.id === sl.svcId) ?? services[0];
                const mins = sl.start != null && sl.end != null ? sl.end - sl.start : 0;
                const slotAmt = r2(svc?.unit === 'fixed' ? (parseFloat(sl.rate) || 0) : ((parseFloat(sl.rate) || 0) * mins) / 60);
                return (
                  <div className="pr" key={sl.id}>
                    <div>
                      <b style={{ fontWeight: 500 }}>
                        {slots.length > 1 ? `Slot ${idx + 1}: ` : ''}{svc?.name}
                      </b>
                      <small>
                        Price list: {inr(svc?.price ?? 0)}{svc?.unit === 'hour' ? ' per hour' : ', fixed'}
                        {sl.room === 'outdoor' ? '' : ' in ' + ROOMS[sl.room].name}. You can change it for this booking.
                      </small>
                    </div>
                    <div className="rin">
                      <label htmlFor={`rate-${sl.id}`} className="vh">Studio price</label>
                      ₹<input id={`rate-${sl.id}`} type="number" min="0" step="1" inputMode="decimal"
                        value={sl.rate}
                        onChange={(e) => patchSlot(idx, (cur) => ({ ...cur, rate: e.target.value }))} />
                      <span>{svc?.unit === 'fixed' ? 'fixed price' : `per hour × ${sl.start != null ? fH(mins) : '0 hours'}`}</span>
                    </div>
                    <span className="am">{inr(slotAmt)}</span>
                  </div>
                );
              })}
              <div className="pr"><div>Add-ons</div><div /><span className="am">{inr(c.add)}</span></div>
              <div className="pr"><div>Editing</div><div /><span className="am">{inr(c.ed)}</span></div>
              {anyOutdoor && (
                <div className="pr"><div>Travel cost</div><div /><span className="am">{inr(c.tr)}</span></div>
              )}
              <div className="pr tot"><div>Total price</div><div /><span className="am">{inr(c.sub)}</span></div>
            </div>
            <span className="err" id="e-rate">{errors.rate}</span>

            <div className="f" style={{ marginTop: 12 }}>
              <span className="lab">Discount <span className="opt">(optional)</span></span>
              <div className="disc">
                <div className="seg">
                  <button type="button" aria-pressed={dtype === 'pct'} onClick={() => setDtype('pct')}>Percent %</button>
                  <button type="button" aria-pressed={dtype === 'amt'} onClick={() => setDtype('amt')}>Amount ₹</button>
                </div>
                <input type="number" min="0" step="any" inputMode="decimal" placeholder="0" aria-label="Discount value"
                  value={dval} onChange={(e) => setDval(e.target.value)} />
              </div>
              <span className="err" id="e-disc">{errors.disc}</span>
            </div>

            <div className="f">
              <span className="lab">GST</span>
              <div className="seg">
                <button type="button" aria-pressed={!gst} onClick={() => setGst(false)}>Without GST</button>
                <button type="button" aria-pressed={gst} onClick={() => setGst(true)}>With GST (+18%)</button>
              </div>
              <span className="err" id="e-gst">{errors.gst}</span>
            </div>
          </fieldset>

          {editing && (
            <fieldset>
              <legend>Payment option and status</legend>
              <div className="two">
                <div className="f">
                  <label htmlFor="popt">Payment option</label>
                  <select id="popt" value={option} onChange={(e) => setOption(e.target.value as typeof option)}>
                    <option value="">Not chosen yet</option>
                    <option value="half">Half payment</option>
                    <option value="full">Full payment</option>
                  </select>
                </div>
                <div className="f">
                  <label htmlFor="pst">Booking status</label>
                  <select id="pst" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                    <option value="active">Active</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
              <p className="hint">Payments received are added and verified from the booking&apos;s details in All bookings.</p>
            </fieldset>
          )}

          <button className="btn wide" type="submit" disabled={saving}>
            {saving ? <><span className="spin" /> Saving…</> : editing ? 'Save changes' : 'Save and create payment link'}
          </button>
        </form>

        <aside className="slip" aria-live="polite">
          <h2>{editing ? 'Updated summary' : 'Booking summary'}</h2>
          <p className="hint">{editing ? editing.id + ' · ' : ''}Updates as you fill the form.</p>
          <dl className="dl det">
            <dt>Client</dt><dd>{name.trim() || <span className="opt">—</span>}</dd>
            <dt>Mobile</dt><dd>{mobile.trim() || <span className="opt">—</span>}</dd>
            {email.trim() && <><dt>Email</dt><dd>{email.trim()}</dd></>}
            {slots.length > 1 ? (
              <>
                <dt>Slots ({slots.length})</dt>
                <dd>
                  {slots.map((sl, idx) => (
                    <div key={sl.id} style={idx > 0 ? { marginTop: 6 } : undefined}>
                      <span className={`rm ${rc(sl.room)}`}>{ROOMS[sl.room].name}</span>
                      <div className="hint">
                        {sl.date ? fDs(sl.date) : '—'} · {sl.start != null && sl.end != null ? `${fT(sl.start)} – ${fTn(sl.end)}` : '—'}
                      </div>
                    </div>
                  ))}
                </dd>
              </>
            ) : (
              <>
                <dt>Studio</dt><dd><span className={`rm ${rc(primarySlot.room)}`}>{ROOMS[primarySlot.room].name}</span></dd>
                <dt>Date</dt><dd>{primarySlot.date ? fD(primarySlot.date) : '—'}</dd>
                <dt>Time</dt><dd>{primarySlot.start != null && primarySlot.end != null ? `${fT(primarySlot.start)} – ${fTn(primarySlot.end)}` : '—'}</dd>
              </>
            )}
          </dl>
          <div className="money" dangerouslySetInnerHTML={{ __html: renderLines(draft, c) }} />
          <div className="pays">
            <div><small>Full payment{c.off ? `, ${inr(c.off)} off` : ''}</small><b>{inr(c.full)}</b></div>
            <div><small>Half payment now</small><b>{inr(c.half)}</b></div>
          </div>
          <p className="hint" style={{ marginTop: 14 }}>
            Paid to <strong>{payUpi || '—'}</strong> ({gst ? 'with' : 'without'} GST)
          </p>
          {gst && !S.upi1 && (
            <p className="warn">A GST UPI ID has not been set up yet. A super admin can add it in Settings.</p>
          )}
        </aside>
      </div>
    </section>
  );
}
