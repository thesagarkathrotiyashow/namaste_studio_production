'use client';

import { useEffect, useRef, useState } from 'react';
import * as api from '@/lib/client';
import { ADMIN_PATH } from '@/lib/site';

/**
 * Two ways in, and the screen never says which one an address belongs to.
 *
 *   email  ->  code in your inbox  ->  in     a super admin; no password
 *   email + password               ->  in     an admin, with the password
 *                                             their super admin set
 */
type Mode = 'code' | 'password';

export default function LoginForm() {
  const [mode, setMode] = useState<Mode>('code');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Set once a code has been asked for; until then we are on the first screen.
  const [pending, setPending] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pending) codeRef.current?.focus();
  }, [pending]);

  const land = (r: api.LoginStep) => {
    if (r.step === 'in') {
      window.location.href = ADMIN_PATH;
      return;
    }
    setPending(r.pending);
    setSentTo(r.sentTo);
    setNote(r.already ? 'A code is already on its way. Check your email.' : '');
  };

  const say = (e: unknown, fallback: string) => setErr(e instanceof Error ? e.message : fallback);

  const clear = () => { setErr(''); setNote(''); };

  async function askForCode(e: React.FormEvent) {
    e.preventDefault();
    clear();
    setBusy(true);
    try {
      land(await api.askForCode(email));
    } catch (e2) {
      say(e2, 'Could not send you a code.');
    } finally {
      setBusy(false);
    }
  }

  async function signInWithPassword(e: React.FormEvent) {
    e.preventDefault();
    clear();
    setBusy(true);
    try {
      land(await api.login(email, password));
    } catch (e2) {
      say(e2, 'Could not sign you in.');
      setBusy(false);
    }
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    if (!pending) return;
    clear();
    setBusy(true);
    try {
      land(await api.sendCode(pending, code));
    } catch (e2) {
      say(e2, 'That code did not work.');
      setCode('');
      setBusy(false);
      codeRef.current?.focus();
    }
  }

  async function again() {
    if (!pending) return;
    clear();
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
    setPassword('');
    clear();
  };

  const swap = (to: Mode) => {
    setMode(to);
    setPassword('');
    clear();
  };

  const brand = (
    <>
      <div className="brand"><img src="/logo.svg" alt="" width={120} height={126} /></div>
      <h1>Booking desk</h1>
    </>
  );

  const emailField = (
    <div className="f">
      <label htmlFor="email">Email</label>
      <input id="email" type="email" autoComplete="username" value={email}
        onChange={(e) => setEmail(e.target.value)} />
    </div>
  );

  /* ---- typing in the code ---- */
  if (pending) {
    return (
      <div className="auth">
        <form onSubmit={submitCode} noValidate>
          {brand}
          <p className="hint" style={{ marginBottom: 18 }}>
            If <strong>{sentTo}</strong> can sign in, a six-digit code is on its way.
            It works for ten minutes.
          </p>

          <div className="f">
            <label htmlFor="code">Sign-in code</label>
            <input
              id="code" ref={codeRef} className="codein" value={code}
              inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              placeholder="000000"
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </div>

          <button className="btn" type="submit" disabled={busy || code.length !== 6}>
            {busy ? <><span className="spin" /> Checking…</> : 'Sign in'}
          </button>
          <span className="err">{err}</span>
          {note && <p className="hint" style={{ marginTop: 10 }}>{note}</p>}

          <p className="hint" style={{ marginTop: 16 }}>
            <button type="button" className="linkb" disabled={busy} onClick={again}>Send another</button>
            {' · '}
            <button type="button" className="linkb" disabled={busy} onClick={startOver}>Use a different email</button>
          </p>
        </form>
      </div>
    );
  }

  /* ---- an admin, with their password ---- */
  if (mode === 'password') {
    return (
      <div className="auth">
        <form onSubmit={signInWithPassword} noValidate>
          {brand}
          <p className="hint" style={{ marginBottom: 18 }}>
            The email and password your super admin set for you.
          </p>

          {emailField}
          <div className="f">
            <label htmlFor="password">Password</label>
            <input id="password" type="password" autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)} />
          </div>

          <button className="btn" type="submit" disabled={busy}>
            {busy ? <><span className="spin" /> Signing in…</> : 'Sign in'}
          </button>
          <span className="err">{err}</span>

          <p className="hint" style={{ marginTop: 16 }}>
            A super admin?{' '}
            <button type="button" className="linkb" onClick={() => swap('code')}>Get a code by email</button>
          </p>
        </form>
      </div>
    );
  }

  /* ---- a super admin, with no password at all ---- */
  return (
    <div className="auth">
      <form onSubmit={askForCode} noValidate>
        {brand}
        <p className="hint" style={{ marginBottom: 18 }}>
          Namaste Production Studio. Staff only.
        </p>

        {emailField}

        <button className="btn" type="submit" disabled={busy || !email.trim()}>
          {busy ? <><span className="spin" /> Sending…</> : 'Email me a code'}
        </button>
        <span className="err">{err}</span>

        <p className="hint" style={{ marginTop: 16 }}>
          Given a password instead?{' '}
          <button type="button" className="linkb" onClick={() => swap('password')}>Sign in with it</button>
        </p>
      </form>
    </div>
  );
}
