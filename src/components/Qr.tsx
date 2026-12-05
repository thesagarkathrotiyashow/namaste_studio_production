'use client';

import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** The UPI QR, drawn in the browser from the upi:// link. */
export default function Qr({ value }: { value: string }) {
  const svg = useMemo(() => {
    try {
      const q = qrcode(0, 'M');
      q.addData(value);
      q.make();
      return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } catch {
      return '';
    }
  }, [value]);

  if (!svg) return <p className="warn">The QR code could not load. Pay to the UPI ID below.</p>;
  return <div className="qrbox" dangerouslySetInnerHTML={{ __html: svg }} />;
}
