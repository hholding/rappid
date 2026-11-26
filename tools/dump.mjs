// Gibt alle Objekte eines PDFs aus (Wörterbuch + dekodierter Strom, gekürzt). Aufruf: node tools/dump.mjs datei.pdf [objnr,...] [maxBytes]
import fs from 'node:fs';
import * as mupdf from 'mupdf';
const [file, only, maxArg] = process.argv.slice(2);
const max = +(maxArg || 1500);
const doc = mupdf.PDFDocument.openDocument(fs.readFileSync(file), 'application/pdf');
const n = doc.countObjects();
const want = only && only !== 'all' ? new Set(only.split(',').map(Number)) : null;
for (let i = 1; i < n; i++) {
  if (want && !want.has(i)) continue;
  const o = doc.newIndirect(i, 0);
  const r = o.resolve();
  let line = `${i} 0 obj ${r.toString().slice(0, 600)}`;
  if (o.isStream()) {
    const d = o.readStream().asUint8Array();
    const isText = !/\/Subtype\s*\/Image|\/Length1|\/N [134]/.test(r.toString());
    line += `\n  stream ${d.length} B` + (isText ? ':\n' + Buffer.from(d.slice(0, max)).toString('latin1') : '');
  }
  console.log(line);
}
