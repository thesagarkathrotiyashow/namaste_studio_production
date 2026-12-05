'use client';

import { useEffect, useRef, useState } from 'react';
import { addDays, fD, pad, todayStr } from '@/lib/format';

/** The date button and its month popup, as on the preview. */
export default function DateButton({
  value, min, onPick, placeholder = 'Choose a date', className = 'datebtn', ariaLabel,
}: {
  value: string;
  min?: string | null;
  onPick: (d: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState((value || todayStr()).slice(0, 7));
  const wrap = useRef<HTMLSpanElement>(null);
  const today = todayStr();

  useEffect(() => {
    if (open) setMonth((value || today).slice(0, 7));
  }, [open, value, today]);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const shift = (n: number) => {
    const d = new Date(y, m - 1 + n, 1);
    setMonth(d.getFullYear() + '-' + pad(d.getMonth() + 1));
  };
  const take = (d: string) => { onPick(d); setOpen(false); };

  return (
    <span ref={wrap} style={{ position: 'relative', display: 'block' }}>
      <button
        type="button"
        className={className}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={value ? '' : 'ph'}>{value ? fD(value) : placeholder}</span>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
      </button>

      {open && (
        <div className="dpop" role="dialog" aria-label="Choose a date">
          <div className="dph">
            <button type="button" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
            <b>{first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b>
            <button type="button" aria-label="Next month" onClick={() => shift(1)}>›</button>
          </div>
          <div className="dpg">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d}>{d}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={'lead' + i} />)}
            {Array.from({ length: days }, (_, i) => {
              const d = i + 1;
              const ds = y + '-' + pad(m) + '-' + pad(d);
              const off = Boolean(min && ds < min);
              return (
                <button
                  key={ds}
                  type="button"
                  className={`${ds === value ? 'sel' : ''}${ds === today ? ' td' : ''}`}
                  disabled={off}
                  aria-label={fD(ds)}
                  onClick={() => take(ds)}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <div className="dpf">
            <button type="button" className="mini" disabled={Boolean(min && today < min)} onClick={() => take(today)}>Today</button>
            <button type="button" className="mini" onClick={() => take(addDays(today, 1))}>Tomorrow</button>
            <button type="button" className="mini" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </span>
  );
}
