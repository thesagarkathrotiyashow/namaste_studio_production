/* The order summary, day strips, table, calendar and day schedule.
   These build HTML strings, exactly as the preview did, and the React
   components drop them in and listen for clicks on the data- attributes.
   Every value that comes from a person goes through esc(). */

import {
  addDays, esc, fD, fDs, fH, fT, fTn, inr, pad, r2, ROOMS, rc,
} from './format';
import {
  ACCT, balance, bookingSessions, byAcct, calc, collected, confirmed, due, hrsOf, isFree, itemLabel,
  money0, occupied, onDay, pays, sessionOnDay, sortedBookings, stKey, stText, tdsHeld, uPays,
  type Calc, type SlotWindow,
} from './money';
import { waBalLink, waLink } from './wa';
import type { Booking, Priceable, Room, Settings } from './types';

/** A screenshot we can actually show. Empty once the admin has deleted it. */
export const shotOk = (s: string | null | undefined) =>
  typeof s === 'string' && /^https:\/\//.test(s) ? s : '';

/* ---------- order lines ---------- */

export function renderLines(b: Priceable, c: Calc): string {
  let h = '';
  if (b.sessions && b.sessions.length > 1) {
    for (const s of b.sessions) {
      const mins = Math.max(0, s.end - s.start);
      const amt = r2(s.unit === 'fixed' ? s.rate : (s.rate * mins) / 60);
      h += `<dt>${esc(s.svcName || 'Service')} · ${esc(ROOMS[s.room].name)}<small>${esc(fDs(s.date))}, ${fT(s.start)} – ${fTn(s.end)} · ${
        s.unit === 'fixed' ? 'Fixed price' : `${inr(s.rate)}/hr × ${fH(mins)}`
      }</small></dt><dd>${inr(amt)}</dd>`;
    }
  } else {
    h = `<dt>${esc(b.svcName || 'Service')}<small>${
      b.unit === 'fixed' ? 'Fixed price' : `${inr(b.rate)} per hour × ${fH(c.mins)}`
    }</small></dt><dd>${inr(c.svc)}</dd>`;
  }

  for (const i of b.items) {
    h += `<dt>${esc(i.name)}<small>${
      !i.price
        ? `${i.qty > 1 ? i.qty + ' × ' : ''}No charge`
        : i.unit === 'minute'
          ? `${i.qty} min × ${inr(i.price)}`
          : `${i.qty} × ${inr(i.price)}`
    }</small></dt><dd>${money0(r2(i.price * i.qty))}</dd>`;
  }
  if (c.tr) h += `<dt>Travel cost</dt><dd>${inr(c.tr)}</dd>`;
  h += `<dt class="s">Total price</dt><dd class="s">${inr(c.sub)}</dd>`;
  if (c.disc) h += `<dt>Discount${b.discType === 'pct' ? ` (${b.discVal}%)` : ''}</dt><dd>−${inr(c.disc)}</dd>`;
  if (c.promo && b.promo) {
    h += `<dt>Promo code ${esc(b.promo.code)}${b.promo.type === 'pct' ? ` (${b.promo.value}%)` : ''}</dt><dd>−${inr(c.promo)}</dd>`;
  }
  if (b.gst) h += `<dt>GST 18%</dt><dd>${inr(c.gst)}</dd>`;
  return `<dl class="dl lines">${h}<dt class="t">Final total</dt><dd class="t">${inr(c.total)}</dd></dl>`;
}

/* ---------- the 24-hour strip for one room ---------- */

export function renderDayStrip(
  list: Booking[], R: Room, d: string, s: number | null, e: number | null,
  click: boolean, ex?: string | null, extraSessions?: SlotWindow[],
): string {
  const row = (h0: number, lab: string) => {
    let cells = '';
    for (let i = 0; i < 24; i++) {
      const t = h0 + i * 30;
      const booked = click
        ? !isFree(list, R, d, t, t + 30, ex, extraSessions)
        : occupied(list, R, d, t, t + 30, ex, extraSessions);
      const on = s != null && e != null && t >= s && t < e;
      cells += click
        ? `<button type="button" data-t="${t}" class="${booked ? 'bk' : on ? 'sel' : ''}" aria-label="${fT(t)}${
            booked ? ', booked' : on ? ', selected' : ''
          }"${booked ? ' aria-disabled="true"' : ''}></button>`
        : `<i class="${booked ? 'bk' : ''}" title="${fT(t)}"></i>`;
    }
    const ticks = [12, 2, 4, 6, 8, 10]
      .map((n, i) => `<span style="grid-column:${i * 4 + 1}">${n}</span>`)
      .join('');
    return `<div class="dv-row"><span class="dv-l">${lab}</span><div class="cells">${cells}</div></div><div class="dv-row"><span></span><div class="ticks">${ticks}</div></div>`;
  };
  return `<div class="strip ${rc(R)}">${row(0, 'AM')}${row(720, 'PM')}</div>`;
}

/* ---------- all three rooms on one day, on the booking form ---------- */

export function renderAllView(
  list: Booking[], room: Room, d: string, start: number | null, end: number | null, ex?: string | null, extraSessions?: SlotWindow[],
): string {
  if (!d) {
    return '<h4>All studios on this day</h4><p class="hint">Choose a date to see Aura, Void and outdoor bookings together.</p>';
  }
  const rows = (['aura', 'void', 'outdoor'] as Room[])
    .map((R) => {
      let cells = '';
      for (let i = 0; i < 48; i++) {
        const t = i * 30;
        const booked = occupied(list, R, d, t, t + 30, ex, extraSessions);
        const cur = R === room && start != null && end != null && t >= start && t < end;
        cells += `<i class="${cur ? 'cur' : booked ? rc(R) : ''}" title="${ROOMS[R].s} ${fT(t)}${
          cur ? ', this booking' : booked ? ', booked' : ''
        }"></i>`;
      }
      return `<div class="ar"><span class="nm">${ROOMS[R].s}</span><div class="ac">${cells}</div></div>`;
    })
    .join('');
  const ticks = ['12a', '3', '6', '9', '12p', '3', '6', '9']
    .map((s, i) => `<span class="${i % 2 ? 'odd' : ''}" style="grid-column:${i * 6 + 1}">${s}</span>`)
    .join('');
  const others = list
    .filter((b) => b.status !== 'cancelled' && b.id !== ex && onDay(b, d))
    .flatMap((b) =>
      bookingSessions(b)
        .filter((s) => sessionOnDay(s, d))
        .map((s) => ({ b, s })),
    )
    .sort((a, b) => a.s.start - b.s.start);
  return `<h4>All studios on this day</h4><p class="hint">Aura, Void and outdoor shoots together, to plan shared equipment. This view doesn't block any slot.</p>${rows}<div class="ar"><span></span><div class="at">${ticks}</div></div>
  <div class="alist">${
    others.length
      ? others
          .map(
            ({ b, s }) =>
              `<div><span class="rm ${rc(s.room)}">${ROOMS[s.room].name}</span><b style="font-weight:600">${fT(s.start)} – ${fTn(s.end)}</b><span>${esc(b.name)}</span><span class="hint">${esc(s.svcName)}</span></div>`,
          )
          .join('')
      : '<p class="hint">No other bookings in any studio on this day.</p>'
  }</div>`;
}

/* ---------- status pills and row actions ---------- */

export const stPill = (b: Booking) =>
  `<span class="pill ${
    { sent: 'p-wait', check: 'p-chk', half: 'p-half', full: 'p-ok', cancelled: 'p-x' }[stKey(b)]
  }">${esc(stText(b))}</span>`;

const WA_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 17H10.5L6 20.5V17H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 5z"/><circle cx="8" cy="11" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="11" r="1" fill="currentColor" stroke="none"/><circle cx="16" cy="11" r="1" fill="currentColor" stroke="none"/></svg>';
export const PEN_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';

const vBtn = (b: Booking, pid: string) =>
  `<button class="mini vbtn" type="button" data-verify="${esc(b.id)}|${esc(pid)}">Verify payment</button>`;

function acts(S: Settings, b: Booking, showVerifyHere: boolean): string {
  const k = stKey(b);
  const edit = `<button class="mini ic" type="button" data-edit="${esc(b.id)}" aria-label="Edit booking ${esc(b.id)}" title="Edit booking">${PEN_ICON}</button>`;
  if (k === 'cancelled') return edit;

  const bal = balance(b, calc(b));
  return (
    `<a class="mini ic wa" href="${waLink(S, b)}" target="_blank" rel="noopener" aria-label="Send booking link on WhatsApp" title="Send booking link on WhatsApp">${WA_ICON}</a>` +
    (k === 'check' && showVerifyHere ? uPays(b).map((p) => vBtn(b, p.id)).join('') : '') +
    (k === 'half'
      ? `<a class="mini" href="${waBalLink(S, b, bal)}" target="_blank" rel="noopener">Remaining amount link</a><button class="mini" type="button" data-rec="${esc(b.id)}">Balance received</button>`
      : '') +
    (k === 'sent'
      ? `<button class="mini" type="button" data-rec="${esc(b.id)}">Record payment</button><button class="mini" type="button" data-cancel="${esc(b.id)}">Cancel</button>`
      : '') +
    edit
  );
}

/* ---------- the table and its columns ---------- */

type Col = [key: string, label: string, value: (b: Booking, c: Calc) => string | number, cls?: string];

const amt0 = (x: number) => (x ? inr(x) : '');

export const COLS: Col[] = [
  ['id', 'Booking ID', (b) => b.id],
  ['name', 'Client name', (b) => b.name],
  ['mobile', 'Mobile', (b) => b.mobile],
  ['studio', 'Studio', (b) => bookingSessions(b).map((s) => ROOMS[s.room].s).join(' + ')],
  ['service', 'Service', (b) => bookingSessions(b).map((s) => s.svcName).join(', '), 'w'],
  ['date', 'Booking date', (b) => [...new Set(bookingSessions(b).map((s) => fD(s.date)))].join(', ')],
  ['start', 'Start time', (b) => fT(b.start)],
  ['end', 'End time', (b) => bookingSessions(b).length > 1 ? bookingSessions(b).map((s) => `${ROOMS[s.room].s} ${fT(s.start)}–${fTn(s.end)}`).join(', ') : fTn(b.end)],
  ['hours', 'Hours', (b) => hrsOf(b), 'num'],
  ['rate', 'Rate', (b) => bookingSessions(b).length > 1 ? 'Combined' : (b.unit === 'fixed' ? inr(b.rate) + ' fixed' : inr(b.rate) + '/hr'), 'num'],
  ['svcamt', 'Service amount', (_b, c) => inr(c.svc), 'num'],
  ['addons', 'Add-ons', (b) => b.items.filter((i) => i.kind === 'addon').map(itemLabel).join(', '), 'w'],
  ['addamt', 'Add-ons amount', (_b, c) => amt0(c.add), 'num'],
  ['editing', 'Editing', (b) => b.items.filter((i) => i.kind === 'edit').map(itemLabel).join(', '), 'w'],
  ['edamt', 'Editing amount', (_b, c) => amt0(c.ed), 'num'],
  ['travel', 'Travel', (_b, c) => amt0(c.tr), 'num'],
  ['sub', 'Total price', (_b, c) => inr(c.sub), 'num'],
  ['disc', 'Discount', (b, c) => (c.disc ? '−' + inr(c.disc) + (b.discType === 'pct' ? ` (${b.discVal}%)` : '') : ''), 'num'],
  ['promo', 'Promo code', (b, c) => (b.promo ? `${b.promo.code} (−${inr(c.promo)})` : '')],
  ['gst', 'GST', (b, c) => (b.gst ? inr(c.gst) : 'No GST'), 'num'],
  ['total', 'Final total', (_b, c) => inr(c.total), 'num'],
  ['fulloff', 'Full-payment discount', (_b, c) => amt0(c.off), 'num'],
  ['payopt', 'Payment option', (b) => (b.option === 'full' ? 'Full' : b.option === 'half' ? 'Half' : '')],
  ['payable', 'Payable amount', (b, c) => inr(due(b, c)), 'num'],
  ['paid', 'Paid', (b) => amt0(collected(b)), 'num'],
  ['tds', 'TDS deducted', (b) => amt0(tdsHeld(b)), 'num'],
  ['upsure', 'Received in Upsure', (b) => amt0(byAcct(b, 'upsure')), 'num'],
  ['akash', 'Received in Akash', (b) => amt0(byAcct(b, 'akash')), 'num'],
  ['cash', 'Received in cash', (b) => amt0(byAcct(b, 'cash')), 'num'],
  ['bal', 'Balance due', (b, c) => amt0(balance(b, c)), 'num'],
  ['status', 'Status', (b) => stText(b)],
  ['shot', 'Screenshot', (b) => {
    const n = pays(b).filter((p) => shotOk(p.shot)).length;
    const u = uPays(b).length;
    return [n ? n + ' screenshot' + (n > 1 ? 's' : '') : '', u ? u + ' to verify' : ''].filter(Boolean).join(', ');
  }],
  ['shared', 'Data shared on', (b) => (b.data ? `${fDs(b.data.date)}, ${b.data.physical ? 'pen/hard drive' : b.data.link}` : '')],
  ['email', 'Email', (b) => b.email],
  ['created', 'Created on', (b) => new Date(b.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })],
];

export const DEFCOLS = [
  'id', 'name', 'mobile', 'studio', 'service', 'date', 'start', 'end', 'hours', 'addons',
  'editing', 'payable', 'paid', 'upsure', 'akash', 'cash', 'bal', 'status', 'shot', 'shared',
];

const GRP: Record<string, string> = { upsure: 'Received', akash: 'Received', cash: 'Received' };
const SUB: Record<string, string> = { upsure: 'Upsure', akash: 'Akash', cash: 'Cash' };

function thead(cols: Col[]): string {
  if (!cols.some((c) => GRP[c[0]])) {
    return `<thead><tr>${cols.map((c) => `<th${c[3] === 'num' ? ' class="num"' : ''}>${c[1]}</th>`).join('')}<th>Actions</th></tr></thead>`;
  }
  let a = '', z = '';
  for (let i = 0; i < cols.length; i++) {
    const g = GRP[cols[i][0]];
    if (g) {
      let n = 0;
      while (i + n < cols.length && GRP[cols[i + n][0]] === g) {
        z += `<th class="num sub">${SUB[cols[i + n][0]]}</th>`;
        n++;
      }
      a += `<th colspan="${n}" class="grp">${g}</th>`;
      i += n - 1;
    } else {
      a += `<th rowspan="2"${cols[i][3] === 'num' ? ' class="num"' : ''}>${cols[i][1]}</th>`;
    }
  }
  return `<thead><tr>${a}<th rowspan="2">Actions</th></tr><tr>${z}</tr></thead>`;
}

export const visibleCols = (vis: Set<string>) => COLS.filter((c) => vis.has(c[0]));

export function renderTable(S: Settings, L: Booking[], vis: Set<string>): string {
  if (!L.length) return '<p class="empty">No bookings match these filters.</p>';
  const cols = visibleCols(vis);
  const showVerifyInActions = !vis.has('shot');

  const rows = sortedBookings(L)
    .map((b) => {
      const c = calc(b);
      const cells = cols
        .map((col) => {
          const k = col[0];
          const v = col[2](b, c);
          let h = esc(v);
          if (k === 'id') h = `<button type="button" class="idb" data-detail="${esc(b.id)}">${esc(b.id)}</button>`;
          // The name opens everything this client still owes, across bookings.
          // Only the cell is made clickable: COLS keeps returning plain text, so
          // "Copy for Excel" is unaffected.
          if (k === 'name') {
            h = `<button type="button" class="linkb nameb" data-client="${esc(b.mobile)}" data-client-name="${esc(b.name)}" title="Pending payments for ${esc(b.name)}">${esc(v)}</button>`;
          }
          if (k === 'studio') h = bookingSessions(b).map((s) => `<span class="rm ${rc(s.room)}">${esc(ROOMS[s.room].s)}</span>`).join(' ');
          if (k === 'status') h = stPill(b);
          if (k === 'shot') {
            h =
              `<span class="shots">${pays(b)
                .filter((p) => shotOk(p.shot))
                .map(
                  (p) =>
                    `<img class="shot${p.verified ? '' : ' unv'}" src="${esc(p.shot)}" alt="Payment screenshot, ${inr(p.amount)}${p.verified ? ', verified' : ', not verified yet'}">`,
                )
                .join('')}</span>` + uPays(b).map((p) => vBtn(b, p.id)).join('');
          }
          if (k === 'shared') {
            h =
              b.status === 'cancelled'
                ? ''
                : b.data
                  ? `<button class="mini dsh" type="button" data-data="${esc(b.id)}"><b>${esc(fDs(b.data.date))}</b><small>${b.data.physical ? 'Pen/hard drive' : 'Drive link'}</small></button>`
                  : `<button class="mini" type="button" data-data="${esc(b.id)}">Data</button>`;
          }
          return `<td${col[3] ? ` class="${col[3]}"` : ''}>${h}</td>`;
        })
        .join('');
      return `<tr>${cells}<td>${acts(S, b, showVerifyInActions)}</td></tr>`;
    })
    .join('');

  return `<div class="scroll"><table>${thead(cols)}<tbody>${rows}</tbody></table></div>`;
}

/* ---------- month calendar ---------- */

export function renderCal(L: Booking[], month: string, today: string): string {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const lead = (first.getDay() + 6) % 7;

  let h = `<div class="calbar"><h3>${first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h3><button class="mini" type="button" data-cal="-1">‹ Previous</button><button class="mini" type="button" data-cal="0">This month</button><button class="mini" type="button" data-cal="1">Next ›</button></div><div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    .map((d) => `<div class="dow">${d}</div>`)
    .join('')}`;
  for (let i = 0; i < lead; i++) h += '<div class="cd empty"></div>';
  for (let d = 1; d <= days; d++) {
    const ds = y + '-' + pad(m) + '-' + pad(d);
    const items = L
      .filter((b) => b.status !== 'cancelled')
      .flatMap((b) =>
        bookingSessions(b)
          .filter((s) => s.date === ds)
          .map((s) => ({ b, s })),
      )
      .sort((a, b) => a.s.start - b.s.start);
    h += `<button type="button" class="cd${ds === today ? ' now' : ''}" data-day="${ds}" aria-label="${esc(fD(ds))}, ${items.length} booking${items.length === 1 ? '' : 's'}"><span class="dn">${d}</span>${items
      .slice(0, 3)
      .map(({ b, s }) => `<span class="ev ${rc(s.room)}">${fT(s.start).replace(':00 ', ' ')} ${esc(b.name.split(' ')[0])}</span>`)
      .join('')}${items.length > 3 ? `<span class="more">+${items.length - 3} more</span>` : ''}<span class="dots">${items
      .map(({ s }) => `<i class="${rc(s.room)}"></i>`)
      .join('')}</span></button>`;
  }
  return (
    h +
    `</div><div class="key" style="margin-top:12px"><span><i style="background:var(--aura);border:0"></i>Aura Studio</span><span><i style="background:var(--void);border:0"></i>Void Studio</span><span><i style="background:var(--out);border:0"></i>Outdoor shoot</span><span>Tap a day to open its schedule.</span></div>`
  );
}

/* ---------- one day, all three rooms ---------- */

export function renderDay(S: Settings, all: Booking[], L: Booking[], day: string): string {
  let h = `<div class="calbar"><h3>${esc(fD(day))}</h3><button class="mini" type="button" data-dd="-1">‹ Previous day</button><button class="mini" type="button" data-dd="1">Next day ›</button><button class="mini" type="button" data-dd="0">Today</button></div><div class="cols">`;

  for (const R of ['aura', 'void', 'outdoor'] as Room[]) {
    const slots = L
      .filter((b) => b.status !== 'cancelled')
      .flatMap((b) => {
        const allSess = bookingSessions(b);
        return allSess
          .map((s, idx) => ({ b, s, idx, total: allSess.length }))
          .filter((x) => x.s.room === R && sessionOnDay(x.s, day));
      })
      .sort((a, b) => a.s.start - b.s.start);
    h += `<div class="col"><h4><span class="rm ${rc(R)}">${ROOMS[R].name}</span><span class="hint">${
      slots.length ? slots.length + ' booking' + (slots.length > 1 ? 's' : '') : R === 'outdoor' ? 'No shoots' : 'Free all day'
    }</span></h4>${renderDayStrip(all, R, day, null, null, false)}${slots
      .map(
        ({ b, s, idx, total }) =>
          `<div class="bkc"><div class="bt">${fT(s.start)} – ${fTn(s.end)}${total > 1 ? ` <span class="tag">Slot ${idx + 1}/${total}</span>` : ''}</div><button type="button" class="idb" data-detail="${esc(b.id)}">${esc(b.id)}</button><div><b style="font-weight:500">${esc(b.name)}</b> <span class="hint">${esc(b.mobile)}</span></div><div class="hint">${esc(s.svcName)}</div>${stPill(b)}<div>${uPays(b)
            .map((p) => vBtn(b, p.id))
            .join('')}${acts(S, b, false)}</div></div>`,
      )
      .join('')}</div>`;
  }
  return h + '</div>';
}

/* ---------- the money panel above the table ---------- */

export function renderStats(L: Booking[]): string {
  const live = L.filter((b) => b.status !== 'cancelled');
  let cg = 0, cn = 0, dg = 0, dn = 0, tg = 0, tn = 0;
  const ac = { upsure: 0, akash: 0, cash: 0 };
  for (const b of live) {
    const c = calc(b);
    const col = collected(b);
    const bal = balance(b, c);
    const tds = tdsHeld(b);
    if (b.gst) { cg += col; dg += bal; tg += tds; } else { cn += col; dn += bal; tn += tds; }
    ac.upsure += byAcct(b, 'upsure');
    ac.akash += byAcct(b, 'akash');
    ac.cash += byAcct(b, 'cash');
  }
  const v = (x: number) => inr(r2(x));
  const ks = live.map(stKey);

  return `<div class="counts c4"><div><b>${live.length}</b><small>Bookings</small></div><div class="w"><b>${ks.filter((k) => k === 'sent').length}</b><small>Awaiting payment</small></div><div class="ck"><b>${ks.filter((k) => k === 'check').length}</b><small>To verify</small></div><div><b>${live.filter(confirmed).length}</b><small>Confirmed</small></div></div>
  <div class="mtx" role="table" aria-label="Money in this period"><span class="h" role="columnheader"></span><span class="h" role="columnheader">With GST</span><span class="h" role="columnheader">Without GST</span><span class="h" role="columnheader">Total</span>
    <span class="r" role="rowheader">Collected</span><span class="v">${v(cg)}</span><span class="v">${v(cn)}</span><span class="v t">${v(cg + cn)}</span>
    <span class="r" role="rowheader">Balance due</span><span class="v due">${v(dg)}</span><span class="v due">${v(dn)}</span><span class="v t">${v(dg + dn)}</span>${
      tg + tn
        ? `
    <span class="r" role="rowheader" title="Held back by clients and recoverable when the TDS is settled. Collected above is the gross; the account totals below are net of this.">TDS receivable</span><span class="v">${v(tg)}</span><span class="v">${v(tn)}</span><span class="v t">${v(tg + tn)}</span>`
        : ''
    }
    <span class="r ts" role="rowheader">Total sales</span><span class="v ts">${v(cg + dg)}</span><span class="v ts">${v(cn + dn)}</span><span class="v ts">${v(cg + dg + cn + dn)}</span></div>
  <div class="accts"><span class="al">${tg + tn ? 'In accounts, net of TDS' : 'Collected by account'}</span>${(Object.keys(ac) as (keyof typeof ac)[])
    .map(
      (k) =>
        `<span class="ac-${k}"><small>${k === 'cash' ? 'Cash' : `Received in ${ACCT[k].replace(' account', '')}`}</small><b>${v(ac[k])}</b></span>`,
    )
    .join('')}</div>`;
}

/* ---------- period filter ---------- */

export type Period = { mode: 'this' | 'last' | 'all' | 'custom'; from: string; to: string };

export function periodRange(P: Period, today: string): [string, string] | null {
  const [y, m] = today.split('-').map(Number);
  const mon = (yy: number, mm: number): [string, string] => [
    `${yy}-${pad(mm)}-01`,
    `${yy}-${pad(mm)}-${pad(new Date(yy, mm, 0).getDate())}`,
  ];
  if (P.mode === 'this') return mon(y, m);
  if (P.mode === 'last') {
    const d = new Date(y, m - 2, 1);
    return mon(d.getFullYear(), d.getMonth() + 1);
  }
  if (P.mode === 'custom') return P.from <= P.to ? [P.from, P.to] : [P.to, P.from];
  return null;
}

export const inPeriod = (b: Booking, P: Period, today: string) => {
  const r = periodRange(P, today);
  return !r || (b.date >= r[0] && b.date <= r[1]);
};

export { addDays };
