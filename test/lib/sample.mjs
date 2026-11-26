// Selbst erzeugtes, Figma-artiges Beispiel-PDF (sRGB als ICCBased wie in Figma-Exporten): Text als Pfad und feine
// Kontur in der Markerfarbe #010101, große schwarze Fläche, Rot, Verlauf, Bild. Für öffentliche Tests ohne private Daten.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as mupdf from 'mupdf';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const enc = (s) => new TextEncoder().encode(s);
const M = 1 / 255;
const E = { profile: (f) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'profiles', f))) };

export function samplePdf() {
  const doc = new mupdf.PDFDocument();
  const icc = doc.addStream(E.profile('srgb.icc'), doc.newDictionary());
  icc.resolve().put('N', 3);
  const cs = doc.newArray(); cs.push(doc.newName('ICCBased')); cs.push(icc);
  const csRef = doc.addObject(cs);
  const arr = (a) => { const x = doc.newArray(); for (const v of a) x.push(Number.isInteger(v) ? v : doc.newReal(v)); return x; };
  const res = doc.newDictionary();
  const csd = doc.newDictionary(); csd.put('C0', csRef); res.put('ColorSpace', csd);
  // Verlauf Rot -> Blau
  const fn = doc.newDictionary(); fn.put('FunctionType', 2); fn.put('Domain', arr([0, 1])); fn.put('C0', arr([1, 0, 0])); fn.put('C1', arr([0, 0, 1])); fn.put('N', 1);
  const sh = doc.newDictionary(); sh.put('ShadingType', 2); sh.put('ColorSpace', csRef); sh.put('Coords', arr([10, 150, 190, 150])); sh.put('Function', fn);
  const shd = doc.newDictionary(); shd.put('Sh0', doc.addObject(sh)); res.put('Shading', shd);
  // Bild 4 x 4 in sRGB
  const px = new Uint8Array(4 * 4 * 3).map((_, i) => [200, 80, 40][i % 3]);
  const im = doc.newDictionary();
  for (const [k, v] of [['Type', doc.newName('XObject')], ['Subtype', doc.newName('Image')], ['Width', 4], ['Height', 4], ['BitsPerComponent', 8], ['ColorSpace', csRef]]) im.put(k, v);
  const xo = doc.newDictionary(); xo.put('Im0', doc.addStream(px, im)); res.put('XObject', xo);
  const content = [
    `q /C0 cs ${M} ${M} ${M} sc 10 10 60 14 re f Q`, // Text als Pfad, mit Markerfarbe
    `q /C0 CS ${M} ${M} ${M} SC 1 w 10 30 m 190 30 l S Q`, // feine Kontur, mit Markerfarbe
    'q /C0 cs 0 0 0 sc 10 40 120 70 re f Q', // große schwarze Fläche: bleibt vierfarbig
    'q /C0 cs 1 0 0 sc 140 40 50 70 re f Q', // Rot
    'q 10 120 180 60 re W n /Sh0 sh Q', // Verlauf
    'q 20 0 0 20 170 5 cm /Im0 Do Q', // Bild
  ].join('\n');
  const page = doc.addPage([0, 0, 200, 200], 0, res, enc(content));
  doc.insertPage(-1, page);
  const b = doc.saveToBuffer('compress').asUint8Array().slice();
  doc.destroy();
  return b;
}
