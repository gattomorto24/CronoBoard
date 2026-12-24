/** Longest page side PDF viewers accept, in points. */
const MAX_POINTS = 14_400;

/**
 * Minimal PDF 1.4 file with one page that shows one JPEG. A full PDF library would weigh
 * several hundred kilobytes for the same result.
 */
export function imagePdf(jpeg: Uint8Array, width: number, height: number, pageW: number, pageH: number, title: string): Blob {
  const fit = Math.min(1, MAX_POINTS / Math.max(pageW, pageH));
  const w = (pageW * fit).toFixed(2);
  const h = (pageH * fit).toFixed(2);
  const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
  // UTF-16BE keeps accents and emoji in the document title.
  const hexTitle = `<FEFF${[...title].flatMap((c) => c.split('').map((u) => u.charCodeAt(0).toString(16).padStart(4, '0'))).join('')}>`;
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (data: string | Uint8Array) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = length;
    push(`${id} 0 obj\n${body}\n`);
    if (stream) {
      push('stream\n');
      push(stream);
      push('\nendstream\n');
    }
    push('endobj\n');
  };
  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  object(
    4,
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,
    jpeg,
  );
  object(5, `<< /Length ${content.length} >>`, encoder.encode(content));
  object(6, `<< /Title ${hexTitle} /Creator (CronoBoard) /Producer (CronoBoard) >>`);
  const xref = length;
  push(`xref\n0 7\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  push(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as Uint8Array<ArrayBuffer>[], { type: 'application/pdf' });
}
