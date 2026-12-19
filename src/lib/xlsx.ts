/* Zero-dependency .xlsx workbook builder (OOXML + ZIP via node:zlib).
   Produces multi-sheet Excel files without native dependencies or external packages. */

import { deflateRawSync } from 'node:zlib';
import { fD, fDs, fT, fTn, pdt, r2, ROOMS } from './format';
import {
  ACCT, balance, bookingSessions, byAcct, calc, collected, due, hrsOf, itemLabel, netReceived, stText, tdsHeld,
} from './money';
import { tdsSectionText } from './tds';
import type { AuditLog, BackupPayload } from './types';

/* ---------- minimal PKZIP writer ---------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeZip(entries: { name: string; data: string | Buffer }[]): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;

  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const raw = typeof e.data === 'string' ? Buffer.from(e.data, 'utf8') : e.data;
    const comp = deflateRawSync(raw);
    const crc = crc32(raw);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    parts.push(local, comp);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(comp.length, 20);
    cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);
    central.push(cd);

    offset += local.length + comp.length;
  }

  const centralBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...parts, centralBuf, eocd]);
}

/* ---------- OOXML worksheet helpers ---------- */

type CellVal = string | number | boolean | null | undefined;
type Sheet = { name: string; rows: CellVal[][] };

const xmlEsc = (v: string) =>
  v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function colLetters(idx: number): string {
  let n = idx + 1;
  let out = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function sheetXml(rows: CellVal[][]): string {
  const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 1);
  const widths = new Array<number>(maxCols).fill(10);
  for (const r of rows) {
    for (let c = 0; c < r.length; c++) {
      const len = String(r[c] ?? '').length + 3;
      if (len > widths[c]) widths[c] = Math.min(46, len);
    }
  }

  const colsXml = `<cols>${widths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('')}</cols>`;

  const rowsXml = rows
    .map((r, rIdx) => {
      const rn = rIdx + 1;
      const style = rIdx === 0 ? ' s="1"' : '';
      const cells = r
        .map((v, cIdx) => {
          if (v === null || v === undefined || v === '') return '';
          const ref = colLetters(cIdx) + rn;
          if (typeof v === 'number' && Number.isFinite(v)) {
            return `<c r="${ref}"${style} t="n"><v>${v}</v></c>`;
          }
          const txt = typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);
          return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(txt)}</t></is></c>`;
        })
        .filter(Boolean)
        .join('');
      return `<row r="${rn}">${cells}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    colsXml +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>'
  );
}

function buildWorkbook(sheets: Sheet[]): Buffer {
  const safeName = (n: string, i: number) =>
    (n.replace(/[\\/*?:[\]]/g, '').trim() || `Sheet${i + 1}`).slice(0, 31);

  const entries: { name: string; data: string | Buffer }[] = [
    {
      name: '[Content_Types].xml',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        sheets
          .map(
            (_, i) =>
              `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
          )
          .join('') +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'xl/workbook.xml',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets>' +
        sheets
          .map((s, i) => `<sheet name="${xmlEsc(safeName(s.name, i))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
          .join('') +
        '</sheets></workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets
          .map(
            (_, i) =>
              `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
          )
          .join('') +
        `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        '</Relationships>',
    },
    {
      name: 'xl/styles.xml',
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="2">' +
        '<font><sz val="11"/><name val="Calibri"/></font>' +
        '<font><b/><sz val="11"/><name val="Calibri"/></font>' +
        '</fonts>' +
        '<fills count="2">' +
        '<fill><patternFill patternType="none"/></fill>' +
        '<fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F0"/></patternFill></fill>' +
        '</fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2">' +
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        '<xf numFmtId="0" fontId="1" fillId="1" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
        '</cellXfs>' +
        '</styleSheet>',
    },
  ];

  sheets.forEach((s, i) => {
    entries.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s.rows) });
  });

  return makeZip(entries);
}

/* ---------- studio backup -> Excel sheets ---------- */

export function buildBackupXlsx(payload: BackupPayload, logs: AuditLog[] = []): Buffer {
  const bookingsRows: CellVal[][] = [
    [
      'Booking ID', 'Client Name', 'Mobile', 'Email', 'Studio', 'Service',
      'Date', 'Start Time', 'End Time', 'Hours', 'Rate', 'Unit',
      'Add-ons', 'Add-ons Amount', 'Editing', 'Editing Amount', 'Travel',
      'Subtotal', 'Discount', 'Promo Code', 'GST (18%)', 'Final Total',
      'Full-Pay Discount', 'Full-Pay Discount Waived', 'Payment Option', 'Payable Amount', 'Paid',
      'TDS Deducted', 'Net in Accounts',
      'Received in Upsure', 'Received in Akash', 'Received in Cash',
      'Balance Due', 'Status', 'Data Shared', 'Created On',
    ],
  ];

  // "Amount" is the gross credited to the booking; "Net Received" is what
  // reached the account. They differ only when the client deducted TDS.
  const paymentRows: CellVal[][] = [
    [
      'Payment ID', 'Booking ID', 'Client Name', 'Booking Date',
      'Amount (Gross)', 'TDS %', 'TDS Section', 'TDS Amount', 'Net Received',
      'Method', 'Recorded By', 'Verified',
      'Submitted At', 'Verified At', 'Group ID', 'Note', 'Screenshot URL',
    ],
  ];

  const sorted = [...payload.bookings].sort(
    (a, b) => b.date.localeCompare(a.date) || a.start - b.start,
  );

  for (const b of sorted) {
    const c = calc(b);
    const ss = bookingSessions(b);
    const addons = b.items.filter((i) => i.kind === 'addon').map(itemLabel).join(', ');
    const edits = b.items.filter((i) => i.kind === 'edit').map(itemLabel).join(', ');
    const dataNote = b.data
      ? `${fDs(b.data.date)} (${b.data.physical ? 'Pen/hard drive' : b.data.link})`
      : '';

    bookingsRows.push([
      b.id,
      b.name,
      b.mobile,
      b.email,
      ss.map((s) => ROOMS[s.room].name).join(' + '),
      ss.map((s) => s.svcName).join(', '),
      [...new Set(ss.map((s) => fD(s.date)))].join(', '),
      fT(b.start),
      ss.length > 1 ? ss.map((s) => `${ROOMS[s.room].s} ${fT(s.start)}–${fTn(s.end)}`).join('; ') : fTn(b.end),
      hrsOf(b),
      b.rate,
      b.unit,
      addons,
      c.add,
      edits,
      c.ed,
      c.tr,
      c.sub,
      c.disc,
      b.promo ? `${b.promo.code} (-${c.promo})` : '',
      b.gst ? c.gst : 0,
      c.total,
      c.off,
      b.fullDiscWaived ? 'Yes' : '',
      b.option === 'full' ? 'Full' : b.option === 'half' ? 'Half' : '',
      due(b, c),
      collected(b),
      tdsHeld(b),
      netReceived(b),
      byAcct(b, 'upsure'),
      byAcct(b, 'akash'),
      byAcct(b, 'cash'),
      balance(b, c),
      stText(b),
      dataNote,
      pdt(b.at),
    ]);

    for (const p of b.payments) {
      paymentRows.push([
        p.id,
        b.id,
        b.name,
        fD(b.date),
        p.amount,
        p.tdsPct ?? '',
        p.tdsSection ? tdsSectionText(p.tdsSection) : '',
        p.tdsAmount ?? '',
        r2(p.amount - (p.tdsAmount ?? 0)),
        ACCT[p.method],
        p.by === 'admin' ? 'Staff' : 'Client',
        p.verified,
        pdt(p.at),
        pdt(p.verifiedAt),
        p.groupId ?? '',
        p.note ?? '',
        p.shot ?? '',
      ]);
    }
  }

  const s = payload.settings;
  const settingsRows: CellVal[][] = [
    ['Section', 'Name / Key', 'Detail 1', 'Detail 2', 'Detail 3'],
    ['Studio', 'Name', s.studio, '', ''],
    ['Studio', 'Phone', s.phone, '', ''],
    ['Studio', 'Address', s.address, '', ''],
    ['Studio', 'Map', s.map, '', ''],
    ['Studio', 'GB per hour', s.gbPerHour, '', ''],
    ['UPI (No GST)', s.pn0, s.upi0, '', ''],
    ['UPI (With GST)', s.pn1, s.upi1, '', ''],
    ...s.studioSvc.map((x) => ['Studio Service', x.name, `Aura: ${x.aura}/hr`, `Void: ${x.void}/hr`, '']),
    ...s.outdoorSvc.map((x) => ['Outdoor Service', x.name, `${x.price}/${x.unit}`, '', '']),
    ...s.addons.map((x) => ['Add-on', x.name, x.price, '', '']),
    ...s.editing.map((x) => ['Editing', x.name, `${x.price}/${x.unit}`, '', '']),
    ...s.promos.map((x) => ['Promo', x.code, `${x.value} (${x.type})`, x.active ? 'Active' : 'Inactive', '']),
  ];

  const sheets: Sheet[] = [
    { name: 'Bookings', rows: bookingsRows },
    { name: 'Payments', rows: paymentRows },
    { name: 'Settings and Prices', rows: settingsRows },
  ];

  if (logs.length) {
    const logRows: CellVal[][] = [
      ['When', 'Who', 'Role', 'Action', 'Entity ID', 'Summary'],
      ...logs.map((l) => [pdt(l.at), l.actorName, l.actorRole ?? '', l.action, l.entityId, l.summary]),
    ];
    sheets.push({ name: 'Activity Log', rows: logRows });
  }

  return buildWorkbook(sheets);
}
