'use client';

import { useEffect, useState } from 'react';
import * as api from '@/lib/client';
import { pdt } from '@/lib/format';
import { ADMIN_PATH, siteUrl } from '@/lib/site';
import type { Admin } from '@/lib/types';

/** A password that is easy to read out and hard to guess. */
function suggestPassword(): string {
  const words = ['studio', 'podcast', 'camera', 'mumbai', 'orange', 'record', 'window', 'filter',
    'lantern', 'morning', 'quartz', 'ribbon', 'sunset', 'tripod', 'velvet'];
  const pick = () => words[Math.floor(Math.random() * words.length)];
  const n = 10 + Math.floor(Math.random() * 90);
  return `${pick()}-${pick()}-${n}`;
}

/** Who can sign in. Only a super admin can add someone, switch access off,
    or set a new password. */
export default function People({ admin, notify }: { admin: Admin; notify: (t: string, bad?: boolean) => void }) {
  const canManage = admin.role === 'super_admin';
  const [list, setList] = useState<Admin[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'super_admin'>('admin');
  const [err, setErr] = useState('');

  const [pwFor, setPwFor] = useState<string | null>(null);
  const [newPw, setNewPw] = useState('');

  /* What to hand over after someone is added. The password is never stored,
     so this is the one moment it can be read — it goes as soon as the panel
     is closed or the page is left. */
  const [handover, setHandover] = useState<{ name: string; email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.loadAdmins()
      .then((r) => setList(r.admins))
      .catch((e) => notify(e instanceof Error ? e.message : 'Could not load the list.', true));
  }, [notify]);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await api.addAdmin({ name, email, password, role });
      const r = await api.loadAdmins();
      setList(r.admins);
      setHandover({ name: name.trim() || email, email: email.trim(), password });
      setCopied(false);
      setName(''); setEmail(''); setPassword(''); setRole('admin');
      notify(`${email} can now sign in.`);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not add that person.');
    } finally {
      setBusy(false);
    }
  }

  async function act(fn: () => Promise<{ admins: Admin[] }>, done: string) {
    setBusy(true);
    try {
      const r = await fn();
      setList(r.admins);
      notify(done);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'That did not work.', true);
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(id: string) {
    if (newPw.length < 10) { notify('Choose a password of at least 10 characters.', true); return; }
    await act(() => api.setAdminPassword(id, newPw), 'New password set. They will have to sign in again.');
    setPwFor(null);
    setNewPw('');
  }

  return (
    <section>
      <div className="sw">
        <div className="head"><h2>People with access</h2></div>

        {!canManage && (
          <p className="locked">
            <span aria-hidden="true">🔒</span>
            <span>Only a super admin can add people or change access. You can see the list here.</span>
          </p>
        )}

        {canManage && (
          <form onSubmit={add} noValidate>
            <fieldset>
              <legend>Give someone access</legend>
              <div className="two">
                <div className="f">
                  <label htmlFor="a-name">Name</label>
                  <input id="a-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
                </div>
                <div className="f">
                  <label htmlFor="a-email">Email</label>
                  <input id="a-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
                </div>
              </div>
              <div className="two">
                <div className="f">
                  <label htmlFor="a-pw">First password</label>
                  <div className="promo">
                    <input id="a-pw" type="text" value={password} onChange={(e) => setPassword(e.target.value)}
                      autoComplete="off" spellCheck={false} placeholder="At least 10 characters" />
                    <button className="btn ghost sm" type="button" onClick={() => setPassword(suggestPassword())}>
                      Suggest
                    </button>
                  </div>
                </div>
                <div className="f">
                  <label htmlFor="a-role">Role</label>
                  <select id="a-role" value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
                    <option value="admin">Admin</option>
                    <option value="super_admin">Super admin</option>
                  </select>
                </div>
              </div>
              <p className="hint" style={{ margin: '0 0 10px' }}>
                An admin runs the booking desk. A super admin can also add people and change the UPI IDs on
                Settings and prices. Once you add them, their sign-in details appear here for you to send over.
              </p>
              <span className="err">{err}</span>
              <div className="acts">
                <button className="btn" type="submit" disabled={busy}>
                  {busy ? <><span className="spin" /> Adding…</> : 'Add person'}
                </button>
              </div>
            </fieldset>
          </form>
        )}

        {handover && <Handover {...handover} onDone={() => setHandover(null)} copied={copied} setCopied={setCopied} />}

        <h3 style={{ marginTop: 10 }}>Everyone with an account</h3>
        {list === null ? (
          <p className="loading">Loading…</p>
        ) : (
          <div className="alist2">
            {list.map((a) => (
              <div className={`arow${a.active ? '' : ' off'}`} key={a.id}>
                <div>
                  <span className="nm">{a.name}</span>{' '}
                  <span className={`rolepill${a.role === 'super_admin' ? ' sup' : ''}`}>
                    {a.role === 'super_admin' ? 'Super admin' : 'Admin'}
                  </span>
                  {a.id === admin.id && <span className="rolepill">You</span>}
                  {!a.active && <span className="rolepill">Access off</span>}
                  <div className="hint">
                    {a.email} · {a.lastLoginAt ? `last signed in ${pdt(a.lastLoginAt)}` : 'has not signed in yet'}
                  </div>
                  {pwFor === a.id && (
                    <div className="two" style={{ marginTop: 10 }}>
                      <div className="f">
                        <label htmlFor={'pw-' + a.id}>New password</label>
                        <input id={'pw-' + a.id} type="password" value={newPw} autoComplete="new-password"
                          onChange={(e) => setNewPw(e.target.value)} placeholder="At least 10 characters" />
                      </div>
                      <div className="f" style={{ alignSelf: 'flex-end' }}>
                        <div className="acts">
                          <button className="btn sm" type="button" disabled={busy} onClick={() => savePassword(a.id)}>Save</button>
                          <button className="btn ghost sm" type="button" onClick={() => { setPwFor(null); setNewPw(''); }}>Cancel</button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {canManage && (
                  <div className="pacts">
                    <button className="mini" type="button" disabled={busy}
                      onClick={() => { setPwFor(pwFor === a.id ? null : a.id); setNewPw(''); }}>
                      Set password
                    </button>
                    {a.id !== admin.id && (
                      <>
                        <button className="mini" type="button" disabled={busy}
                          onClick={() => act(() => api.setAdminAccess(a.id, !a.active), a.active ? 'Access switched off.' : 'Access switched on.')}>
                          {a.active ? 'Switch access off' : 'Switch access on'}
                        </button>
                        <button className="mini" type="button" disabled={busy}
                          onClick={() => (armed === a.id ? act(() => api.removeAdmin(a.id), 'Account removed.') : setArmed(a.id))}>
                          {armed === a.id ? 'Tap again to remove' : 'Remove'}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** The one screen where a new person's password can still be read. It shows
    the exact message to send them, and nothing is kept once it is closed. */
function Handover({
  name, email, password, onDone, copied, setCopied,
}: {
  name: string;
  email: string;
  password: string;
  onDone: () => void;
  copied: boolean;
  setCopied: (v: boolean) => void;
}) {
  const url = siteUrl() + ADMIN_PATH;
  const message =
    `Hi ${name}, you now have access to the Namaste Production Studio booking desk.

` +
    `Sign in here: ${url}
` +
    `Email: ${email}
` +
    `Password: ${password}

` +
    `Please keep this to yourself, and tell me once you are in so we can change the password together.`;

  return (
    <div className="hand">
      <h3>Send these to {name}</h3>
      <p className="hint">
        This is the only time the password can be read. Send it, then close this panel.
      </p>
      <dl className="dl det">
        <dt>Sign in at</dt><dd><a href={url}>{url}</a></dd>
        <dt>Email</dt><dd>{email}</dd>
        <dt>Password</dt><dd><code>{password}</code></dd>
      </dl>
      <pre className="handmsg">{message}</pre>
      <div className="acts">
        <button
          className="btn sm" type="button"
          onClick={() => {
            navigator.clipboard?.writeText(message).then(() => setCopied(true), () => setCopied(false));
          }}
        >
          {copied ? 'Copied' : 'Copy the message'}
        </button>
        <a
          className="btn ghost sm"
          href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Your booking desk sign-in')}&body=${encodeURIComponent(message)}`}
        >
          Open in email
        </a>
        <button className="btn ghost sm" type="button" onClick={onDone}>Done, hide this</button>
      </div>
    </div>
  );
}
