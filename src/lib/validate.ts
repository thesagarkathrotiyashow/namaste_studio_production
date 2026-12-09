/* Checks everything that arrives from a browser. The server never trusts a
   price, a discount or a full-payment offer sent by the client: it rebuilds
   them from the saved price list. */

import { dayNum } from './format';
import { bookingSessions, fpFor, svcList } from './money';
import type { Booking, BookingDraft, BookingSession, DiscType, Item, Room, Settings, Unit } from './types';

const ROOMS: Room[] = ['aura', 'void', 'outdoor'];
const num = (v: unknown, d = 0) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : d;
};
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export type SessionInput = {
  id?: unknown;
  room?: unknown;
  svcId?: unknown;
  rate?: unknown;
  date?: unknown;
  start?: unknown;
  end?: unknown;
};

export type DraftInput = {
  name?: unknown; mobile?: unknown; email?: unknown; room?: unknown; svcId?: unknown;
  rate?: unknown; date?: unknown; start?: unknown; end?: unknown; sessions?: unknown;
  items?: unknown; travel?: unknown; discType?: unknown; discVal?: unknown; gst?: unknown;
};

export type Parsed = { ok: true; draft: BookingDraft } | { ok: false; error: string };

/** Keeps only items that are on the saved price list, or were already on the
    booking being edited (so an old add-on keeps working after a rename). */
function parseItems(input: unknown, S: Settings, existing: Booking | null): Item[] {
  if (!Array.isArray(input)) return [];
  const known = new Map<string, { name: string; unit: Unit; kind: 'addon' | 'edit' }>();
  for (const a of S.addons) known.set(a.id, { name: a.name, unit: 'item', kind: 'addon' });
  for (const e of S.editing) known.set(e.id, { name: e.name, unit: e.unit, kind: 'edit' });
  for (const i of existing?.items ?? []) known.set(i.id, { name: i.name, unit: i.unit, kind: i.kind });

  const out: Item[] = [];
  const seen = new Set<string>();
  for (const raw of input as Record<string, unknown>[]) {
    const id = str(raw.id);
    const ref = known.get(id);
    if (!ref || seen.has(id)) continue;
    seen.add(id);
    out.push({
      kind: ref.kind,
      id,
      name: ref.name,
      unit: ref.unit,
      // Price and quantity may be changed for one booking, which the studio does often.
      price: Math.max(0, num(raw.price)),
      qty: Math.max(1, Math.round(num(raw.qty, 1))),
    });
  }
  return out;
}

function parseSession(
  raw: SessionInput,
  index: number,
  S: Settings,
  existingSessions: BookingSession[],
): { ok: true; session: BookingSession } | { ok: false; error: string } {
  const room = ROOMS.includes(raw.room as Room) ? (raw.room as Room) : null;
  if (!room) return { ok: false, error: 'Choose a studio room.' };

  const date = str(raw.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: 'Choose a date.' };

  const start = Math.round(num(raw.start, -1));
  const end = Math.round(num(raw.end, -1));
  if (start < 0 || end <= start || start > 1410 || end > 2880) {
    return { ok: false, error: 'Choose a start and end time.' };
  }

  const svcId = str(raw.svcId);
  const listed = svcList(S, room).find((s) => s.id === svcId);
  const kept = existingSessions.find((s) => s.svcId === svcId && s.room === room) ?? null;
  if (!listed && !kept) return { ok: false, error: 'Choose a service.' };
  const svcName = listed ? listed.name : kept!.svcName;
  const unit: 'hour' | 'fixed' = listed ? listed.unit : kept!.unit;

  const rate = Math.max(0, num(raw.rate, NaN));
  if (!Number.isFinite(rate)) return { ok: false, error: 'Enter the studio price.' };

  const id = str(raw.id) || `s${index + 1}`;
  return {
    ok: true,
    session: { id, room, svcId, svcName, rate, unit, date, start, end },
  };
}

export function parseDraft(input: DraftInput, S: Settings, existing: Booking | null): Parsed {
  const name = str(input.name);
  if (!name) return { ok: false, error: "Enter the client's name." };

  let mobile = str(input.mobile).replace(/\D/g, '');
  if (mobile.length === 12 && mobile.startsWith('91')) mobile = mobile.slice(2);
  if (!/^\d{10}$/.test(mobile)) return { ok: false, error: 'Enter a 10-digit mobile number.' };

  const email = str(input.email);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'That email address looks wrong.' };

  const existingSessions = existing ? bookingSessions(existing) : [];
  const rawSessions: SessionInput[] =
    Array.isArray(input.sessions) && input.sessions.length > 0
      ? (input.sessions as SessionInput[])
      : [{ room: input.room, svcId: input.svcId, rate: input.rate, date: input.date, start: input.start, end: input.end }];

  const sessions: BookingSession[] = [];
  for (let i = 0; i < rawSessions.length; i++) {
    const res = parseSession(rawSessions[i], i, S, existingSessions);
    if (!res.ok) return res;
    sessions.push(res.session);
  }

  // Ensure two non-outdoor sessions inside the same booking never overlap each other in the same room.
  for (let i = 0; i < sessions.length; i++) {
    const a = sessions[i];
    if (a.room === 'outdoor') continue;
    const a0 = dayNum(a.date) * 1440 + a.start;
    const a1 = dayNum(a.date) * 1440 + a.end;
    for (let j = i + 1; j < sessions.length; j++) {
      const b = sessions[j];
      if (b.room !== a.room) continue;
      const b0 = dayNum(b.date) * 1440 + b.start;
      const b1 = dayNum(b.date) * 1440 + b.end;
      if (a0 < b1 && a1 > b0) {
        return { ok: false, error: 'Two slots in the same studio room cannot overlap.' };
      }
    }
  }

  const primary = sessions[0];
  const gst = Boolean(input.gst);
  if (gst && !S.upi1) return { ok: false, error: 'A GST UPI ID has not been set up yet. Ask a super admin to add it in Settings.' };

  const discType: DiscType = input.discType === 'amt' ? 'amt' : 'pct';
  const discVal = Math.max(0, num(input.discVal));
  if (discType === 'pct' && discVal > 100) return { ok: false, error: 'A percent discount can be at most 100%.' };

  const items = parseItems(input.items, S, existing);
  const travel = sessions.some((s) => s.room === 'outdoor') ? Math.max(0, num(input.travel)) : 0;

  // The full-payment offer is frozen when the booking is made, and kept while
  // the primary service stays the same, so an old booking is never silently re-priced.
  const fullDisc =
    existing && existing.svcId === primary.svcId && existing.fullDisc !== undefined
      ? existing.fullDisc
      : fpFor(S, primary.svcId);

  const draft: BookingDraft = {
    name,
    mobile,
    email,
    room: primary.room,
    svcId: primary.svcId,
    svcName: primary.svcName,
    rate: primary.rate,
    unit: primary.unit,
    date: primary.date,
    start: primary.start,
    end: primary.end,
    sessions,
    items,
    travel,
    discType,
    discVal,
    gst,
    fullDisc,
    promo: existing?.promo ?? null,
    data: existing?.data ?? null,
    dataShared: existing?.dataShared ?? null,
    rejected: existing?.rejected ?? false,
  };

  const amountCheck = discType === 'amt' ? discVal : 0;
  if (amountCheck > 0) {
    // Guard against a discount larger than the order, which would make a negative total.
    const svcSum = sessions.reduce(
      (sum, s) => sum + (s.unit === 'fixed' ? s.rate : (s.rate * (s.end - s.start)) / 60),
      0,
    );
    const subtotal = svcSum + items.reduce((s, i) => s + i.price * i.qty, 0) + travel;
    if (discVal > subtotal) return { ok: false, error: 'The discount is more than the total price.' };
  }

  return { ok: true, draft };
}
