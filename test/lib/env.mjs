// Gemeinsame Testumgebung: Pfade, Profile, Farbrechnung, Umwandlung, rekonstruierte Eingaben.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as mupdf from 'mupdf';
import { instantiate } from 'lcms-wasm';
import { createCms } from '../../src/convert/cms.js';
import { convertPdf } from '../../src/convert/convert.js';
import { parseCollection } from '../../src/convert/colors.js';
import { embeddedRgbProfile } from './inspect.mjs';

export const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const read = (p) => new Uint8Array(fs.readFileSync(p));
export const exists = (p) => fs.existsSync(p);

// Private Testdaten (nicht im öffentlichen Repository): Ordner private/ (in .gitignore) und Unterlagen neben dem Repo.
// Fehlen sie, laufen nur die öffentlichen Tests; die privaten liegen in private/test/ (npm run test:private).
export const PRIVATE = path.join(ROOT, 'private');
const privatePaths = exists(path.join(PRIVATE, 'paths.json')) ? JSON.parse(fs.readFileSync(path.join(PRIVATE, 'paths.json'), 'utf8')) : {};
export const ANALYSE = process.env.RAPPID_ANALYSE || (privatePaths.analyse ? path.resolve(ROOT, privatePaths.analyse) : '');
export const KUNDENJOB = process.env.RAPPID_JOB || privatePaths.job || '';
export const OUT = path.join(ROOT, 'out');
fs.mkdirSync(path.join(OUT, 'reconstructed'), { recursive: true });

export const sollPath = (file) => path.join(ANALYSE, 'exports', file);
export const soll = (file) => read(sollPath(file));
export const profile = (file) => read(path.join(ROOT, 'profiles', file));
const N00 = path.join(PRIVATE, 'fixtures/00_native_figma_export.pdf');
export const hasPrivate = exists(N00);
export const native00 = hasPrivate ? read(N00) : null;
/** sRGB-Quellprofil: das in Figma-Exporten eingebettete (privat) oder Artifex sRGB aus npm run profiles. */
export const figmaSrgb = native00 ? embeddedRgbProfile(native00) : exists(path.join(ROOT, 'profiles/srgb.icc')) ? profile('srgb.icc') : null;
export const collection08 = () => parseCollection(fs.readFileSync(path.join(ANALYSE, 'exports/colors_collection_export.json'), 'utf8'));
export { mupdf };

let lcmsP = null;
export const lcms = () => (lcmsP ||= instantiate());
const cmsCache = new Map();
export async function cms(file) {
  if (!cmsCache.has(file)) cmsCache.set(file, createCms(await lcms(), profile(file)));
  return cmsCache.get(file);
}

/** Umwandeln mit Profil per Dateiname; schreibt das Ergebnis nach out/<outName>.pdf */
export async function convert(input, { profileFile, outName, ...options }) {
  const c = profileFile ? await cms(profileFile) : null;
  const r = convertPdf({ mupdf, cms: c, input, options: { profileName: profileFile, profileBytes: profileFile ? profile(profileFile) : undefined, ...options } });
  if (outName) fs.writeFileSync(path.join(OUT, outName + '.pdf'), r.bytes);
  return r;
}

/** Rekonstruierte figma-artige Eingabe(n) aus einer Referenzdatei (nur private Tests), zwischengespeichert in out/reconstructed/. */
export async function reconstructed(sollBytes, key, profileFile, customColors = []) {
  const dir = path.join(OUT, 'reconstructed');
  const files = () => fs.readdirSync(dir).filter((f) => new RegExp('^' + key + '_\\d+\\.pdf$').test(f)).sort((a, b) => parseInt(a.slice(key.length + 1)) - parseInt(b.slice(key.length + 1)));
  if (files().length) return files().map((f) => read(path.join(dir, f)));
  const { createReconstructor } = await import('../../private/test/lib/reconstruct.mjs');
  const r = createReconstructor(await lcms(), profile(profileFile), figmaSrgb, customColors);
  const pages = r.reconstruct(sollBytes);
  pages.forEach((b, i) => fs.writeFileSync(path.join(dir, `${key}_${i + 1}.pdf`), b));
  return pages;
}

/** Laufzeit und Spitzen-Speicher (RSS des Prozesses) messen. */
export async function measure(fn) {
  global.gc?.();
  const m0 = process.memoryUsage().rss;
  let peak = m0;
  const timer = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 20);
  const t0 = performance.now();
  try {
    const res = await fn();
    peak = Math.max(peak, process.memoryUsage().rss);
    return { res, ms: Math.round(performance.now() - t0), peakRssMB: Math.round(peak / 1e6), startRssMB: Math.round(m0 / 1e6) };
  } finally { clearInterval(timer); }
}

/** Ergebniszeile für den Bericht (out/results.jsonl) */
export function record(row) {
  fs.appendFileSync(path.join(OUT, 'results.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...row }) + '\n');
  console.log('   ' + JSON.stringify(row));
}
