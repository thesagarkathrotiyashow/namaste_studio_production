'use client';

import { useState } from 'react';
import * as api from '@/lib/client';
import { ADMIN_PATH } from '@/lib/site';

export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await api.login(email, password);
      window.location.href = ADMIN_PATH;
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not sign you in.');
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <form onSubmit={submit} noValidate>
        <div className="brand"><img src={'/logo.svg'} alt="" width={120} height={126} /></div>
        <h1>Booking desk</h1>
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
