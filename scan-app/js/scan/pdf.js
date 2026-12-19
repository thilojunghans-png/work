// Minimaler PDF-Schreiber: je Seite ein JPEG plus unsichtbare Textebene (durchsuchbar, kopierbar).

const enc = new TextEncoder();

// Windows-1252-Zeichen außerhalb von Latin-1 (Standardschrift Helvetica mit WinAnsiEncoding).
const CP1252 = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };

function winAnsi(str) {
  const out = [];
  for (const ch of str.normalize('NFC')) {
    const c = ch.codePointAt(0);
    let b;
    if (CP1252[ch]) b = CP1252[ch];
    else if (c >= 32 && c < 127) b = c;
    else if (c >= 160 && c < 256) b = c;
    else b = 63; // ?
    if (b === 40 || b === 41 || b === 92) out.push(92); // ( ) \ maskieren
    out.push(b);
  }
  return out;
}

function utf16Hex(str) {
  let hex = 'FEFF';
  for (let i = 0; i < str.length; i++) hex += str.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return `<${hex}>`;
}

const pdfDate = (d) => {
  const p = (n) => String(n).padStart(2, '0');
  return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

const num = (n) => (Math.round(n * 100) / 100).toString();

/**
 * @param {{jpeg: Uint8Array, width: number, height: number, words?: {t,x0,y0,x1,y1}[]}[]} pages
 * @param {{title?: string, subject?: string, keywords?: string}} info
 * @returns {Blob}
 */
export function buildPdf(pages, info = {}) {
  const chunks = [];
  const offsets = [];
  let pos = 0;
  const push = (data) => {
    const bytes = typeof data === 'string' ? enc.encode(data) : data;
    chunks.push(bytes);
    pos += bytes.length;
  };
  const obj = (id, body) => {
    offsets[id] = pos;
    push(`${id} 0 obj\n`);
    for (const part of [].concat(body)) push(part);
    push('\nendobj\n');
  };

  // Objekt-Nummern: 1 Katalog, 2 Seitenbaum, 3 Schrift, 4 Info, danach je Seite 3 Objekte.
  const pageIds = pages.map((_, i) => 5 + i * 3);
  push('%PDF-1.4\n');
  push(new Uint8Array([37, 226, 227, 207, 211, 10])); // Binär-Markierung

  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const now = new Date();
  obj(
    4,
    `<< /Producer (Scan Ablage) /Creator (Scan Ablage) /CreationDate (${pdfDate(now)})${info.title ? ` /Title ${utf16Hex(info.title)}` : ''}${
      info.subject ? ` /Subject ${utf16Hex(info.subject)}` : ''
    }${info.keywords ? ` /Keywords ${utf16Hex(info.keywords)}` : ''} >>`,
  );

  pages.forEach((p, i) => {
    const id = pageIds[i];
    // Seitengröße: längste Kante = A4 (842 pt), Seitenverhältnis wie das Bild.
    const s = 842 / Math.max(p.width, p.height);
    const W = p.width * s;
    const H = p.height * s;

    const content = [`q ${num(W)} 0 0 ${num(H)} 0 0 cm /Im0 Do Q\n`];
    const words = p.words || [];
    if (words.length) {
      content.push('BT 3 Tr\n');
      for (const w of words) {
        const bytes = winAnsi(w.t);
        const hPt = (w.y1 - w.y0) * s;
        const wPt = (w.x1 - w.x0) * s;
        if (hPt <= 0 || wPt <= 0) continue;
        const size = Math.max(2, hPt * 0.9);
        const est = 0.52 * size * Math.max(1, w.t.length); // geschätzte Breite in Helvetica
        const tz = Math.min(400, Math.max(10, (100 * wPt) / est));
        const x = w.x0 * s;
        const y = H - w.y1 * s + hPt * 0.18;
        content.push(`/F1 ${num(size)} Tf ${num(tz)} Tz 1 0 0 1 ${num(x)} ${num(y)} Tm (`);
        content.push(new Uint8Array(bytes));
        content.push(') Tj\n');
      }
      content.push('ET\n');
    }
    const parts = content.map((c) => (typeof c === 'string' ? enc.encode(c) : c));
    const len = parts.reduce((a, b) => a + b.length, 0);

    obj(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(W)} ${num(H)}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`);
    obj(id + 1, [`<< /Length ${len} >>\nstream\n`, ...parts, '\nendstream']);
    obj(id + 2, [
      `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
      p.jpeg,
      '\nendstream',
    ]);
  });

  const count = 5 + pages.length * 3;
  const xref = pos;
  let x = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let i = 1; i < count; i++) x += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(x);
  push(`trailer\n<< /Size ${count} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}
