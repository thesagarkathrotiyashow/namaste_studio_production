/* Formatting and date helpers. Ported unchanged from the preview app
   so every rupee and time reads exactly as it did before. */

import type { Room } from './types';

export const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export const pad = (n: number | string) => String(n).padStart(2, '0');

/** Today in the studio's own day, as YYYY-MM-DD. */
export const todayStr = () => {
  const d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
};

export const dayNum = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 864e5;
};
export const fromNum = (n: number) => {
  const d = new Date(n * 864e5);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
};
export const addDays = (s: string, n: number) => fromNum(dayNum(s) + n);

/** Minutes from midnight -> "9:30 AM". */
export const fT = (m: number) => {
  m = ((m % 1440) + 1440) % 1440;
  let h = Math.floor(m / 60);
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return h + ':' + pad(m % 60) + ' ' + ap;
};
/** Same, but marks a time that runs past midnight. */
export const fTn = (m: number) => fT(m) + (m >= 1440 ? ' (next day)' : '');

export const fD = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};
export const fDs = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};
export const fH = (mins: number) => {
  const h = mins / 60;
  return (h % 1 ? h.toFixed(1) : h) + (h === 1 ? ' hour' : ' hours');
};
export const r2 = (x: number) => Math.round(x * 100) / 100;
export const inr = (x: number) =>
  '₹' + (+x || 0).toLocaleString('en-IN', { minimumFractionDigits: x % 1 ? 2 : 0, maximumFractionDigits: 2 });

export const ROOMS: Record<Room, { name: string; s: string; c: string }> = {
  aura: { name: 'Aura Studio', s: 'Aura', c: 'aura' },
  void: { name: 'Void Studio', s: 'Void', c: 'void' },
  outdoor: { name: 'Outdoor shoot', s: 'Outdoor', c: 'out' },
};
export const rc = (r: Room) => ROOMS[r].c;

export const pdt = (t: number | null | undefined) =>
  t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

export const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const CAL_SVG =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
export const dbtn = (v: string, ph: string) =>
  `<span class="${v ? '' : 'ph'}">${v ? esc(fD(v)) : ph}</span>${CAL_SVG}`;
