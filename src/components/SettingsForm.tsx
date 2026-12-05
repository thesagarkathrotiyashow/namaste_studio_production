'use client';

import { useEffect, useState } from 'react';
import * as api from '@/lib/client';
import { uid } from '@/lib/format';
import type { Admin, Settings } from '@/lib/types';

type Props = {
  settings: Settings;
  admin: Admin;
  onSaved: (s: Settings) => void;
};

const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

/** Settings and prices. An admin can change everything here except the
    payment accounts: those are a super admin's to set. */
export default function SettingsForm({ settings, admin, onSaved }: Props) {
  const canEditUpi = admin.role === 'super_admin';
  const [S, setS] = useState<Settings>(() => clone(settings));
  const [msg, setMsg] = useState('');
  const [bad, setBad] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { setS(clone(settings)); }, [settings]);

  const touch = () => { setMsg('Not saved yet. Press Save settings to keep these changes.'); setBad(false); };
  const edit = (fn: (draft: Settings) => void) => {
    setS((prev) => { const next = clone(prev); fn(next); return next; });
    touch();
  };

  const genCode = () => {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let c = '';
    do {
      c = 'NPS';
      for (let i = 0; i < 5; i++) c += A[Math.floor(Math.random() * A.length)];
    } while (S.promos.some((p) => p.code === c));
    return c;
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.saveSettings(S);
      onSaved(res.settings);
      setS(clone(res.settings));
      setMsg('Saved. New bookings use these prices.');
      setBad(false);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Could not save.');
      setBad(true);
    } finally {
      setSaving(false);
    }
  }

  const allServices = [...S.studioSvc, ...S.outdoorSvc];

  return (
    <section>
      <div className="sw">
        <div className="head"><h2>Settings and prices</h2></div>
        <form onSubmit={save} noValidate>
          <fieldset>
            <legend>Studio details</legend>
            <div className="two">
              <div className="f">
                <label htmlFor="s-studio">Studio name</label>
                <input id="s-studio" value={S.studio} onChange={(e) => edit((d) => { d.studio = e.target.value; })} />
              </div>
              <div className="f">
                <label htmlFor="s-phone">Contact number</label>
                <input id="s-phone" type="tel" value={S.phone} onChange={(e) => edit((d) => { d.phone = e.target.value; })} />
              </div>
            </div>
            <div className="f">
              <label htmlFor="s-addr">Studio address</label>
              <textarea id="s-addr" value={S.address} onChange={(e) => edit((d) => { d.address = e.target.value; })} />
            </div>
            <div className="f">
              <label htmlFor="s-map">Google Maps link</label>
              <input id="s-map" type="url" value={S.map} onChange={(e) => edit((d) => { d.map = e.target.value; })} />
            </div>
            <div className="f" style={{ maxWidth: 320 }}>
              <label htmlFor="s-gb">Drive space needed per 1 hour of shoot (GB)</label>
              <input id="s-gb" type="number" min="1" step="1" value={S.gbPerHour}
                onChange={(e) => edit((d) => { d.gbPerHour = e.target.value === '' ? NaN : parseFloat(e.target.value); })} />
            </div>
          </fieldset>

          <fieldset>
            <legend>Studio services, price per hour</legend>
            <div className="scroll">
              <table className="ptab">
                <thead>
                  <tr><th>Service</th><th>Aura Studio, ₹/hr</th><th>Void Studio, ₹/hr</th><th /></tr>
                </thead>
                <tbody>
                  {S.studioSvc.map((s, i) => (
                    <tr key={s.id}>
                      <td className="nm">
                        <input value={s.name} aria-label="Service name" placeholder="New service name"
                          onChange={(e) => edit((d) => { d.studioSvc[i].name = e.target.value; })} />
                      </td>
                      <td>
                        <input type="number" min="0" step="1" inputMode="decimal" aria-label="Aura price" value={s.aura}
                          onChange={(e) => edit((d) => { d.studioSvc[i].aura = e.target.value === '' ? NaN : parseFloat(e.target.value); })} />
                      </td>
                      <td>
                        <input type="number" min="0" step="1" inputMode="decimal" aria-label="Void price" value={s.void}
                          onChange={(e) => edit((d) => { d.studioSvc[i].void = e.target.value === '' ? NaN : parseFloat(e.target.value); })} />
                      </td>
                      <td className="x">
                        <button type="button" className="del" aria-label="Remove row" disabled={S.studioSvc.length <= 1}
                          onClick={() => edit((d) => { d.studioSvc.splice(i, 1); })}>×</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="mini addrow" type="button"
              onClick={() => edit((d) => { d.studioSvc.push({ id: uid('s'), name: '', aura: 0, void: 0 }); })}>
              + Add studio service
            </button>
          </fieldset>

          <fieldset>
            <legend>Outdoor services</legend>
            <div className="scroll">
              <table className="ptab">
                <thead><tr><th>Service</th><th>Price, ₹</th><th>Charged</th><th /></tr></thead>
                <tbody>
                  {S.outdoorSvc.map((s, i) => (
                    <tr key={s.id}>
                      <td className="nm">
                        <input value={s.name} aria-label="Service name" placeholder="New service name"
                          onChange={(e) => edit((d) => { d.outdoorSvc[i].name = e.target.value; })} />
                      </td>
                      <td>
                        <input type="number" min="0" step="1" inputMode="decimal" aria-label="Price" value={s.price}
                          onChange={(e) => edit((d) => { d.outdoorSvc[i].price = e.target.value === '' ? NaN : parseFloat(e.target.value); })} />
                      </td>
                      <td>
                        <select value={s.unit} aria-label="How it is charged"
                          onChange={(e) => edit((d) => { d.outdoorSvc[i].unit = e.target.value as 'hour' | 'fixed'; })}>
                          <option value="hour">Per hour</option>
                          <option value="fixed">Fixed price</option>
                        </select>
                      </td>
                      <td className="x">
                        <button type="button" className="del" aria-label="Remove row" disabled={S.outdoorSvc.length <= 1}
                          onClick={() => edit((d) => { d.outdoorSvc.splice(i, 1); })}>×</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="mini addrow" type="button"
              onClick={() => edit((d) => { d.outdoorSvc.push({ id: uid('o'), name: '', price: 0, unit: 'hour' }); })}>
              + Add outdoor service
            </button>
          </fieldset>

          <fieldset>
            <legend>Add-ons</legend>
            <div className="scroll">
              <table className="ptab">
                {S.addons.length ? (
                  <>
                    <thead><tr><th>Add-on</th><th>Price, ₹</th><th /></tr></thead>
                    <tbody>
                      {S.addons.map((a, i) => (
                        <tr key={a.id}>
                          <td className="nm">
                            <input value={a.name} aria-label="Add-on name" placeholder="New add-on name"
                              onChange={(e) => edit((d) => { d.addons[i].name = e.target.value; })} />
                          </td>
                          <td>
                            <input type="number" min="0" step="1" inputMode="decimal" aria-label="Price" value={a.price}
                              onChange={(e) => edit((d) => { d.addons[i].price = e.target.value === '' ? NaN : parseFloat(e.target.value); })} />
                          </td>
                          <td className="x">
                            <button type="button" className="del" aria-label="Remove row"
                              onClick={() => edit((d) => { d.addons.splice(i, 1); })}>×</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                ) : (
                  <tbody><tr><td className="hint">No add-ons yet.</td></tr></tbody>
                )}
              </table>
            </div>
            <button className="mini addrow" type="button"
              onClick={() => edit((d) => { d.addons.push({ id: uid('a'), name: '', price: 0 }); })}>
              + Add add-on
            </button>
          </fieldset>

          <fieldset>
            <legend>Editing</legend>
            <div className="scroll">
              <table className="ptab">
                {S.editing.length ? (
                  <>
                    <thead><tr><th>Editing service</th><th>Price, ₹</th><th>Charged per</th><th /></tr></thead>
                    <tbody>
                      {S.editing.map((a, i) => (
                        <tr key={a.id}>
                          <td className="nm">
                            <input value={a.name} aria-label="Editing name" placeholder="New editing service"
                              onChange={(e) => edit((d) => { d.editing[i].name = e.target.value; })} />
                          </td>
                          <td>
                            <input type="number" min="0" step="1" inputMode="decimal" aria-label="Price" value={a.price}
                              onChange={(e) => edit((d) => { d.editing[i].price = e.target.value === '' ? NaN : parseFloat(e.target.value); })} />
                          </td>
                          <td>
                            <select value={a.unit} aria-label="Charged per"
                              onChange={(e) => edit((d) => { d.editing[i].unit = e.target.value as 'item' | 'minute' | 'reel'; })}>
                              <option value="item">Item</option>
                              <option value="minute">Minute</option>
                              <option value="reel">Reel</option>
                            </select>
                          </td>
                          <td className="x">
                            <button type="button" className="del" aria-label="Remove row"
                              onClick={() => edit((d) => { d.editing.splice(i, 1); })}>×</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                ) : (
                  <tbody><tr><td className="hint">No editing services yet.</td></tr></tbody>
                )}
              </table>
            </div>
            <button className="mini addrow" type="button"
              onClick={() => edit((d) => { d.editing.push({ id: uid('e'), name: '', price: 0, unit: 'item' }); })}>
              + Add editing service
            </button>
          </fieldset>

          <fieldset>
            <legend>Full-payment discount</legend>
            <p className="hint" style={{ margin: '-6px 0 12px' }}>
              Clients who pay the whole amount at once get this discount, except on the services you tick below.
              Set it to 0 for no discount.
            </p>
            <div className="two" style={{ maxWidth: 520 }}>
              <div className="f">
                <label htmlFor="s-fpt">Discount type</label>
                <select id="s-fpt" value={S.fullPay.type}
                  onChange={(e) => edit((d) => { d.fullPay.type = e.target.value as 'amt' | 'pct'; })}>
                  <option value="amt">Amount ₹</option>
                  <option value="pct">Percent %</option>
                </select>
              </div>
              <div className="f">
                <label htmlFor="s-fpv">Discount</label>
                <input id="s-fpv" type="number" min="0" step="any" inputMode="decimal" value={S.fullPay.value}
                  onChange={(e) => edit((d) => { d.fullPay.value = e.target.value === '' ? NaN : parseFloat(e.target.value); })} />
              </div>
            </div>
            <p className="lab" style={{ margin: '6px 0 4px' }}>Except these services (no full-payment discount)</p>
            <div className="fpx">
              {allServices.map((x) => (
                <label key={x.id}>
                  <input type="checkbox" checked={S.fullPay.except.includes(x.id)}
                    onChange={(e) => edit((d) => {
                      const set = new Set(d.fullPay.except);
                      if (e.target.checked) set.add(x.id); else set.delete(x.id);
                      d.fullPay.except = [...set];
                    })} />
                  {x.name || 'New service'}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Promo codes</legend>
            <p className="hint" style={{ margin: '-6px 0 10px' }}>
              Clients type these on their booking page before paying. New codes are generated for you, and you can change them.
            </p>
            <div className="scroll">
              <table className="ptab">
                {S.promos.length ? (
                  <>
                    <thead>
                      <tr><th>Promo code</th><th>Discount type</th><th>Discount</th><th>Active</th><th /><th /></tr>
                    </thead>
                    <tbody>
                      {S.promos.map((p, i) => (
                        <tr key={p.id}>
                          <td className="nm">
                            <input value={p.code} aria-label="Promo code"
                              onChange={(e) => edit((d) => { d.promos[i].code = e.target.value.toUpperCase().replace(/\s+/g, ''); })} />
                          </td>
                          <td>
                            <select value={p.type} aria-label="Discount type"
                              onChange={(e) => edit((d) => { d.promos[i].type = e.target.value as 'pct' | 'amt'; })}>
                              <option value="pct">Percent %</option>
                              <option value="amt">Amount ₹</option>
                            </select>
                          </td>
                          <td>
                            <input type="number" min="0" step="any" inputMode="decimal" aria-label="Discount value" value={p.value}
                              onChange={(e) => edit((d) => { d.promos[i].value = e.target.value === '' ? NaN : parseFloat(e.target.value); })} />
                          </td>
                          <td>
                            <input type="checkbox" checked={p.active} aria-label="Active"
                              onChange={(e) => edit((d) => { d.promos[i].active = e.target.checked; })} />
                          </td>
                          <td>
                            <button type="button" className="mini" style={{ margin: 0 }}
                              onClick={() => edit((d) => { d.promos[i].code = genCode(); })}>New code</button>
                          </td>
                          <td className="x">
                            <button type="button" className="del" aria-label="Remove row"
                              onClick={() => edit((d) => { d.promos.splice(i, 1); })}>×</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                ) : (
                  <tbody><tr><td className="hint">No promo codes yet.</td></tr></tbody>
                )}
              </table>
            </div>
            <button className="mini addrow" type="button"
              onClick={() => edit((d) => { d.promos.push({ id: uid('p'), code: genCode(), type: 'pct', value: 10, active: true }); })}>
              + Generate promo code
            </button>
          </fieldset>

          <fieldset>
            <legend>Payments</legend>
            {!canEditUpi && (
              <p className="locked">
                <span aria-hidden="true">🔒</span>
                <span>
                  The payment accounts can only be changed by a super admin. Everything else on this page is yours to edit.
                </span>
              </p>
            )}

            <p className="lab" style={{ margin: '8px 0 8px' }}>Without GST</p>
            <div className="two">
              <div className="f">
                <label htmlFor="s-u0">UPI ID</label>
                <input id="s-u0" autoComplete="off" value={S.upi0} disabled={!canEditUpi}
                  onChange={(e) => edit((d) => { d.upi0 = e.target.value; })} />
              </div>
              <div className="f">
                <label htmlFor="s-n0">Name on the QR</label>
                <input id="s-n0" value={S.pn0} disabled={!canEditUpi}
                  onChange={(e) => edit((d) => { d.pn0 = e.target.value; })} />
              </div>
            </div>

            <p className="lab" style={{ margin: '8px 0 8px' }}>With GST</p>
            <div className="two">
              <div className="f">
                <label htmlFor="s-u1">UPI ID</label>
                <input id="s-u1" placeholder="business@okaxis" autoComplete="off" value={S.upi1} disabled={!canEditUpi}
                  onChange={(e) => edit((d) => { d.upi1 = e.target.value; })} />
              </div>
              <div className="f">
                <label htmlFor="s-n1">Name on the QR</label>
                <input id="s-n1" value={S.pn1} disabled={!canEditUpi}
                  onChange={(e) => edit((d) => { d.pn1 = e.target.value; })} />
              </div>
            </div>
          </fieldset>

          <div className="acts">
            <button className="btn" type="submit" disabled={saving}>
              {saving ? <><span className="spin" /> Saving…</> : 'Save settings'}
            </button>
          </div>
          <p className={`hint${bad ? ' err' : ''}`} aria-live="polite" style={{ marginTop: 12 }}>{msg}</p>
        </form>
      </div>
    </section>
  );
}
