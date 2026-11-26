#!/usr/bin/env node
// Umwandlung auf der Kommandozeile (gleiche Bausteine wie im Plugin).
//   node cli/convert.mjs <ein.pdf> <aus.pdf> [Optionen]
//   --color cmyk|gray|rgb      Zielraum (Standard cmyk)
//   --profile <datei.icc>      Ausgabeprofil (bei cmyk/gray Pflicht)
//   --pdfx4 --trim-boxes --crop-to-trim --illustrator
//   --trim l,b,r,t             Beschnitt in pt -> TrimBox (sonst = MediaBox)
//   --max-dpi 600|300|150|72   Herunterrechnen je Platzierung
//   --black textAndLines|all|original   --marker r,g,b (Markerfarbe 0..255)
//   --colors <sammlung.json>   eigene Farben (Farbsammlung als .json)
//   --scale <Faktor> --rescale Scale Factor zurückrechnen
import fs from 'node:fs';
import path from 'node:path';
import * as mupdf from 'mupdf';
import { instantiate } from 'lcms-wasm';
import { createCms } from '../src/convert/cms.js';
import { convertPdf } from '../src/convert/convert.js';
import { parseCollection } from '../src/convert/colors.js';
import { numArray } from '../src/convert/functions.js';

const args = process.argv.slice(2);
const flag = (k) => args.includes(k);
const val = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const withValue = new Set(['--color', '--profile', '--trim', '--max-dpi', '--black', '--marker', '--colors', '--scale', '--quality']);
const [inFile, outFile] = args.filter((a, i) => !a.startsWith('--') && !withValue.has(args[i - 1]));
const color = val('--color') || 'cmyk';
if (!inFile || !outFile || (color !== 'rgb' && !val('--profile'))) {
  console.error('Aufruf: node cli/convert.mjs <ein.pdf> <aus.pdf> --profile <datei.icc> [--color cmyk|gray|rgb] [--pdfx4] [--trim l,b,r,t] ... (siehe Kopf der Datei)');
  process.exit(2);
}
const input = new Uint8Array(fs.readFileSync(inFile));
const profileBytes = val('--profile') ? new Uint8Array(fs.readFileSync(val('--profile'))) : undefined;
const cms = profileBytes ? createCms(await instantiate(), profileBytes) : null;

const pages = [];
{
  const doc = mupdf.PDFDocument.openDocument(input, 'application/pdf');
  const t = val('--trim') ? val('--trim').split(',').map(Number) : null;
  for (let i = 0; i < doc.countPages(); i++) {
    const mb = numArray(doc.findPage(i).getInheritable('MediaBox'));
    pages.push({ trim: t ? [mb[0] + t[0], mb[1] + t[1], mb[2] - t[2], mb[3] - t[3]] : null, bleed: mb, scale: val('--scale') ? +val('--scale') : 1, rescale: flag('--rescale') });
  }
  doc.destroy();
}

const t0 = performance.now();
const { bytes, report } = convertPdf({
  mupdf, cms, input,
  options: {
    color, profileName: val('--profile') ? path.basename(val('--profile')) : undefined, profileBytes,
    pdfx4: flag('--pdfx4'), trimBoxes: flag('--trim-boxes') || !!val('--trim'), cropToTrim: flag('--crop-to-trim'), illustrator: flag('--illustrator'),
    maxDpi: val('--max-dpi') ? +val('--max-dpi') : null, jpegQuality: val('--quality') ? +val('--quality') : 95,
    black: val('--black') || 'original', markerColors: val('--marker') ? [val('--marker').split(',').map(Number)] : [],
    customColors: val('--colors') ? parseCollection(fs.readFileSync(val('--colors'), 'utf8')).maps : [], pages,
  },
});
fs.writeFileSync(outFile, bytes);
console.log(JSON.stringify({ out: outFile, bytes: bytes.length, ms: Math.round(performance.now() - t0), profil: cms?.description, ...report }, null, 1));
