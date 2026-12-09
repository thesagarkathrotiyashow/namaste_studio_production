'use client';

import { useEffect, useRef, useState } from 'react';
import Qr from './Qr';
import { fD, fH, fT, fTn, inr, r2, ROOMS, rc } from '@/lib/format';
import { bookingSessions, upiAppLinks } from '@/lib/money';
import { renderLines } from '@/lib/render';
import * as api from '@/lib/client';
import type { PublicView } from '@/lib/public-view';

/** Shrinks a photo to about 520px before it leaves the phone, so the upload
    is small and the free storage tier lasts. */
const shrink = (f: File): Promise<string> =>
  new Promise((res, rej) => {
    const img = new Image();
    const u = URL.createObjectURL(f);
    img.onload = () => {
      const k = Math.min(1, 520 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k);
      cv.height = Math.round(img.height * k);
      cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(u);
      res(cv.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('That image could not be read.')); };
    img.src = u;
  });

const TICK = (
  <div className="tick">
    <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  </div>
);
const CLOCK = (
  <div className="tick wait">
    <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" />
    </svg>
  </div>
);

/** `link` is the client's secret link, "<id>-<token>". */
export default function ClientPage({
  link,
  initial,
  notFound,
}: {
  link: string;
  initial?: PublicView;
  notFound?: boolean;
}) {
  const [view, setView] = useState<PublicView | null>(initial ?? null);
  const [loadError, setLoadError] = useState(
    notFound ? 'This link is not valid. Please check the message we sent you, or call the studio.' : '',
  );
  const [choice, setChoice] = useState<'full' | 'half' | null>(null);
  const [file, setFile] = useState<{ f: File; url: string } | null>(null);
  const [fileErr, setFileErr] = useState('');
  const [promoText, setPromoText] = useState('');
  const [promoErr, setPromoErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [platform, setPlatform] = useState<'android' | 'ios' | 'desktop'>('desktop');
  const payRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/i.test(ua)) setPlatform('ios');
    else if (/Android/i.test(ua)) setPlatform('android');
    else setPlatform('desktop');
  }, []);

  useEffect(() => {
    if (initial || notFound) return;
    api.loadPublic(link)
      .then((r) => setView(r.view))
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'We could not find that booking.'));
  }, [link, initial, notFound]);

  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

  if (loadError) {
    return (
      <main>
        <div className="cw">
          <div className="brand"><img src={'/logo.svg'} alt="" width={150} height={157} /></div>
          <div className="card ctr"><h2>We could not find that booking</h2><p className="hint">{loadError}</p></div>
        </div>
      </main>
    );
  }
  if (!view) return <main><p className="loading">Loading your booking…</p></main>;

  const { booking: b, amounts: c, studio, pay, state } = view;
  const R = ROOMS[b.room];
  const sessions = bookingSessions(b);
  const allOutdoor = sessions.every((s) => s.room === 'outdoor');
  const later = allOutdoor ? 'on the shoot day' : 'at the studio';
  const phoneHref = studio.phone.replace(/[^\d+]/g, '');
  const waHref = phoneHref.replace(/^\+/, '');

  const contact = (
    <p className="hint" style={{ marginTop: 14 }}>
      Questions? Call <a href={`tel:${phoneHref}`}>{studio.phone}</a> or{' '}
      <a href={`https://wa.me/${waHref}`} target="_blank" rel="noopener">message us on WhatsApp</a>.
    </p>
  );

  const brand = (
    <>
      <div className="brand"><img src={'/logo.svg'} alt={studio.name} width={150} height={157} /></div>
    </>
  );

  const details = (
    <dl className="dl det">
      <dt>Booking ID</dt><dd>{b.id}</dd>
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
          <dt>Studio</dt><dd><span className={`rm ${rc(b.room)}`}>{R.name}</span></dd>
          <dt>Service</dt><dd>{b.svcName}</dd>
          <dt>Date</dt><dd>{fD(b.date)}</dd>
          <dt>Time</dt><dd>{fT(b.start)} – {fTn(b.end)}</dd>
          <dt>Duration</dt><dd>{fH(b.end - b.start)}</dd>
        </>
      )}
      <dt>Name</dt><dd>{b.name}</dd>
      <dt>Mobile</dt><dd>{b.mobile}</dd>
      {b.email && <><dt>Email</dt><dd>{b.email}</dd></>}
    </dl>
  );

  const location = allOutdoor ? (
    <div className="card">
      <h3>Location</h3>
      <p style={{ margin: 0 }}>Outdoor shoot at the location you shared with our team.</p>
      {contact}
    </div>
  ) : (
    <div className="card">
      <h3>Studio address</h3>
      <p className="addr">{studio.address}</p>
      {/^https:\/\//.test(studio.map) && (
        <a className="btn ghost sm" href={studio.map} target="_blank" rel="noopener">Open in Google Maps</a>
      )}
      {contact}
    </div>
  );

  const tail = (
    <>
      <div className="card"><h3>Booking details</h3>{details}</div>
      {location}
      <div className="card">
        <h3>Your order</h3>
        <div dangerouslySetInnerHTML={{ __html: renderLines({ ...b, promo: b.promo ?? null }, c) }} />
      </div>
    </>
  );

  if (state === 'cancelled') {
    return (
      <main><div className="cw">{brand}
        <div className="card ctr"><h2>This booking was cancelled</h2>{contact}</div>
      </div></main>
    );
  }

  /* ---- actions ---- */
  async function applyPromo() {
    const code = promoText.trim();
    if (!code) { setPromoErr('Type a promo code first.'); return; }
    setPromoErr('');
    setBusy(true);
    try {
      const r = await api.applyPromo(link, code);
      setView(r.view);
      setPromoText('');
    } catch (e) {
      setPromoErr(e instanceof Error ? e.message : 'That code did not work.');
    } finally {
      setBusy(false);
    }
  }

  async function dropPromo() {
    setBusy(true);
    try {
      setView((await api.removePromo(link)).view);
    } catch (e) {
      setPromoErr(e instanceof Error ? e.message : 'Could not remove the code.');
    } finally {
      setBusy(false);
    }
  }

  async function submitPay() {
    if (!file) return;
    const isBalance = state === 'confirmed';
    if (!isBalance && !choice) return;
    setFileErr('');
    setBusy(true);
    try {
      const shot = await shrink(file.f);
      const r = await api.submitPayment(link, { choice: isBalance ? null : choice, shot });
      setFile(null);
      setChoice(null);
      setView(r.view);
      window.scrollTo(0, 0);
    } catch (e) {
      setFileErr(e instanceof Error ? e.message : 'That did not go through. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const uploadCard = (n: number, label: string) => (
    <div className="card">
      <h3>{n}. Upload your payment screenshot</h3>
      <label className="drop" htmlFor="file">
        {file
          ? <img src={file.url} alt="Your payment screenshot" />
          : <strong>Tap to choose a screenshot</strong>}
        <span className="hint">{file ? file.f.name + ' · tap to change' : 'JPG or PNG from your gallery'}</span>
        <input
          id="file" type="file" accept="image/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            if (!f.type.startsWith('image/')) { setFileErr('Please choose an image.'); return; }
            setFileErr('');
            if (file) URL.revokeObjectURL(file.url);
            setFile({ f, url: URL.createObjectURL(f) });
          }}
        />
      </label>
      <span className="err">{fileErr}</span>
      <button className="btn" type="button" style={{ width: '100%', marginTop: 14 }}
        disabled={!file || busy} onClick={submitPay}>
        {busy ? <><span className="spin" /> Submitting…</> : label}
      </button>
    </div>
  );

  const qrBlock = (amount: number, upiHref: string) => {
    if (!pay.upi) {
      return <p className="warn">The studio hasn&apos;t added a UPI ID for this payment yet. Please call {studio.phone}.</p>;
    }
    const apps = upiAppLinks(upiHref);
    const links = platform === 'ios' ? apps.ios : apps.android;

    async function copyUpi() {
      try {
        await navigator.clipboard.writeText(pay.upi);
        setCopiedUpi(true);
        setTimeout(() => setCopiedUpi(false), 3000);
      } catch {
        setCopiedUpi(false);
      }
    }

    return (
      <div className="qr">
        <Qr value={upiHref} />
        <div className="big">{inr(amount)}</div>
        <p style={{ margin: 0 }}>to <strong>{pay.pn}</strong></p>
        <div className="upicopy">
          <span className="hint">{pay.upi}</span>
          <button type="button" className="mini" style={{ margin: 0 }} onClick={copyUpi}>
            {copiedUpi ? 'Copied UPI ID' : 'Copy UPI ID'}
          </button>
        </div>

        {platform !== 'desktop' ? (
          <div className="upiapps">
            <span className="hint">Tap to open your UPI app directly:</span>
            <div className="upibtns">
              <a className="btn sm ghost" href={links.gpay}>Google Pay</a>
              <a className="btn sm ghost" href={links.phonepe}>PhonePe</a>
              <a className="btn sm ghost" href={links.paytm}>Paytm</a>
              {platform === 'android' && (
                <a className="btn sm" href={apps.generic}>Other UPI app</a>
              )}
            </div>
            <span className="hint">
              If a direct app button doesn&apos;t respond, copy the UPI ID above or scan the QR from your UPI app.
            </span>
          </div>
        ) : (
          <p className="hint" style={{ marginTop: 6 }}>
            Scan this QR with GPay, PhonePe, Paytm or any UPI app on your phone.
          </p>
        )}
      </div>
    );
  };

  const waiting = (title: string) => (
    <div className="card okc">
      {CLOCK}
      <h2 className="wt">{title}</h2>
      <p>Thank you, {b.name}. We&apos;ve received your payment screenshot for <strong>{inr(view.pendingAmount)}</strong>.</p>
      <p className="hint">We&apos;ll check it and confirm your booking shortly. You&apos;ll get a message on WhatsApp.</p>
    </div>
  );

  const rejected = b.rejected ? (
    <p className="warn">We couldn&apos;t find your last payment. Please check it and try again, or call {studio.phone}.</p>
  ) : null;

  const driveCard = view.drive ? (
    <div className="card drive">
      <h3>Before your shoot</h3>
      {view.drive.map((t, i) => <p key={i}><strong>{t}</strong></p>)}
    </div>
  ) : null;

  /* ---- already confirmed ---- */
  if (state === 'confirmed') {
    const bal = c.balance;
    return (
      <main><div className="cw">
        {brand}
        <div className="card okc">
          {TICK}
          <h2>Booking confirmed</h2>
          {bal ? (
            <>
              <p>Thank you, {b.name}. We&apos;ve received {inr(c.collected)}.</p>
              <p className="hint">Pending: <strong>{inr(bal)}</strong>. You can pay it below now, or {later}.</p>
            </>
          ) : (
            <>
              <p>Thank you, {b.name}. Your booking is fully paid ({inr(c.collected)}).</p>
              <p className="hint">See you on {fD(b.date)}, {fT(b.start)} – {fTn(b.end)}.</p>
            </>
          )}
        </div>
        {driveCard}
        {bal > 0 && (
          <>
            {rejected}
            <div className="card" ref={payRef}>
              <h3>1. Pay the remaining amount</h3>
              {qrBlock(bal, pay.links.balance)}
            </div>
            {uploadCard(2, 'Submit payment screenshot')}
          </>
        )}
        {tail}
      </div></main>
    );
  }

  /* ---- a screenshot is waiting to be checked ---- */
  if (state === 'checking') {
    return <main><div className="cw">{brand}{waiting('Payment receipt received')}{tail}</div></main>;
  }

  /* ---- nothing paid yet ---- */
  const amount = choice === 'full' ? c.full : choice === 'half' ? c.half : null;

  return (
    <main><div className="cw">
      {brand}
      <h2 className="ctr">Namaste, {b.name}</h2>
      <p className="hint ctr" style={{ marginBottom: 22 }}>Here&apos;s your booking at {studio.name}.</p>
      {rejected}

      <div className="card"><h3>Booking details</h3>{details}</div>
      {location}
      <div className="card">
        <h3>Your order</h3>
        <div dangerouslySetInnerHTML={{ __html: renderLines({ ...b, promo: b.promo ?? null }, c) }} />
      </div>

      {view.canUsePromo && (
        <div className="card">
          <h3>Promo code</h3>
          {b.promo ? (
            <div className="pok">
              <span>{b.promo.code} applied. You save {inr(c.promo)}.</span>
              <button type="button" className="linkb" disabled={busy} onClick={dropPromo}>Remove</button>
            </div>
          ) : (
            <>
              <p className="hint">Have a promo code? Apply it before you pay.</p>
              <div className="promo">
                <input
                  placeholder="Enter promo code" autoComplete="off" aria-label="Promo code" maxLength={20}
                  value={promoText}
                  onChange={(e) => setPromoText(e.target.value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyPromo(); } }}
                />
                <button type="button" className="btn sm" disabled={busy} onClick={applyPromo}>Apply</button>
              </div>
              <span className="err">{promoErr}</span>
            </>
          )}
        </div>
      )}

      <div className="card">
        <h3>1. Choose how to pay</h3>
        <div className="opts" role="radiogroup" aria-label="Payment option">
          {([
            ['full', 'Pay full amount', c.off ? `Save ${inr(c.off)} when you pay in full` : 'Pay everything now', c.full],
            ['half', 'Pay half now', `Pay the remaining ${inr(r2(c.total - c.half))} ${later}`, c.half],
          ] as const).map(([k, title, sub, amt]) => (
            <button
              key={k} type="button" className="opt-b" role="radio" aria-checked={choice === k}
              onClick={() => {
                setChoice(k);
                setTimeout(() => payRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
              }}
            >
              <span className="dot" />
              <strong>{title}</strong>
              <span className="amt">{inr(amt)}</span>
              <small>{sub}</small>
            </button>
          ))}
        </div>
      </div>

      {amount !== null && (
        <>
          <div className="card" ref={payRef}>
            <h3>2. Scan and pay</h3>
            {qrBlock(amount, choice === 'full' ? pay.links.full : pay.links.half)}
          </div>
          {uploadCard(3, 'Submit payment screenshot')}
        </>
      )}
    </div></main>
  );
}
