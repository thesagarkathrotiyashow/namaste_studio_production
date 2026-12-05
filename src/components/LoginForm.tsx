'use client';

import { useEffect, useRef, useState } from 'react';
import * as api from '@/lib/client';
import { ADMIN_PATH } from '@/lib/site';

/**
 * Signing in. An admin needs their email and password. A super admin — who can
 * move the payment accounts and hand out access — then types a six-digit code
 * sent to the address on their account.
 */
export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // Set once the code has been sent; until then we are on the first screen.
  const [pending, setPending] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pending) codeRef.current?.focus();
  }, [pending]);

  const done = (r: api.LoginStep) => {
    if (r.step === 'in') {
      window.location.href = ADMIN_PATH;
      return true;
    }
    setPending(r.pending);
    setSentTo(r.sentTo);
    return false;
  };

  const say = (e: unknown, fallback: string) =>
    setErr(e instanceof Error ? e.message : fallback);

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      if (!done(await api.login(email, password))) {
        setPassword('');
        setBusy(false);
      }
    } catch (e2) {
      say(e2, 'Could not sign you in.');
      setBusy(false);
    }
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    if (!pending) return;
    setErr('');
    setNote('');
    setBusy(true);
    try {
      done(await api.sendCode(pending, code));
    } catch (e2) {
      say(e2, 'That code did not work.');
      setCode('');
      setBusy(false);
      codeRef.current?.focus();
    }
  }

  async function again() {
    if (!pending) return;
    setErr('');
    setNote('');
    setBusy(true);
    try {
      const r = await api.codeAgain(pending);
      if (r.step === 'code') setNote('A new code is on its way.');
      setCode('');
    } catch (e2) {
      say(e2, 'Could not send another code.');
    } finally {
      setBusy(false);
      codeRef.current?.focus();
    }
  }

  const startOver = () => {
    setPending(null);
    setCode('');
    setErr('');
    setNote('');
    setPassword('');
  };

  const brand = (
    <>
      <div className="brand"><img src="/logo.svg" alt="" width={120} height={126} /></div>
      <h1>Booking desk</h1>
    </>
  );

  if (pending) {
    return (
      <div className="auth">
        <form onSubmit={submitCode} noValidate>
          {brand}
          <p className="hint" style={{ marginBottom: 18 }}>
            We sent a six-digit code to <strong>{sentTo}</strong>. It works for ten minutes.
          </p>

          <div className="f">
            <label htmlFor="code">Sign-in code</label>
            <input
              id="code" ref={codeRef} className="codein" value={code}
              inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              placeholder="000000" aria-describedby="codehelp"
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </div>

          <button className="btn" type="submit" disabled={busy || code.length !== 6}>
            {busy ? <><span className="spin" /> Checking…</> : 'Sign in'}
          </button>
          <span className="err">{err}</span>
          {note && <p className="hint" style={{ marginTop: 10 }}>{note}</p>}

          <p className="hint" id="codehelp" style={{ marginTop: 16 }}>
            No code yet?{' '}
            <button type="button" className="linkb" disabled={busy} onClick={again}>Send another</button>
            {' · '}
            <button type="button" className="linkb" disabled={busy} onClick={startOver}>Start again</button>
          </p>
        </form>
      </div>
    );
  }

  return (
    <div className="auth">
      <form onSubmit={submitPassword} noValidate>
        {brand}
        <p className="hint" style={{ marginBottom: 18 }}>Namaste Production Studio. Staff only.</p>

        <div className="f">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="username" value={email}
            onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="f">
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </div>

        <button className="btn" type="submit" disabled={busy}>
          {busy ? <><span className="spin" /> Signing in…</> : 'Sign in'}
        </button>
        <span className="err">{err}</span>
      </form>
    </div>
  );
}
