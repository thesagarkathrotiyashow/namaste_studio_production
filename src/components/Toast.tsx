'use client';

import { useEffect } from 'react';

export type Note = { text: string; bad?: boolean } | null;

/** The one-line message that slides in after an action. */
export default function Toast({ note, clear }: { note: Note; clear: () => void }) {
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(clear, note.bad ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [note, clear]);

  if (!note) return null;
  return (
    <div className={`toast${note.bad ? ' bad' : ''}`} role="status" aria-live="polite" onClick={clear}>
      {note.text}
    </div>
  );
}
