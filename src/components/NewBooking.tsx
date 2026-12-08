'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import DateButton from './DateButton';
import { addDays, fD, fH, fT, fTn, inr, r2, ROOMS, rc, todayStr } from '@/lib/format';
import { calc, fpFor, isFree, money0, svcList, unitWord } from '@/lib/money';
import { renderAllView, renderDayStrip, renderLines } from '@/lib/render';
import { waLink, waMsg } from '@/lib/wa';
import * as api from '@/lib/client';
import type { Booking, BookingDraft, Item, Room, Settings } from '@/lib/types';

type ItemState = { on: boolean; qty: number | string; price: number | string };

type PastClient = {
  name: string;
  mobile: string;
  email: string;
  count: number;
  lastAt: number;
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

export default function NewBooking({
  settings: S, bookings, editing, presetDate, onSaved, onCancelEdit, openClientPage, openDetail,
}: Props) {
  const today = todayStr();

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [room, setRoom] = useState<Room>('aura');
  const [svcId, setSvcId] = useState('');
  const [rate, setRate] = useState('');
  const [date, setDate] = useState(addDays(today, 1));
  const [start, setStart] = useState<number | null>(null);
  const [end, setEnd] = useState<number | null>(null);
  const [pick, setPick] = useState<'start' | 'end'>('start');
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

  /* The service list for this room, plus the one saved on a booking being
     edited if it has since been removed from the price list. */
  const services = useMemo(() => {
    const list = svcList(S, room);
    if (editing && editing.room === room && !list.some((s) => s.id === editing.svcId)) {
      return [{ id: editing.svcId, name: editing.svcName, price: editing.rate, unit: editing.unit as 'hour' | 'fixed' }, ...list];
    }
    return list;
  }, [S, room, editing]);

  const svc = services.find((s) => s.id === svcId) ?? services[0];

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
      setRoom(editing.room);
      setSvcId(editing.svcId);
      setRate(String(editing.rate));
      setDate(editing.date);
      setStart(editing.start);
      setEnd(editing.end);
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
      setRoom('aura'); setDate(presetDate || addDays(today, 1));
      setStart(null); setEnd(null); setPick('start');
      setItems({}); setTravel(''); setDtype('pct'); setDval(''); setGst(false);
      setOption(''); setStatus('active'); setErrors(blankErrors);
      setClientQuery(''); setPickedMobile(null); setClientOpen(false);
      const first = svcList(S, 'aura')[0];
      setSvcId(first?.id ?? '');
      setRate(String(first?.price ?? ''));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, presetDate]);

  /* Changing the room re-picks the service and its listed price. */
  const changeRoom = (r: Room) => {
    setRoom(r);
    const list = svcList(S, r);
    const keep = list.find((s) => s.id === svcId);
    const next = keep ?? list[0];
    setSvcId(next.id);
    setRate(String(next.price));
    setStart(null); setEnd(null); setPick('start');
  };

  const changeSvc = (id: string) => {
    setSvcId(id);
    const s = services.find((x) => x.id === id);
    if (s) setRate(String(s.price));
  };

  const itemState = (id: string, unit: string): ItemState =>
    items[id] ?? { on: false, qty: unit === 'minute' ? 60 : 1, price: 0 };

  const setItem = (id: string, patch: Partial<ItemState>, fallbackPrice: number, unit: string) => {
    setItems((prev) => {
      const cur = prev[id] ?? { on: false, qty: unit === 'minute' ? 60 : 1, price: fallbackPrice };
      return { ...prev, [id]: { ...cur, ...patch } };
    });
  };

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

    const keptFullDisc =
      editing && editing.svcId === (svc?.id ?? '') ? editing.fullDisc : fpFor(S, svc?.id ?? '');

    return {
      name: name.trim(),
      mobile: mobile.replace(/\D/g, ''),
      email: email.trim(),
      room,
      svcId: svc?.id ?? '',
      svcName: svc?.name ?? '',
      rate: Math.max(0, parseFloat(rate) || 0),
      unit: svc?.unit ?? 'hour',
      date,
      start: start ?? 0,
      end: end ?? 0,
      items: chosen,
      travel: room === 'outdoor' ? Math.max(0, parseFloat(travel) || 0) : 0,
      discType: dtype,
      discVal: Math.max(0, parseFloat(dval) || 0),
      gst,
      fullDisc: keptFullDisc,
      promo: editing?.promo ?? null,
      data: editing?.data ?? null,
      dataShared: editing?.dataShared ?? null,
      rejected: editing?.rejected ?? false,
    };
  }, [catalogue, items, name, mobile, email, room, svc, rate, date, start, end, travel, dtype, dval, gst, editing, S]);

  const c = useMemo(() => calc({ ...draft, start }), [draft, start]);
  const payUpi = gst ? S.upi1 : S.upi0;

  /* ---- time pickers ---- */
  const others = useMemo(() => bookings, [bookings]);
  const exId = editing?.id ?? null;

  useEffect(() => {
    // Drop a selection that a change of room or date has made impossible.
    if (start != null && end != null && !isFree(others, room, date, start, end, exId)) {
      setStart(null); setEnd(null); setPick('start');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, date]);

  const startOptions = useMemo(() => {
    const out: { t: number; ok: boolean }[] = [];
    for (let t = 0; t < 1440; t += 30) out.push({ t, ok: isFree(others, room, date, t, t + 30, exId) });
    return out;
  }, [others, room, date, exId]);

  const endOptions = useMemo(() => {
    if (start == null) return [];
    const out: number[] = [];
    for (let t = start + 30; t <= start + 1440; t += 30) {
      if (!isFree(others, room, date, start, t, exId)) break;
      out.push(t);
    }
    return out;
  }, [others, room, date, start, exId]);

  const stripHtml = renderDayStrip(others, room, date, start, end, true, exId);
  const allHtml = renderAllView(others, room, date, start, end, exId);

  const onStrip = (e: React.MouseEvent<HTMLDivElement>) => {
    const btn = (e.target as HTMLElement).closest('button[data-t]') as HTMLButtonElement | null;
    if (!btn || btn.classList.contains('bk')) return;
    const t = Number(btn.dataset.t);
    if (pick === 'end' && start != null && t >= start && isFree(others, room, date, start, t + 30, exId)) {
      setEnd(t + 30);
      setPick('start');
    } else {
      setStart(t);
      setEnd(t + 30);
      setPick('end');
    }
    setErrors((p) => ({ ...p, time: '' }));
  };

  /* ---- saving ---- */
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    let mob = mobile.replace(/\D/g, '');
    if (mob.length === 12 && mob.startsWith('91')) mob = mob.slice(2);

    const next = {
      name: name.trim() ? '' : "Enter the client's name.",
      mobile: /^\d{10}$/.test(mob) ? '' : 'Enter a 10-digit mobile number.',
      date: date ? '' : 'Choose a date.',
      time:
        start == null || end == null
          ? 'Choose a start and end time.'
          : isFree(others, room, date, start, end, exId)
            ? ''
            : 'This time overlaps another booking in this studio.',
      rate: rate === '' ? 'Enter the studio price.' : '',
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
        setItems({}); setTravel(''); setDval(''); setGst(false);
        setStart(null); setEnd(null); setPick('start');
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
          <span>Editing booking <b>{editing.id}</b>. Change anything, then press Save changes.</span>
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
            {done.booking.name} · {ROOMS[done.booking.room].name} · {fD(done.booking.date)},{' '}
            {fT(done.booking.start)} – {fTn(done.booking.end)}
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
            <div className="f">
              <span className="lab">Studio room <span className="req">*</span></span>
              <div className="seg">
                {(['aura', 'void', 'outdoor'] as Room[]).map((r) => (
                  <button key={r} type="button" data-r={r} aria-pressed={room === r} onClick={() => changeRoom(r)}>
                    {ROOMS[r].name}
                  </button>
                ))}
              </div>
            </div>

            <div className="f">
              <label htmlFor="service">Service <span className="req">*</span></label>
              <select id="service" value={svc?.id ?? ''} onChange={(e) => changeSvc(e.target.value)}>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {inr(s.price)}{s.unit === 'hour' ? '/hr' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="f">
              <span className="lab">Date <span className="req">*</span></span>
              <DateButton value={date} min={null} onPick={(d) => {
                setDate(d); setStart(null); setEnd(null); setPick('start');
                setErrors((p) => ({ ...p, date: '' }));
              }} />
              <span className="err" id="e-date">{errors.date}</span>
            </div>

            <div className="two">
              <div className="f">
                <label htmlFor="start">Start time <span className="req">*</span></label>
                <select id="start" value={start ?? ''} onChange={(e) => {
                  const v = e.target.value;
                  if (v === '') { setStart(null); setEnd(null); }
                  else { setStart(+v); setEnd(+v + 30); }
                  setPick('end');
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
                <label htmlFor="end">End time <span className="req">*</span></label>
                <select id="end" value={end ?? ''} onChange={(e) => {
                  if (e.target.value !== '') setEnd(+e.target.value);
                  setPick('start');
                }}>
                  <option value="">Choose</option>
                  {endOptions.map((t) => <option key={t} value={t}>{fTn(t)}</option>)}
                </select>
              </div>
            </div>

            <div className="dvh">
              <span className="lab">Day view · {ROOMS[room].name}</span>
              <span className="opt">
                {start != null && end != null ? `${fT(start)} to ${fTn(end)} · ${fH(end - start)}` : ''}
              </span>
            </div>
            <div onClick={onStrip} dangerouslySetInnerHTML={{ __html: stripHtml }} />
            <div className="key">
              <span><i />Free</span><span><i className="k2" />Already booked</span><span><i className="k3" />This booking</span>
            </div>
            <p className="hint">
              {room === 'outdoor'
                ? "Outdoor shoots don't use a studio room, so they never block Aura or Void. Pick the shoot time."
                : 'Tap a free half-hour to set the start, then tap a later one to set the end. For a booking past midnight, pick the end time from the list.'}
            </p>
            <span className="err" id="e-time">{errors.time}</span>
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

          {room === 'outdoor' && (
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
              <div className="pr">
                <div>
                  <b style={{ fontWeight: 500 }}>{svc?.name}</b>
                  <small>
                    Price list: {inr(svc?.price ?? 0)}{svc?.unit === 'hour' ? ' per hour' : ', fixed'}
                    {room === 'outdoor' ? '' : ' in ' + ROOMS[room].name}. You can change it for this booking.
                  </small>
                </div>
                <div className="rin">
                  <label htmlFor="rate" className="vh">Studio price</label>
                  ₹<input id="rate" type="number" min="0" step="1" inputMode="decimal"
                    value={rate} onChange={(e) => setRate(e.target.value)} />
                  <span>{svc?.unit === 'fixed' ? 'fixed price' : `per hour × ${start != null ? fH(c.mins) : '0 hours'}`}</span>
                </div>
                <span className="am">{inr(c.svc)}</span>
              </div>
              <div className="pr"><div>Add-ons</div><div /><span className="am">{inr(c.add)}</span></div>
              <div className="pr"><div>Editing</div><div /><span className="am">{inr(c.ed)}</span></div>
              {room === 'outdoor' && (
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
            <dt>Studio</dt><dd><span className={`rm ${rc(room)}`}>{ROOMS[room].name}</span></dd>
            <dt>Date</dt><dd>{date ? fD(date) : '—'}</dd>
            <dt>Time</dt><dd>{start != null && end != null ? `${fT(start)} – ${fTn(end)}` : '—'}</dd>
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
