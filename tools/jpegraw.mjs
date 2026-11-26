// Unabhängiger Blick auf ein 4-Kanal-JPEG: rohe Werte nach YCCK->CMY-Rücktransformation, ohne Adobe-Inversion.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import * as mupdf from 'mupdf';
const require = createRequire(import.meta.url);
const src = fs.readFileSync(require.resolve('jpeg-js/lib/decoder.js'), 'utf8') + '\nmodule.exports.JpegImage = JpegImage;';
const mod = { exports: {} };
new Function('module', 'exports', 'require', 'Buffer', src)(mod, mod.exports, require, Buffer);
export function rawCMYK(bytes) {
  const d = new mod.exports.JpegImage(); d.opts = { tolerantDecoding: true, maxResolutionInMP: 200, maxMemoryUsageInMB: 2048 };
  mod.exports.JpegImage.resetMaxMemoryUsage?.(2048 * 1024 * 1024);
  d.parse(bytes);
  const data = d.getData(d.width, d.height);
  for (let i = 0; i < data.length; i++) data[i] = 255 - data[i]; // jpeg-js invertiert pauschal; hier rückgängig = Rohwerte
  return { w: d.width, h: d.height, data };
}
if (process.argv[2]) {
  const [file, num, ...pts] = process.argv.slice(2);
  const doc = mupdf.PDFDocument.openDocument(fs.readFileSync(file), 'application/pdf');
  const r = rawCMYK(doc.newIndirect(+num, 0).readRawStream().asUint8Array());
  for (const p of pts) { const [x, y] = p.split(',').map(Number); const i = (y * r.w + x) * 4; console.log(x, y, 'roh', [...r.data.slice(i, i + 4)].join(',')); }
}
