'use client';

import { useEffect, useMemo, useState } from 'react';
import DateButton from './DateButton';
import { fD, fDs, fH, fT, fTn, inr, pdt, r2, ROOMS, rc, todayStr } from '@/lib/format';
import {
  ACCT, balance, bookingSessions, byAcct, calc, clientDues, collected, confirmed, due, netReceived, pays, stKey,
  tdsHeld,
} from '@/lib/money';
import { PEN_ICON, renderLines, shotOk, stPill } from '@/lib/render';
import { TDS_SLABS, tdsSectionText, tdsSlab } from '@/lib/tds';
import { waBalLink, waBalMsg, waConfirmLink, waConfirmMsg, waLink, waMsg } from '@/lib/wa';
import * as api from '@/lib/client';
import type { Acct, Booking, Settings } from '@/lib/types';

type Props = {
  booking: Booking;
  allBookings: Booking[];
  settings: Settings;
  canDelete: boolean;
  initial?: { verify?: string | null; rec?: boolean; data?: boolean };
  onClose: () => void;
  onChanged: (b: Booking | Booking[]) => void;
  onDeleted: (id: string) => void;
  onEdit: (id: string) => void;
  openClientPage: (id: string) => void;
  notify: (text: string, bad?: boolean) => void;
  /** Opens the panel with everything this client owes, across their bookings. */
  onShowDues?: (mobile: string, name: string) => void;
};

/** Two-tap confirmation, as in the preview: the button asks once first. */
function useArm() {
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return [armed, setArmed] as const;
}

/* ---- tax the client deducted at source ----

   The amount above stays the GROSS the booking is credited with, so a
   fully-deducted payment still closes it. What the client held back is carried
   here and comes off the account total instead, which is why the readout spells
   out all three figures before anything is saved.

   Staff-side only: none of this is ever sent to a client. */

/** `auto` is true while the amount is still the percentage's own answer. Typing
    in the amount box clears it, and from then on the typed figure is left
    alone -- including when the payment amount above changes. */
export type TdsForm = { section: string; pct: string; amt: string; auto: boolean };
export const EMPTY_TDS: TdsForm = { section: '', pct: '', amt: '', auto: true };

function TdsBox({
  gross, acct, value, onChange, idp, settles,
}: {
  gross: number;
  acct: Acct;
  value: TdsForm;
  onChange: (v: TdsForm) => void;
  idp: string;
  settles: boolean;
}) {
  const amt = r2(parseFloat(value.amt) || 0);
  const net = r2(gross - amt);
  const bad = value.section !== '' && amt > 0 && amt >= gross;

  const fromPct = (pct: string) => {
    const n = parseFloat(pct);
    return Number.isFinite(n) && gross > 0 ? String(r2((gross * n) / 100)) : null;
  };

  const pickSection = (code: string) => {
    if (!code) { onChange(EMPTY_TDS); return; }
    const slab = tdsSlab(code);
    const pct = slab?.pct === null || slab?.pct === undefined ? value.pct : String(slab.pct);
    // Derive the amount from the slab; staff can still type over it.
    onChange({ section: code, pct, amt: fromPct(pct) ?? value.amt, auto: true });
  };

  const typePct = (p: string) => onChange({ ...value, pct: p, amt: fromPct(p) ?? value.amt, auto: true });

  // The payment amount above can change after a slab was picked. While the
  // amount here is still the percentage's own answer, follow it; once staff
  // have typed their own figure, leave it exactly as they left it.
  useEffect(() => {
    if (!value.section || !value.auto) return;
    const next = fromPct(value.pct);
    if (next !== null && next !== value.amt) onChange({ ...value, amt: next });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gross]);

  return (
    <div className="tdsbox">
      <label htmlFor={`${idp}-tsec`}>TDS deducted by the client <span className="opt">(optional)</span></label>
      <select
        id={`${idp}-tsec`} value={value.section}
        onChange={(e) => pickSection(e.target.value)}
      >
        <option value="">No TDS deducted</option>
        {TDS_SLABS.map((s) => (
          <option key={s.code} value={s.code}>
            {s.pct === null ? s.label : `${s.label} — ${s.pct}% (${s.section})`}
          </option>
        ))}
      </select>

      {value.section !== '' && (
        <>
          <div className="tdsrow">
            <label>
              <span>Percentage</span>
              <input
                type="number" min="0" max="100" step="0.01" inputMode="decimal"
                value={value.pct} onChange={(e) => typePct(e.target.value)}
              />
            </label>
            <label>
              <span>TDS amount</span>
              <input
                type="number" min="0" step="0.01" inputMode="decimal"
                value={value.amt} onChange={(e) => onChange({ ...value, amt: e.target.value, auto: false })}
              />
            </label>
          </div>
          <p className="hint">
            The percentage fills the amount in. Type over it when the client deducted on the
            value before GST — whatever is in the amount box is what gets recorded.
          </p>
          {bad ? (
            <span className="err">The TDS cannot be the whole payment. Enter less than {inr(gross)}.</span>
          ) : amt > 0 ? (
            <div className="tdscalc">
              <div><small>Client transfers</small><b>{inr(net)}</b></div>
              <div><small>Held as TDS ({tdsSectionText(value.section)})</small><b>{inr(amt)}</b></div>
              <div><small>Booking credited</small><b>{inr(gross)}</b></div>
              <p className="hint">
                {inr(net)} lands in {ACCT[acct]}; {inr(amt)} is recoverable when the TDS is settled.
                {settles ? ' This settles the booking in full.' : ''}
              </p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export default function Drawer({
  booking: b, allBookings, settings: S, canDelete, initial, onClose, onChanged, onDeleted, onEdit, openClientPage, notify,
  onShowDues,
}: Props) {
  const today = todayStr();
  const c = calc(b);
  const k = stKey(b);
  const bal = balance(b, c);
  const sessions = bookingSessions(b);

  const [verifyId, setVerifyId] = useState<string | null>(initial?.verify ?? null);
  const [showRec, setShowRec] = useState(Boolean(initial?.rec));
  const [showData, setShowData] = useState(Boolean(initial?.data));
  const [note, setNote] = useState<{ text: string; link?: string; msg?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useArm();

  // Other active bookings of this same client with a balance due (for
  // combined/split payments). Shared with the client's pending-payments panel.
  const dueSiblings = useMemo(
    () => clientDues(allBookings, b.mobile, b.id),
    [allBookings, b.id, b.mobile],
  );
  // The same list including this booking, so the button's count and total are
  // exactly what the panel will show.
  const allDues = useMemo(() => clientDues(allBookings, b.mobile), [allBookings, b.mobile]);
  const allDuesTotal = useMemo(() => r2(allDues.reduce((s, x) => s + x.dueAmt, 0)), [allDues]);

  // Verify-payment customization state
  const vp = verifyId ? pays(b).find((p) => p.id === verifyId && !p.verified) : null;
  const [vAmt, setVAmt] = useState('');
  const [vMethod, setVMethod] = useState<Acct>('upsure');
  const [vNote, setVNote] = useState('');
  const [vSplits, setVSplits] = useState<Record<string, { on: boolean; amt: string }>>({});
  const [vTds, setVTds] = useState<TdsForm>(EMPTY_TDS);
  const [vErr, setVErr] = useState('');

  useEffect(() => {
    if (vp) {
      setVAmt(String(vp.amount));
      setVMethod(vp.method);
      setVNote(vp.note ?? '');
      setVSplits({});
      setVTds(
        vp.tdsAmount
          // A saved cut is whatever was saved: never recomputed underneath staff.
          ? { section: vp.tdsSection ?? 'custom', pct: String(vp.tdsPct ?? ''), amt: String(vp.tdsAmount), auto: false }
          : EMPTY_TDS,
      );
      setVErr('');
    }
  }, [vp?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Record-a-payment form
  const recDefault = confirmed(b) ? bal : b.option === 'full' ? c.full : c.half;
  const [recAmt, setRecAmt] = useState(String(recDefault || ''));
  const [recMethod, setRecMethod] = useState<Acct>('cash');
  const [recDate, setRecDate] = useState(today);
  const [recOption, setRecOption] = useState<'half' | 'full'>('half');
  const [recNote, setRecNote] = useState('');
  const [recAllowOver, setRecAllowOver] = useState(false);
  const [recSplits, setRecSplits] = useState<Record<string, { on: boolean; amt: string }>>({});
  const [recTds, setRecTds] = useState<TdsForm>(EMPTY_TDS);
  const [recErr, setRecErr] = useState('');

  // Data-delivery form
  const [dLink, setDLink] = useState(b.data?.link ?? '');
  const [dPhys, setDPhys] = useState(Boolean(b.data?.physical));
  const [dDate, setDDate] = useState(b.data?.date ?? today);
  const [dErr, setDErr] = useState('');

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', esc);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  async function run(
    fn: () => Promise<{ booking: Booking; updatedBookings?: Booking[] }>,
    after?: (b: Booking) => void,
  ) {
    setBusy(true);
    try {
      const res = await fn();
      onChanged(res.updatedBookings?.length ? res.updatedBookings : res.booking);
      after?.(res.booking);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'That did not work.', true);
    } finally {
      setBusy(false);
    }
  }

  /** Take the full-payment discount off this booking, or put it back. */
  async function toggleFullDisc() {
    const next = !b.fullDiscWaived;
    await run(
      () => api.setFullDisc(b.id, next),
      (nb) => setNote({
        text: next
          ? 'Full-payment discount waived. The client page and WhatsApp now show the full amount.'
          : `Full-payment discount restored: ${inr(calc(nb).off)} off when they pay in full.`,
      }),
    );
  }

  /** The TDS fields for a payload, or nothing when no cut was entered. */
  const tdsFields = (t: TdsForm) => {
    if (!t.section) return {};
    const amt = r2(parseFloat(t.amt) || 0);
    if (!(amt > 0)) return {};
    const pct = parseFloat(t.pct);
    return {
      tdsSection: t.section,
      tdsAmount: amt,
      ...(Number.isFinite(pct) ? { tdsPct: pct } : {}),
    };
  };

  const buildVerifyPayload = () => {
    const amount = r2(parseFloat(vAmt));
    const splits = Object.entries(vSplits)
      .filter(([, s]) => s.on)
      .map(([bookingId, s]) => ({ bookingId, amount: r2(parseFloat(s.amt)) }))
      .filter((s) => s.amount > 0);
    return { amount, method: vMethod, note: vNote.trim() || undefined, splits, ...tdsFields(vTds) };
  };

  async function verify(pid: string, withMessage: boolean) {
    const payload = buildVerifyPayload();
    if (!(payload.amount > 0)) { setVErr('Enter a valid amount.'); return; }
    setVErr('');
    await run(
      () => api.verifyPayment(b.id, pid, payload),
      (updated) => {
        setVerifyId(null);
        const msg = waConfirmMsg(S, updated, pid);
        const link = waConfirmLink(S, updated, pid);
        if (withMessage) {
          window.open(link, '_blank', 'noopener');
          setNote({ text: 'Payment verified. WhatsApp opened with the confirmation message for the client.', link, msg });
        } else {
          setNote({ text: 'Payment verified.', link, msg });
        }
      },
    );
  }

  const reject = (pid: string) =>
    run(() => api.removePayment(b.id, pid, true), () => {
      setVerifyId(null);
      setNote({ text: 'Payment removed. The client page now asks them to pay again.' });
    });

  const removePay = (pid: string) => run(() => api.removePayment(b.id, pid, false));

  const dropShot = (pid: string) =>
    run(() => api.deleteScreenshot(b.id, pid), () => setNote({ text: 'Screenshot deleted. The payment is kept.' }));

  async function saveRec() {
    const amount = r2(parseFloat(recAmt));
    if (!(amount > 0)) { setRecErr('Enter the amount received.'); return; }
    const splits = Object.entries(recSplits)
      .filter(([, s]) => s.on)
      .map(([bookingId, s]) => ({ bookingId, amount: r2(parseFloat(s.amt)) }))
      .filter((s) => s.amount > 0);

    setRecErr('');
    setBusy(true);
    try {
      const res = await api.recordPayment(b.id, {
        amount,
        method: recMethod,
        date: recDate,
        option: b.option ?? recOption,
        note: recNote.trim() || undefined,
        allowOver: recAllowOver || undefined,
        splits: splits.length ? splits : undefined,
        ...tdsFields(recTds),
      });
      onChanged(res.updatedBookings?.length ? res.updatedBookings : res.booking);
      setShowRec(false);
      setRecNote('');
      setRecSplits({});
      setRecAllowOver(false);
      const cut = r2(parseFloat(recTds.amt) || 0);
      setRecTds(EMPTY_TDS);
      const totalGot = r2(amount + splits.reduce((s, x) => s + x.amount, 0));
      setNote({
        text: splits.length
          ? `${inr(totalGot)} recorded across ${splits.length + 1} bookings in ${ACCT[recMethod].toLowerCase()}.`
          : recTds.section && cut > 0
            ? `${inr(amount)} credited to the booking. ${inr(r2(amount - cut))} in ${ACCT[recMethod].toLowerCase()}, ${inr(cut)} held as TDS.`
            : `${inr(amount)} recorded as received in ${ACCT[recMethod].toLowerCase()}.`,
        link: waConfirmLink(S, res.booking, res.paymentId),
        msg: waConfirmMsg(S, res.booking, res.paymentId),
      });
    } catch (e) {
      setRecErr(e instanceof Error ? e.message : 'Could not save that payment.');
    } finally {
      setBusy(false);
    }
  }

  async function saveData() {
    if (!dPhys && !/^https:\/\/\S+\.\S+/.test(dLink.trim())) {
      setDErr('Add the Drive link (starting with https://), or tick pen drive / hard drive.');
      return;
    }
    setDErr('');
    await run(
      () => api.saveDataDelivery(b.id, { date: dDate, link: dPhys ? '' : dLink.trim(), physical: dPhys }),
      () => { setShowData(false); setNote({ text: `Data marked as shared on ${fDs(dDate)}.` }); },
    );
  }

  const clearData = () =>
    run(() => api.saveDataDelivery(b.id, null), () => { setShowData(false); setNote({ text: 'Data details cleared.' }); });

  async function copyWa(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify('WhatsApp message copied.');
    } catch {
      notify('Could not copy message here.', true);
    }
  }

  async function deletePermanently() {
    setBusy(true);
    try {
      await api.deleteBookingPermanently(b.id);
      onDeleted(b.id);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not delete booking.', true);
    } finally {
      setBusy(false);
    }
  }

  const vSplitSum = Object.values(vSplits)
    .filter((s) => s.on)
    .reduce((sum, s) => sum + (parseFloat(s.amt) || 0), 0);
  const vTotal = r2((parseFloat(vAmt) || 0) + vSplitSum);

  const recSplitSum = Object.values(recSplits)
    .filter((s) => s.on)
    .reduce((sum, s) => sum + (parseFloat(s.amt) || 0), 0);
  const recTotal = r2((parseFloat(recAmt) || 0) + recSplitSum);

  return (
    <div className="dw" role="dialog" aria-modal="true" aria-labelledby="dw-t">
      <div className="dw-bg" onClick={onClose} />
      <div className="dw-p">
        <button type="button" className="dw-x" aria-label="Close" onClick={onClose}>×</button>

        <p className="hint">Booking</p>
        <h2 id="dw-t">{b.id}</h2>
        <div dangerouslySetInnerHTML={{ __html: stPill(b) }} />

        {note && (
          <div className="dnote" role="status">
            <span>{note.text}</span>
            <div className="acts">
              {note.link && (
                <a className="btn sm" href={note.link} target="_blank" rel="noopener">Send update on WhatsApp</a>
              )}
              {note.msg && (
                <button className="btn ghost sm" type="button" onClick={() => copyWa(note.msg!)}>Copy message</button>
              )}
            </div>
          </div>
        )}

        {/* ---- verify a payment the client sent ---- */}
        {vp && (
          <div className="vpanel">
            <h3>Verify this payment</h3>
            <div className="vgrid">
              {shotOk(vp.shot)
                ? <img src={vp.shot as string} alt="Payment screenshot sent by the client" />
                : <p className="hint">No screenshot.</p>}
              <dl className="dl det">
                <dt>Submitted</dt><dd><b>{inr(vp.amount)}</b> · {pdt(vp.at)}</dd>
                <dt>For</dt>
                <dd>{confirmed(b) ? 'Remaining amount' : b.option === 'full' ? 'Full payment' : 'Half payment'}</dd>
                {vMethod !== 'cash' && (
                  <>
                    <dt>UPI ID</dt>
                    <dd><span className="hint">{vMethod === 'upsure' ? S.upi1 : S.upi0}</span></dd>
                  </>
                )}
              </dl>
            </div>

            <div className="two">
              <div className="f">
                <label htmlFor="v-amt">Amount for this booking (₹)</label>
                <input id="v-amt" type="number" min="1" step="any" inputMode="decimal"
                  value={vAmt} onChange={(e) => setVAmt(e.target.value)} />
              </div>
              <div className="f">
                <label htmlFor="v-m">Received in</label>
                <select id="v-m" value={vMethod} onChange={(e) => setVMethod(e.target.value as Acct)}>
                  <option value="upsure">Upsure account</option>
                  <option value="akash">Akash account</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
            </div>

            <div className="f">
              <label htmlFor="v-note">Note <span className="opt">(optional)</span></label>
              <input id="v-note" placeholder="e.g. Combined transfer for Aura + Void"
                value={vNote} onChange={(e) => setVNote(e.target.value)} />
            </div>

            <TdsBox
              idp="v" gross={r2(parseFloat(vAmt) || 0)} acct={vMethod}
              value={vTds} onChange={setVTds}
              settles={r2(parseFloat(vAmt) || 0) >= r2(due(b, c) - collected(b))}
            />

            {dueSiblings.length > 0 && (
              <div className="splitbox">
                <b style={{ fontSize: 14 }}>Also settle {b.name}&apos;s other unpaid booking(s) from this transfer</b>
                <p className="hint" style={{ margin: '2px 0 8px' }}>
                  If the client paid extra in this screenshot to cover another booking, tick it below:
                </p>
                {dueSiblings.map(({ booking: sib, dueAmt }) => {
                  const st = vSplits[sib.id] ?? { on: false, amt: String(dueAmt) };
                  return (
                    <div className="splitrow" key={sib.id}>
                      <label className="chk" style={{ minHeight: 36 }}>
                        <input
                          type="checkbox"
                          checked={st.on}
                          onChange={(e) =>
                            setVSplits((prev) => ({
                              ...prev,
                              [sib.id]: { on: e.target.checked, amt: st.amt || String(dueAmt) },
                            }))
                          }
                        />
                        <span>
                          <b>{sib.id}</b> · {bookingSessions(sib).map((s) => ROOMS[s.room].s).join(' + ')} · {fDs(sib.date)}
                          <small>Balance due: {inr(dueAmt)}</small>
                        </span>
                      </label>
                      {st.on && (
                        <input
                          type="number"
                          min="1"
                          step="any"
                          inputMode="decimal"
                          aria-label={`Amount for ${sib.id}`}
                          value={st.amt}
                          onChange={(e) =>
                            setVSplits((prev) => ({
                              ...prev,
                              [sib.id]: { ...st, amt: e.target.value },
                            }))
                          }
                        />
                      )}
                    </div>
                  );
                })}
                {vSplitSum > 0 && (
                  <p className="hint" style={{ marginTop: 6 }}>
                    Total verified across bookings: <b>{inr(vTotal)}</b>
                  </p>
                )}
              </div>
            )}

            <span className="err">{vErr}</span>
            <p className="hint" style={{ marginTop: 8 }}>
              Check that {inr(vTotal)} has arrived in your {ACCT[vMethod]} before verifying.
            </p>
            <div className="acts" style={{ marginTop: 8 }}>
              <button className="btn sm" type="button" disabled={busy} onClick={() => verify(vp.id, true)}>
                Verify and send confirmation
              </button>
              <button className="btn ghost sm" type="button" disabled={busy} onClick={() => verify(vp.id, false)}>
                Verify without message
              </button>
              <button
                className="btn ghost sm" type="button" disabled={busy}
                onClick={() => (armed === 'rej' + vp.id ? reject(vp.id) : setArmed('rej' + vp.id))}
              >
                {armed === 'rej' + vp.id ? 'Tap again: payment not received' : 'Payment not received'}
              </button>
            </div>
          </div>
        )}

        {/* ---- data delivery ---- */}
        {showData && (
          <div className="vpanel dpanel">
            <h3>Data delivery</h3>
            <p className="hint" style={{ marginBottom: 10 }}>
              Add the client&apos;s Google Drive link, or tick pen drive / hard drive, then pick the date you shared the data.
            </p>
            <div className="f">
              <label htmlFor="d-link">Google Drive link</label>
              <input id="d-link" type="url" placeholder="https://drive.google.com/..." value={dLink}
                disabled={dPhys} onChange={(e) => setDLink(e.target.value)} />
            </div>
            <label className="chk" style={{ marginBottom: 12 }}>
              <input type="checkbox" checked={dPhys} onChange={(e) => { setDPhys(e.target.checked); setDErr(''); }} />
              <span>Shared on pen drive or hard drive (no link needed)</span>
            </label>
            <div className="f">
              <span className="lab">Date shared</span>
              <span style={{ maxWidth: 260, display: 'block' }}>
                <DateButton value={dDate} onPick={setDDate} />
              </span>
            </div>
            <span className="err">{dErr}</span>
            <div className="acts">
              <button className="btn sm" type="button" disabled={busy} onClick={saveData}>Save</button>
              {b.data && <button className="btn ghost sm" type="button" disabled={busy} onClick={clearData}>Clear</button>}
              <button className="btn ghost sm" type="button" onClick={() => setShowData(false)}>Cancel</button>
            </div>
          </div>
        )}

        <div className="dw-s">
          <h3>Client</h3>
          <dl className="dl det">
            <dt>Name</dt><dd>{b.name}</dd>
            <dt>Mobile</dt><dd>{b.mobile}</dd>
            <dt>Email</dt><dd>{b.email || '—'}</dd>
          </dl>
          {onShowDues && dueSiblings.length > 0 && (
            <div className="acts" style={{ marginTop: 10 }}>
              <button type="button" className="btn ghost sm" onClick={() => onShowDues(b.mobile, b.name)}>
                Pending payments ({allDues.length}) · {inr(allDuesTotal)}
              </button>
              <span className="hint">Across this client&apos;s other bookings too.</span>
            </div>
          )}
        </div>

        <div className="dw-s">
          <h3>Booking</h3>
          <dl className="dl det">
            {sessions.length > 1 ? (
              <>
                <dt>Slots ({sessions.length})</dt>
                <dd>
                  {sessions.map((s, idx) => (
                    <div key={s.id || idx} style={idx > 0 ? { marginTop: 6 } : undefined}>
                      <span className={`rm ${rc(s.room)}`}>{ROOMS[s.room].name}</span>{' '}
                      <span>{s.svcName}</span>
                      <div className="hint">{fD(s.date)} · {fT(s.start)} – {fTn(s.end)} ({fH(s.end - s.start)})</div>
                    </div>
                  ))}
                </dd>
                <dt>Total duration</dt><dd>{fH(c.mins)}</dd>
              </>
            ) : (
              <>
                <dt>Studio</dt><dd><span className={`rm ${rc(b.room)}`}>{ROOMS[b.room].name}</span></dd>
                <dt>Service</dt><dd>{b.svcName}</dd>
                <dt>Date</dt><dd>{fD(b.date)}</dd>
                <dt>Time</dt><dd>{fT(b.start)} – {fTn(b.end)}</dd>
                <dt>Duration</dt><dd>{fH(b.end - b.start)}</dd>
              </>
            )}
            <dt>Created on</dt><dd>{pdt(b.at)}</dd>
          </dl>
        </div>

        <div className="dw-s">
          <h3>Order and price</h3>
          <div dangerouslySetInnerHTML={{ __html: renderLines(b, c) }} />
          <dl className="dl det">
            <dt>Full payment option</dt><dd>{inr(c.full)}{c.off ? ` (${inr(c.off)} off)` : ''}</dd>
            <dt>Half payment option</dt><dd>{inr(c.half)}</dd>
            <dt>Payment option chosen</dt>
            <dd>{b.option === 'full' ? 'Full' : b.option === 'half' ? 'Half' : 'Not chosen yet'}</dd>
            <dt>UPI for this booking</dt>
            <dd>{(b.gst ? S.upi1 : S.upi0) || '—'} ({b.gst ? 'with' : 'without'} GST)</dd>
          </dl>

          {b.fullDisc && (
            <div className="fdsw">
              <div>
                <b>Full-payment discount</b>
                <div className="hint">
                  {b.fullDiscWaived
                    ? `Waived. Paying in full costs ${inr(c.full)}, the same as the total.`
                    : `${inr(c.off)} off when they pay in full, so ${inr(c.full)} instead of ${inr(c.total)}.`}
                </div>
              </div>
              <button
                type="button"
                className={`sw${b.fullDiscWaived ? '' : ' on'}`}
                role="switch"
                aria-checked={!b.fullDiscWaived}
                aria-label="Full-payment discount"
                disabled={busy}
                onClick={toggleFullDisc}
              >
                <span />
              </button>
            </div>
          )}
        </div>

        <div className="dw-s">
          <h3>Payments</h3>
          {pays(b).length ? (
            <div className="plist">
              {pays(b).map((p) => (
                <div className={`prow${p.verified ? '' : ' unv'}`} key={p.id}>
                  {shotOk(p.shot)
                    ? <img className="shot" src={p.shot as string} alt={`Screenshot for ${inr(p.amount)}`} />
                    : <span className="noshot">{p.method === 'cash' ? 'Cash' : 'No image'}</span>}
                  <div>
                    <b>{inr(p.amount)}</b> · {ACCT[p.method]}
                    {p.groupId && <span className="tag">Combined</span>}
                    {p.tdsAmount ? <span className="tag">TDS {p.tdsPct}%</span> : null}
                    <div className="hint">
                      {pdt(p.at)} · {p.by === 'admin' ? 'Entered by studio' : 'Sent by client'}
                    </div>
                    {p.tdsAmount ? (
                      <div className="hint">
                        gross {inr(p.amount)} · TDS {inr(p.tdsAmount)} ({tdsSectionText(p.tdsSection)}) ·{' '}
                        net {inr(r2(p.amount - p.tdsAmount))}
                      </div>
                    ) : null}
                    {p.note && <div className="hint">{p.note}</div>}
                    <span className={`pill ${p.verified ? 'p-ok' : 'p-chk'}`}>
                      {p.verified ? 'Verified' : 'Waiting for verification'}
                    </span>
                  </div>
                  <div className="pacts">
                    {!p.verified && (
                      <button className="mini vbtn" type="button" onClick={() => setVerifyId(p.id)}>Verify</button>
                    )}
                    {p.verified && shotOk(p.shot) && (
                      <button
                        className="mini" type="button" disabled={busy}
                        title="The screenshot is only needed until you have checked the money arrived"
                        onClick={() => (armed === 'shot' + p.id ? dropShot(p.id) : setArmed('shot' + p.id))}
                      >
                        {armed === 'shot' + p.id ? 'Tap again to delete' : 'Delete screenshot'}
                      </button>
                    )}
                    <button
                      className="mini" type="button" disabled={busy}
                      onClick={() => (armed === 'del' + p.id ? removePay(p.id) : setArmed('del' + p.id))}
                    >
                      {armed === 'del' + p.id ? 'Tap again to remove' : 'Remove'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="hint">No payments yet.</p>
          )}

          <dl className="dl det">
            <dt>Received (credited to booking)</dt><dd><b>{inr(collected(b))}</b></dd>
            {tdsHeld(b) ? (
              <>
                <dt>TDS deducted (recoverable)</dt><dd>−{inr(tdsHeld(b))}</dd>
                <dt>Net in accounts</dt><dd><b>{inr(netReceived(b))}</b></dd>
              </>
            ) : null}
            {(Object.keys(ACCT) as Acct[]).map((a) =>
              byAcct(b, a) ? (
                <div key={a} style={{ display: 'contents' }}>
                  <dt>{a === 'cash' ? 'In cash' : 'In ' + ACCT[a]}</dt>
                  <dd>{inr(byAcct(b, a))}</dd>
                </div>
              ) : null,
            )}
            <dt>Balance due</dt><dd>{inr(bal)}</dd>
          </dl>
          {tdsHeld(b) > 0 && (
            <p className="hint">
              The booking is credited with the gross, so it settles in full. The accounts show
              {' '}{inr(netReceived(b))} because {inr(tdsHeld(b))} was held back as TDS — recover it
              when the TDS is settled.
            </p>
          )}

          {showRec ? (
            <div className="recf">
              <h4>Record a payment</h4>
              <p className="hint">
                For cash at the studio, or a transfer you&apos;ve already checked. It counts as received straight away.
              </p>
              <div className="two">
                <div className="f">
                  <label htmlFor="r-amt">Amount for this booking (₹)</label>
                  <input id="r-amt" type="number" min="1" step="any" inputMode="decimal"
                    value={recAmt} onChange={(e) => setRecAmt(e.target.value)} />
                </div>
                <div className="f">
                  <label htmlFor="r-m">Received in</label>
                  <select id="r-m" value={recMethod} onChange={(e) => setRecMethod(e.target.value as Acct)}>
                    <option value="cash">Cash</option>
                    <option value="akash">Akash account</option>
                    <option value="upsure">Upsure account</option>
                  </select>
                </div>
              </div>
              <div className="two">
                <div className="f">
                  <span className="lab">Date received</span>
                  <DateButton value={recDate} onPick={setRecDate} />
                </div>
                {!b.option && (
                  <div className="f">
                    <label htmlFor="r-opt">Client is paying</label>
                    <select id="r-opt" value={recOption} onChange={(e) => setRecOption(e.target.value as 'half' | 'full')}>
                      <option value="half">Half now, rest later</option>
                      <option value="full">In full{c.off ? ` (${inr(c.off)} off)` : ''}</option>
                    </select>
                  </div>
                )}
              </div>
              <div className="f">
                <label htmlFor="r-note">Note <span className="opt">(optional)</span></label>
                <input id="r-note" placeholder="e.g. Combined ₹5,500 transfer for Aura + Void"
                  value={recNote} onChange={(e) => setRecNote(e.target.value)} />
              </div>

              <TdsBox
                idp="r" gross={r2(parseFloat(recAmt) || 0)} acct={recMethod}
                value={recTds} onChange={setRecTds}
                settles={r2(parseFloat(recAmt) || 0) >= r2(confirmed(b) ? bal : due(b, c))}
              />

              {dueSiblings.length > 0 && (
                <div className="splitbox">
                  <b style={{ fontSize: 14 }}>Also apply to {b.name}&apos;s other unpaid booking(s)</b>
                  {dueSiblings.map(({ booking: sib, dueAmt }) => {
                    const st = recSplits[sib.id] ?? { on: false, amt: String(dueAmt) };
                    return (
                      <div className="splitrow" key={sib.id}>
                        <label className="chk" style={{ minHeight: 36 }}>
                          <input
                            type="checkbox"
                            checked={st.on}
                            onChange={(e) =>
                              setRecSplits((prev) => ({
                                ...prev,
                                [sib.id]: { on: e.target.checked, amt: st.amt || String(dueAmt) },
                              }))
                            }
                          />
                          <span>
                            <b>{sib.id}</b> · {bookingSessions(sib).map((s) => ROOMS[s.room].s).join(' + ')} · {fDs(sib.date)}
                            <small>Balance due: {inr(dueAmt)}</small>
                          </span>
                        </label>
                        {st.on && (
                          <input
                            type="number"
                            min="1"
                            step="any"
                            inputMode="decimal"
                            aria-label={`Amount for ${sib.id}`}
                            value={st.amt}
                            onChange={(e) =>
                              setRecSplits((prev) => ({
                                ...prev,
                                [sib.id]: { ...st, amt: e.target.value },
                              }))
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                  {recSplitSum > 0 && (
                    <p className="hint" style={{ marginTop: 6 }}>
                      Combined total: <b>{inr(recTotal)}</b>
                    </p>
                  )}
                </div>
              )}

              {bal > 0 && (parseFloat(recAmt) || 0) > bal + 1 && !recSplitSum && (
                <label className="chk" style={{ marginTop: 6 }}>
                  <input type="checkbox" checked={recAllowOver} onChange={(e) => setRecAllowOver(e.target.checked)} />
                  <span>Allow amount higher than current balance ({inr(bal)})</span>
                </label>
              )}

              <span className="err">{recErr}</span>
              <div className="acts" style={{ marginTop: 10 }}>
                <button className="btn sm" type="button" disabled={busy} onClick={saveRec}>
                  {recSplitSum > 0 ? `Save combined ${inr(recTotal)}` : 'Save payment'}
                </button>
                <button className="btn ghost sm" type="button" onClick={() => setShowRec(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            k !== 'full' && k !== 'cancelled' && (
              <button className="btn ghost sm" type="button" style={{ marginTop: 10 }} onClick={() => { setShowRec(true); setNote(null); }}>
                + Record a payment (cash or bank)
              </button>
            )
          )}
        </div>

        <div className="dw-s">
          <h3>Data</h3>
          {b.data ? (
            <dl className="dl det">
              <dt>Shared on</dt><dd>{fD(b.data.date)}</dd>
              <dt>How</dt>
              <dd>
                {b.data.physical
                  ? 'Pen drive or hard drive'
                  : /^https:\/\//.test(b.data.link)
                    ? <a href={b.data.link} target="_blank" rel="noopener">Open Drive link</a>
                    : b.data.link}
              </dd>
            </dl>
          ) : (
            <p className="hint">Data not shared yet.</p>
          )}
          {!showData && (
            <button className="btn ghost sm" type="button" style={{ marginTop: 8 }} onClick={() => { setShowData(true); setNote(null); }}>
              {b.data ? 'Update data details' : 'Add data details'}
            </button>
          )}
        </div>

        <div className="dw-s">
          <div className="acts">
            <button className="btn sm" type="button" onClick={() => onEdit(b.id)}>
              <span dangerouslySetInnerHTML={{ __html: PEN_ICON }} /> Edit booking
            </button>
            {k !== 'cancelled' && (
              <>
                <a className="btn ghost sm" href={waLink(S, b)} target="_blank" rel="noopener">WhatsApp booking link</a>
                <button className="btn ghost sm" type="button" onClick={() => copyWa(waMsg(S, b))}>Copy WhatsApp message</button>
              </>
            )}
            {k === 'half' && (
              <>
                <a className="btn ghost sm" href={waBalLink(S, b, bal)} target="_blank" rel="noopener">Remaining amount link</a>
                <button className="btn ghost sm" type="button" onClick={() => copyWa(waBalMsg(S, b, bal))}>Copy remaining message</button>
              </>
            )}
            <button className="btn ghost sm" type="button" onClick={() => openClientPage(b.id)}>Open client page</button>
            {k === 'sent' && (
              <button
                className="btn ghost sm" type="button" disabled={busy}
                onClick={() => (armed === 'cancel' ? run(() => api.cancelBooking(b.id)) : setArmed('cancel'))}
              >
                {armed === 'cancel' ? 'Tap again to cancel' : 'Cancel booking'}
              </button>
            )}
            {canDelete && (
              <button
                className={`btn sm ${armed === 'perm-del' ? 'danger-on' : 'ghost danger'}`}
                type="button"
                disabled={busy}
                onClick={() => (armed === 'perm-del' ? deletePermanently() : setArmed('perm-del'))}
              >
                {armed === 'perm-del' ? 'Tap again to delete permanently' : 'Delete permanently'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
