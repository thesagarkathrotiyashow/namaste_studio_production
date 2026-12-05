/* Checks the Settings and prices form. Same rules the preview used. */

import { DEFAULT_SETTINGS } from './defaults';
import { UPI_FIELDS, type Settings } from './types';

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const n0 = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : NaN;
};
const okUpi = (v: string) => !v || /^[A-Za-z0-9.\-_]{2,}@[A-Za-z]{2,}$/.test(v);

export type SettingsParsed = { ok: true; settings: Settings } | { ok: false; error: string };

export function parseSettings(input: unknown, current: Settings, canEditUpi: boolean): SettingsParsed {
  const raw = (input ?? {}) as Record<string, unknown>;
  const S: Settings = { ...DEFAULT_SETTINGS, ...current };

  S.v = DEFAULT_SETTINGS.v;
  S.studio = str(raw.studio) || current.studio;
  S.phone = str(raw.phone) || current.phone;
  S.address = str(raw.address);
  S.map = str(raw.map);

  const gb = n0(raw.gbPerHour);
  if (!(gb >= 1)) return { ok: false, error: 'Drive space per hour should be at least 1 GB.' };
  S.gbPerHour = gb;

  if (S.map && !/^https:\/\//.test(S.map)) {
    return { ok: false, error: 'The Google Maps link should start with https://' };
  }

  /* --- studio services --- */
  const studioSvc = Array.isArray(raw.studioSvc) ? (raw.studioSvc as Record<string, unknown>[]) : [];
  if (!studioSvc.length) return { ok: false, error: 'Keep at least one studio service.' };
  S.studioSvc = [];
  for (const r of studioSvc) {
    const name = str(r.name);
    if (!name) return { ok: false, error: 'Every service and add-on needs a name.' };
    const aura = n0(r.aura), vd = n0(r.void);
    if (!(aura >= 0) || !(vd >= 0)) return { ok: false, error: 'Prices and discounts must be 0 or more.' };
    S.studioSvc.push({ id: str(r.id) || 's' + S.studioSvc.length, name, aura, void: vd });
  }

  /* --- outdoor services --- */
  const outdoorSvc = Array.isArray(raw.outdoorSvc) ? (raw.outdoorSvc as Record<string, unknown>[]) : [];
  if (!outdoorSvc.length) return { ok: false, error: 'Keep at least one outdoor service.' };
  S.outdoorSvc = [];
  for (const r of outdoorSvc) {
    const name = str(r.name);
    if (!name) return { ok: false, error: 'Every service and add-on needs a name.' };
    const price = n0(r.price);
    if (!(price >= 0)) return { ok: false, error: 'Prices and discounts must be 0 or more.' };
    S.outdoorSvc.push({
      id: str(r.id) || 'o' + S.outdoorSvc.length,
      name, price,
      unit: r.unit === 'fixed' ? 'fixed' : 'hour',
    });
  }

  /* --- add-ons --- */
  S.addons = [];
  for (const r of (Array.isArray(raw.addons) ? raw.addons : []) as Record<string, unknown>[]) {
    const name = str(r.name);
    if (!name) return { ok: false, error: 'Every service and add-on needs a name.' };
    const price = n0(r.price);
    if (!(price >= 0)) return { ok: false, error: 'Prices and discounts must be 0 or more.' };
    S.addons.push({ id: str(r.id) || 'a' + S.addons.length, name, price });
  }

  /* --- editing --- */
  S.editing = [];
  for (const r of (Array.isArray(raw.editing) ? raw.editing : []) as Record<string, unknown>[]) {
    const name = str(r.name);
    if (!name) return { ok: false, error: 'Every service and add-on needs a name.' };
    const price = n0(r.price);
    if (!(price >= 0)) return { ok: false, error: 'Prices and discounts must be 0 or more.' };
    const unit = r.unit === 'minute' ? 'minute' : r.unit === 'reel' ? 'reel' : 'item';
    S.editing.push({ id: str(r.id) || 'e' + S.editing.length, name, price, unit });
  }

  /* --- promo codes --- */
  S.promos = [];
  const codes: string[] = [];
  for (const r of (Array.isArray(raw.promos) ? raw.promos : []) as Record<string, unknown>[]) {
    const code = str(r.code).toUpperCase().replace(/\s+/g, '');
    if (!/^[A-Z0-9-]{3,20}$/.test(code)) {
      return { ok: false, error: 'Promo codes use 3 to 20 letters, numbers or dashes.' };
    }
    if (codes.includes(code)) return { ok: false, error: `The promo code ${code} is listed twice.` };
    codes.push(code);
    const type = r.type === 'amt' ? 'amt' : 'pct';
    const value = n0(r.value);
    if (!(value > 0) || (type === 'pct' && value > 100)) {
      return { ok: false, error: 'Each promo code needs a discount above 0, and percent codes can be at most 100%.' };
    }
    S.promos.push({ id: str(r.id) || 'p' + S.promos.length, code, type, value, active: Boolean(r.active) });
  }

  /* --- full-payment discount --- */
  const fp = (raw.fullPay ?? {}) as Record<string, unknown>;
  const fpType = fp.type === 'pct' ? 'pct' : 'amt';
  const fpValue = n0(fp.value);
  if (!(fpValue >= 0)) return { ok: false, error: 'Prices and discounts must be 0 or more.' };
  if (fpType === 'pct' && fpValue > 100) {
    return { ok: false, error: 'A percent full-payment discount can be at most 100%.' };
  }
  const ids = new Set([...S.studioSvc.map((s) => s.id), ...S.outdoorSvc.map((s) => s.id)]);
  const except = (Array.isArray(fp.except) ? fp.except : []).map(String).filter((id) => ids.has(id));
  S.fullPay = { type: fpType, value: fpValue, except };

  /* --- payment accounts: super admin only --- */
  if (canEditUpi) {
    S.upi0 = str(raw.upi0);
    S.pn0 = str(raw.pn0);
    S.upi1 = str(raw.upi1);
    S.pn1 = str(raw.pn1);
    if (!okUpi(S.upi0) || !okUpi(S.upi1)) {
      return { ok: false, error: 'A UPI ID looks like name@bank. Please check it.' };
    }
  } else {
    // Anything the browser sent for these is ignored.
    for (const f of UPI_FIELDS) S[f] = current[f];
  }

  return { ok: true, settings: S };
}
