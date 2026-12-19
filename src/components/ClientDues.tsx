'use client';

/* Everything one client still owes, in one place.

   Opened from the client's name in the bookings table and from the Client
   section of a booking drawer. Reads the bookings already in memory, so it
   makes no network call of its own: the list is exactly what the desk is
   showing, never a stale copy. */

import { useEffect, useMemo, useState } from 'react';
import { fD, fH, fT, fTn, inr, ROOMS, rc } from '@/lib/format';
import { bookingSessions, calc, clientDues, collected, confirmed } from '@/lib/money';
import { stPill } from '@/lib/render';
import { bookingLink } from '@/lib/site';
import { waBalLink, waDuesLink } from '@/lib/wa';
import type { Booking, Settings } from '@/lib/types';

type Props = {
  mobile: string;
  name: string;
  allBookings: Booking[];
  settings: Settings;
  onOpenBooking: (id: string) => void;
  onClose: () => void;
};

export default function ClientDues({
  mobile, name, allBookings, settings: S, onOpenBooking, onClose,
}: Props) {
  const [copied, setCopied] = useState('');

  const rows = useMemo(() => clientDues(allBookings, mobile), [allBookings, mobile]);
  const total = useMemo(() => rows.reduce((s, x) => s + x.dueAmt, 0), [rows]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
    } catch {
      setCopied('Copying is blocked here');
    }
    setTimeout(() => setCopied(''), 3000);
  }

  const copyAll = () =>
    copy(
      rows.map(({ booking: b, dueAmt }) => `${b.id} — ${inr(dueAmt)} — ${bookingLink(b.link)}`).join('\n'),
      'All links copied',
    );

  return (
    <div className="cdwrap" role="dialog" aria-modal="true" aria-label={`Pending payments for ${name}`}>
      <div className="cdback" onClick={onClose} />
      <div className="cdpanel">
        <div className="cdhead">
          <div>
            <h3>{name}</h3>
            <p className="hint">{mobile}</p>
          </div>
          <button className="mini" type="button" onClick={onClose} aria-label="Close">Close</button>
        </div>

        {copied && <div className="dnote" role="status"><span>{copied}</span></div>}

        {rows.length === 0 ? (
          <p className="hint cdempty">
            Nothing pending. Every booking for this client is either fully paid or cancelled.
          </p>
        ) : (
          <>
            <div className="cdsum">
              <span>
                <small>{rows.length === 1 ? '1 booking pending' : `${rows.length} bookings pending`}</small>
                <b>{inr(total)}</b>
              </span>
            </div>

            <div className="cdlist">
              {rows.map(({ booking: b, dueAmt }) => {
                const c = calc(b);
                const ss = bookingSessions(b);
                return (
                  <div className="cdrow" key={b.id}>
                    <div className="cdmain">
                      <button type="button" className="idb" onClick={() => onOpenBooking(b.id)}>{b.id}</button>
                      <div className="cdslots">
                        {ss.map((s, i) => (
                          <div key={s.id || i}>
                            <span className={`rm ${rc(s.room)}`}>{ROOMS[s.room].s}</span>{' '}
                            <span className="hint">
                              {fD(s.date)} · {fT(s.start)}–{fTn(s.end)} ({fH(s.end - s.start)})
                            </span>
                          </div>
                        ))}
                      </div>
                      <div dangerouslySetInnerHTML={{ __html: stPill(b) }} />
                    </div>

                    <dl className="dl det cdmoney">
                      <dt>Total</dt><dd>{inr(c.total)}</dd>
                      <dt>Paid</dt><dd>{confirmed(b) ? inr(collected(b)) : '—'}</dd>
                      <dt>Pending</dt><dd><b>{inr(dueAmt)}</b></dd>
                    </dl>

                    <div className="acts">
                      <button type="button" className="mini" onClick={() => onOpenBooking(b.id)}>Open booking</button>
                      <button
                        type="button" className="mini"
                        onClick={() => copy(bookingLink(b.link), `Link for ${b.id} copied`)}
                      >
                        Copy link
                      </button>
                      <a
                        className="btn sm" href={waBalLink(S, b, dueAmt)} target="_blank" rel="noopener"
                      >
                        Send on WhatsApp
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="cdfoot">
              <div>
                <small>Total pending</small>
                <b>{inr(total)}</b>
              </div>
              <div className="acts">
                <button type="button" className="mini" onClick={copyAll}>Copy all links</button>
                <a
                  className="btn" href={waDuesLink(S, rows, mobile, name)} target="_blank" rel="noopener"
                >
                  {rows.length === 1 ? 'Send on WhatsApp' : 'Send all dues on WhatsApp'}
                </a>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
