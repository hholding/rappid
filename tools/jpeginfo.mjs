import fs from 'node:fs';
import * as mupdf from 'mupdf';
const [file, num] = process.argv.slice(2);
const doc = mupdf.PDFDocument.openDocument(fs.readFileSync(file), 'application/pdf');
const o = doc.newIndirect(+num, 0);
const raw = o.readRawStream().asUint8Array();
let i = 2; const marks = [];
while (i < raw.length) {
  if (raw[i] !== 0xFF) break;
  const m = raw[i + 1]; const len = (raw[i + 2] << 8) | raw[i + 3];
  let info = '';
  if (m === 0xEE) info = 'Adobe ' + Buffer.from(raw.slice(i + 4, i + 9)).toString('latin1') + ' transform=' + raw[i + 4 + 11];
  if (m === 0xC0 || m === 0xC1 || m === 0xC2) { const nc = raw[i + 9]; info = 'SOF' + (m - 0xC0) + ' comps=' + nc + ' ' + [...Array(nc)].map((_, k) => raw[i + 10 + k * 3] + ':' + (raw[i + 11 + k * 3] >> 4) + 'x' + (raw[i + 11 + k * 3] & 15) + ' q' + raw[i + 12 + k * 3]).join(' '); }
  if (m === 0xDB) info = 'DQT q0[0..3]=' + [...raw.slice(i + 5, i + 9)].join(',');
  if (m === 0xE0) info = 'JFIF';
  if (m === 0xE2) info = 'ICC?' + Buffer.from(raw.slice(i + 4, i + 15)).toString('latin1');
  marks.push(m.toString(16) + ' len' + len + ' ' + info);
  if (m === 0xDA) break;
  i += 2 + len;
}
console.log(marks.join('\n'));
const img = doc.loadImage(o);
const pix = img.toPixmap();
console.log('decoded', pix.getWidth(), pix.getHeight(), pix.getColorSpace()?.getName(), 'n', pix.getNumberOfComponents(), 'alpha', pix.getAlpha());
const s = pix.getPixels(); const n = pix.getNumberOfComponents() + (pix.getAlpha() ? 1 : 0);
const w = pix.getWidth();
for (const [x, y] of [[10, 10], [200, 200], [300, 100], [221, 228]]) console.log(x, y, [...s.slice((y * w + x) * n, (y * w + x) * n + n)].join(','));
