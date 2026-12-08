'use client';

import { useEffect, useState } from 'react';
import DateButton from './DateButton';
import { fD, fDs, fH, fT, fTn, inr, pdt, ROOMS, rc, todayStr } from '@/lib/format';
import {
  ACCT, balance, byAcct, calc, collected, confirmed, pays, stKey, uPays,
} from '@/lib/money';
import { PEN_ICON, renderLines, shotOk, stPill } from '@/lib/render';
import { waBalLink, waBalMsg, waConfirmLink, waConfirmMsg, waLink, waMsg } from '@/lib/wa';
import * as api from '@/lib/client';
import type { Acct, Booking, Settings } from '@/lib/types';

type Props = {
  booking: Booking;
  settings: Settings;
  canDelete: boolean;
  initial?: { verify?: string | null; rec?: boolean; data?: boolean };
  onClose: () => void;
  onChanged: (b: Booking) => void;
  onDeleted: (id: string) => void;
  onEdit: (id: string) => void;
  openClientPage: (id: string) => void;
  notify: (text: string, bad?: boolean) => void;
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

export default function Drawer({
  booking: b, settings: S, canDelete, initial, onClose, onChanged, onDeleted, onEdit, openClientPage, notify,
}: Props) {
  const today = todayStr();
  const c = calc(b);
  const k = stKey(b);
  const bal = balance(b, c);

  const [verifyId, setVerifyId] = useState<string | null>(initial?.verify ?? null);
  const [showRec, setShowRec] = useState(Boolean(initial?.rec));
  const [showData, setShowData] = useState(Boolean(initial?.data));
  const [note, setNote] = useState<{ text: string; link?: string; msg?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useArm();

  // Record-a-payment form
  const recDefault = confirmed(b) ? bal : b.option === 'full' ? c.full : c.half;
  const [recAmt, setRecAmt] = useState(String(recDefault || ''));
  const [recMethod, setRecMethod] = useState<Acct>('cash');
  const [recDate, setRecDate] = useState(today);
  const [recOption, setRecOption] = useState<'half' | 'full'>('half');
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

  const vp = verifyId ? pays(b).find((p) => p.id === verifyId && !p.verified) : null;

  async function run<T>(fn: () => Promise<{ booking: Booking }>, after?: (b: Booking) => void) {
    setBusy(true);
    try {
      const { booking } = await fn();
      onChanged(booking);
      after?.(booking);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'That did not work.', true);
    } finally {
      setBusy(false);
    }
  }

  const verify = (pid: string, withMessage: boolean) =>
    run(() => api.verifyPayment(b.id, pid), () => {
      setVerifyId(null);
      setNote(
        withMessage
          ? { text: 'Payment verified. WhatsApp opened with the confirmation message for the client.' }
          : { text: 'Payment verified.', link: waConfirmLink(S, b, pid), msg: waConfirmMsg(S, b, pid) },
      );
    });

  const reject = (pid: string) =>
    run(() => api.removePayment(b.id, pid, true), () => {
      setVerifyId(null);
      setNote({ text: 'Payment removed. The client page now asks them to pay again.' });
    });

  const removePay = (pid: string) => run(() => api.removePayment(b.id, pid, false));

  const dropShot = (pid: string) =>
    run(() => api.deleteScreenshot(b.id, pid), () => setNote({ text: 'Screenshot deleted. The payment is kept.' }));

  async function saveRec() {
    const amount = parseFloat(recAmt);
    if (!(amount > 0)) { setRecErr('Enter the amount received.'); return; }
    setRecErr('');
    setBusy(true);
    try {
      const { booking, paymentId } = await api.recordPayment(b.id, {
        amount, method: recMethod, date: recDate, option: b.option ?? recOption,
      });
      onChanged(booking);
      setShowRec(false);
      setNote({
        text: `${inr(amount)} recorded as received in ${ACCT[recMethod].toLowerCase()}.`,
        link: waConfirmLink(S, booking, paymentId),
        msg: waConfirmMsg(S, booking, paymentId),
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
                <dt>Amount</dt><dd><b>{inr(vp.amount)}</b></dd>
                <dt>Paid to</dt>
                <dd>
                  {ACCT[vp.method]}
                  {vp.method !== 'cash' && (
                    <><br /><span className="hint">{vp.method === 'upsure' ? S.upi1 : S.upi0}</span></>
                  )}
                </dd>
                <dt>For</dt>
                <dd>{confirmed(b) ? 'Remaining amount' : b.option === 'full' ? 'Full payment' : 'Half payment'}</dd>
                <dt>Submitted</dt><dd>{pdt(vp.at)}</dd>
              </dl>
            </div>
            <p className="hint">
              Check that {inr(vp.amount)} has arrived in your {ACCT[vp.method]} before verifying.
            </p>
            <div className="acts">
              <a
                className="btn sm"
                href={waConfirmLink(S, b, vp.id)}
                target="_blank"
                rel="noopener"
                onClick={() => verify(vp.id, true)}
              >
                Verify and send confirmation
              </a>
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
        </div>

        <div className="dw-s">
          <h3>Booking</h3>
          <dl className="dl det">
            <dt>Studio</dt><dd><span className={`rm ${rc(b.room)}`}>{ROOMS[b.room].name}</span></dd>
            <dt>Service</dt><dd>{b.svcName}</dd>
            <dt>Date</dt><dd>{fD(b.date)}</dd>
            <dt>Time</dt><dd>{fT(b.start)} – {fTn(b.end)}</dd>
            <dt>Duration</dt><dd>{fH(b.end - b.start)}</dd>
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
                    <div className="hint">
                      {pdt(p.at)} · {p.by === 'admin' ? 'Entered by studio' : 'Sent by client'}
                    </div>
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
            <dt>Received (verified)</dt><dd><b>{inr(collected(b))}</b></dd>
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

          {showRec ? (
            <div className="recf">
              <h4>Record a payment</h4>
              <p className="hint">
                For cash at the studio, or a transfer you&apos;ve already checked. It counts as received straight away.
              </p>
              <div className="two">
                <div className="f">
                  <label htmlFor="r-amt">Amount (₹)</label>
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
              <span className="err">{recErr}</span>
              <div className="acts">
                <button className="btn sm" type="button" disabled={busy} onClick={saveRec}>Save payment</button>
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
