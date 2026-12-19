/* The TDS slabs a client may deduct under.

   The client decides what to deduct and under which section; the studio only
   records it. So this list is a convenience for the person entering a payment,
   never a ruling — "Custom percentage" is always available.

   Rates checked against FY 2026-27 charts in December 2026. Two things to know
   when this needs updating:
     - The Income-tax Act 2025 renumbers these sections. The familiar "194x"
       labels survive as everyday shorthand, so that is what staff see here.
     - Rates move with each Budget. Editing a `pct` below is the whole job; a
       stale list never blocks anyone because of the custom option.

   Studio-relevant slabs come first: production work and professional fees are
   what Namaste Production Studio is actually paid under. */

import { inr, r2 } from './format';

export type TdsSlab = {
  /** Stored in payments.tds_section. Stable: never rename without a migration. */
  code: string;
  label: string;
  section: string;
  /** null for the custom slab, where staff type the percentage themselves. */
  pct: number | null;
};

export const TDS_SLABS: TdsSlab[] = [
  { code: '194C-co',   label: 'Contractor / production work — company or firm', section: '194C',  pct: 2 },
  { code: '194C-ind',  label: 'Contractor / production work — individual or HUF', section: '194C', pct: 1 },
  { code: '194J-prof', label: 'Professional fees',                            section: '194J',  pct: 10 },
  { code: '194J-tech', label: 'Technical services',                           section: '194J',  pct: 2 },
  { code: '194I-plant', label: 'Rent — plant, machinery or equipment',        section: '194I',  pct: 2 },
  { code: '194I-land', label: 'Rent — land, building or furniture',           section: '194I',  pct: 10 },
  { code: '194H',      label: 'Commission or brokerage',                      section: '194H',  pct: 2 },
  { code: '194Q',      label: 'Purchase of goods',                            section: '194Q',  pct: 0.1 },
  { code: '194O',      label: 'E-commerce participant',                       section: '194O',  pct: 0.1 },
  { code: '206AA',     label: 'PAN not provided',                             section: '206AA', pct: 20 },
  { code: 'custom',    label: 'Custom percentage',                            section: '',      pct: null },
];

export const tdsSlab = (code: string | null | undefined): TdsSlab | null =>
  TDS_SLABS.find((s) => s.code === code) ?? null;

export const isTdsSection = (code: string) => TDS_SLABS.some((s) => s.code === code);

/* ---- reading what the staff member entered ----
   Shared by both payment routes so recording and verifying can never disagree
   about what a valid cut looks like. */

export type TdsParsed = { tdsPct: number | null; tdsAmount: number | null; tdsSection: string | null };

const num = (v: unknown): number | null => {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : NaN;
};

/**
 * Works out the TDS on a payment of `gross`.
 *
 * When only a percentage is given the amount is derived from it. When both are
 * given the typed amount wins: the statutory base is often the value before
 * GST rather than the gross, and staff have to be able to enter the real
 * figure rather than fight the arithmetic.
 */
export function parseTds(
  input: { tdsPct?: unknown; tdsAmount?: unknown; tdsSection?: string | unknown },
  gross: number,
): { ok: true; value: TdsParsed } | { ok: false; error: string } {
  const none: TdsParsed = { tdsPct: null, tdsAmount: null, tdsSection: null };

  const pct = num(input.tdsPct);
  const typed = num(input.tdsAmount);
  const section = input.tdsSection === undefined || input.tdsSection === null
    ? null
    : String(input.tdsSection).trim();

  if (pct === null && typed === null) return { ok: true, value: none };
  if (Number.isNaN(pct) || Number.isNaN(typed)) return { ok: false, error: 'Enter the TDS as a number.' };
  if (pct !== null && (pct < 0 || pct > 100)) return { ok: false, error: 'The TDS percentage must be between 0 and 100.' };
  if (section && !isTdsSection(section)) return { ok: false, error: 'Choose a TDS section from the list.' };

  const amount = typed !== null ? r2(typed) : r2((gross * (pct as number)) / 100);
  if (amount < 0) return { ok: false, error: 'The TDS amount cannot be negative.' };
  // Nothing deducted after all: store it as a clean payment.
  if (amount === 0) return { ok: true, value: none };
  if (amount >= gross) {
    return { ok: false, error: `The TDS cannot be the whole payment. Enter less than ${gross}.` };
  }

  return {
    ok: true,
    value: {
      tdsPct: pct === null ? r2((amount / gross) * 100) : pct,
      tdsAmount: amount,
      tdsSection: section || 'custom',
    },
  };
}

/** "Gross ₹18,000 · TDS 10% ₹1,800 (194J professional) · Net ₹16,200 in Upsure" */
export function tdsNote(gross: number, t: TdsParsed, acct: string): string | null {
  if (!t.tdsAmount) return null;
  return `Gross ${inr(gross)} · TDS ${t.tdsPct}% ${inr(t.tdsAmount)} (${tdsSectionText(t.tdsSection)})`
    + ` · Net ${inr(r2(gross - t.tdsAmount))} in ${acct}`;
}

/** "194J professional" — for a payment note or the audit log. */
export function tdsSectionText(code: string | null | undefined): string {
  const s = tdsSlab(code);
  if (!s || s.code === 'custom') return 'TDS';
  const short = s.label.split('—')[0].trim().toLowerCase();
  return `${s.section} ${short}`;
}
