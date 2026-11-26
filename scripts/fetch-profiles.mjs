// npm run profiles: holt die ICC-Profile nach profiles/ (der Ordner ist in .gitignore, die Profile werden nicht
// weitergegeben, nur lokal ins Plugin gebündelt). Quellen und Lizenzen: README, Abschnitt "ICC-Profile".
//  - ECI (eci.org): Zip-Pakete, daraus nur die genannten .icc
//  - ICC Profile Registry (registry.color.org): Idealliance, VIGC, JPMA
//  - Adobe-Profile: aus dem Windows-Farbordner dieses Rechners (C:\Windows\System32\spool\drivers\color)
//  - default_gray.icc: Artifex sGray aus Ghostscript (AGPL-3.0), Graustufen-Export
//  - Gray.icm: nur für private Vergleichstests, aus einer Referenzdatei (fehlt sie, wird es übersprungen)
// Jede Datei wird geprüft (ICC-Kopf "acsp", Farbraum, Größe laut Kopf), dann steht alles in profiles/manifest.json.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import * as mupdf from 'mupdf';
import { PROFILES, GRAY_PROFILE } from '../src/convert/presets.js';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIR = path.join(ROOT, 'profiles');
const WINCOLOR = process.env.RAPPID_WINCOLOR || 'C:\\Windows\\System32\\spool\\drivers\\color';
const PRIV = path.join(ROOT, 'private/paths.json');
const ANALYSE = process.env.RAPPID_ANALYSE || (fs.existsSync(PRIV) ? path.resolve(ROOT, JSON.parse(fs.readFileSync(PRIV, 'utf8')).analyse || '') : '');
const REG = 'https://registry.color.org/profile-registry/profiles/';
fs.mkdirSync(DIR, { recursive: true });

/** Woher jedes Profil kommt. zip: Eintrag im Zip-Paket. */
export const SOURCES = {
  'eciCMYK_v2.icc': { url: 'https://eci.org/lib/exe/eci_cmyk_v2.zip', zip: 'eciCMYK_v2.icc', by: 'ECI' },
  'PSOcoated_v3.icc': { url: 'https://eci.org/lib/exe/pso-coated_v3.zip', zip: 'PSOcoated_v3.icc', by: 'ECI' },
  'PSOuncoated_v3_FOGRA52.icc': { url: 'https://eci.org/lib/exe/pso-uncoated_v3_fogra52.zip', zip: 'pso-uncoated_v3_FOGRA52/PSOuncoated_v3_FOGRA52.icc', by: 'ECI' },
  'PSO_Uncoated_ISO12647_eci.icc': { url: 'https://eci.org/lib/exe/eci_offset_2009.zip', zip: 'ECI_Offset_2009/PSO_Uncoated_ISO12647_eci.icc', by: 'ECI' },
  'ISOcoated_v2_eci.icc': { url: 'https://eci.org/lib/exe/eci_offset_2009.zip', zip: 'ECI_Offset_2009/ISOcoated_v2_eci.icc', by: 'ECI' },
  'ISOcoated_v2_300_eci.icc': { url: 'https://eci.org/lib/exe/eci_offset_2009.zip', zip: 'ECI_Offset_2009/ISOcoated_v2_300_eci.icc', by: 'ECI' },
  'GRACoL2013_CRPC6.icc': { url: REG + 'GRACoL2013_CRPC6.icc', by: 'Idealliance (ICC-Register)' },
  'GRACoL2013UNC_CRPC3.icc': { url: REG + 'GRACoL2013UNC_CRPC3.icc', by: 'Idealliance (ICC-Register)' },
  'SWOP2013C3_CRPC5.icc': { url: REG + 'SWOP2013C3_CRPC5.icc', by: 'Idealliance (ICC-Register)' },
  'GRACoL2006_Coated1v2.icc': { url: REG + 'GRACoL2006_Coated1v2.icc', by: 'Idealliance (ICC-Register)' },
  'SWOP2006_Coated3v2.icc': { url: REG + 'SWOP2006_Coated3v2.icc', by: 'Idealliance (ICC-Register)' },
  'SWOP2006_Coated5v2.icc': { url: REG + 'SWOP2006_Coated5v2.icc', by: 'Idealliance (ICC-Register)' },
  'Coated_Fogra39L_VIGC_300.icc': { url: REG + 'Coated_Fogra39L_VIGC_300.icc', by: 'VIGC (ICC-Register)' },
  'Coated_Fogra39L_VIGC_260.icc': { url: REG + 'Coated_Fogra39L_VIGC_260.icc', by: 'VIGC (ICC-Register)' },
  'Uncoated_Fogra47L_VIGC_300.icc': { url: REG + 'Uncoated_Fogra47L_VIGC_300.icc', by: 'VIGC (ICC-Register)' },
  'Uncoated_Fogra47L_VIGC_260.icc': { url: REG + 'Uncoated_Fogra47L_VIGC_260.icc', by: 'VIGC (ICC-Register)' },
  'JapanColor2011Coated.icc': { url: REG + 'JapanColor2011Coated.icc', by: 'JPMA (ICC-Register)' },
  'CoatedFOGRA39.icc': { local: 'CoatedFOGRA39.icc', by: 'Adobe (Windows-Farbordner)' },
  'JapanColor2001Coated.icc': { local: 'JapanColor2001Coated.icc', by: 'Adobe (Windows-Farbordner)' },
  'JapanColor2001Uncoated.icc': { local: 'JapanColor2001Uncoated.icc', by: 'Adobe (Windows-Farbordner)' },
  'JapanColor2002Newspaper.icc': { local: 'JapanColor2002Newspaper.icc', by: 'Adobe (Windows-Farbordner)' },
  'JapanColor2003WebCoated.icc': { local: 'JapanColor2003WebCoated.icc', by: 'Adobe (Windows-Farbordner)' },
  'JapanWebCoated.icc': { local: 'JapanWebCoated.icc', by: 'Adobe (Windows-Farbordner)' },
  'default_gray.icc': { url: 'https://raw.githubusercontent.com/ArtifexSoftware/ghostpdl/ghostpdl-10.04.0/iccprofiles/default_gray.icc', by: 'Artifex (Ghostscript, AGPL-3.0)' },
  'srgb.icc': { url: 'https://raw.githubusercontent.com/ArtifexSoftware/ghostpdl/ghostpdl-10.04.0/iccprofiles/srgb.icc', by: 'Artifex (Ghostscript, AGPL-3.0), nur für Tests' },
  'Gray.icm': { fromPdf: '02_grayscale_x4_trim.pdf', by: 'Referenzdatei (nur private Vergleichstests)', optional: true },
  // nicht sauber beschaffbar: im Menü ausgegraut
  'SWOP2013C5.icc': { unavailable: 'Unter diesem Namen nicht veröffentlicht (nur SWOP2013C3_CRPC5 im ICC-Register)' },
  'generic_cmyk.icc': { unavailable: 'Vermutlich Apples "Generic CMYK", nur in macOS enthalten, ohne Weitergaberecht' },
};

/** Prüft ICC-Kopf; Rückgabe {space, desc} oder Fehler. */
export function checkIcc(b, name) {
  if (b.length < 132 || new TextDecoder('latin1').decode(b.subarray(36, 40)) !== 'acsp') throw new Error(name + ': kein ICC-Profil (vermutlich HTML statt Datei)');
  const declared = new DataView(b.buffer, b.byteOffset).getUint32(0);
  if (declared !== b.length) throw new Error(`${name}: Größe ${b.length} statt ${declared} laut Kopf`);
  return { space: new TextDecoder('latin1').decode(b.subarray(16, 20)).trim(), version: b[8] + '.' + (b[9] >> 4) };
}

const cache = new Map();
async function fetchBytes(url) {
  if (cache.has(url)) return cache.get(url);
  const r = await fetch(url, { headers: { 'User-Agent': 'rappid-profile-fetch' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  cache.set(url, b);
  return b;
}

const manifest = { created: new Date().toISOString(), profiles: [] };
const want = [...PROFILES.map((p) => p.file), GRAY_PROFILE.file, 'srgb.icc', 'Gray.icm'];
let ok = 0, missing = 0;
for (const file of want) {
  const src = SOURCES[file];
  const target = path.join(DIR, file);
  try {
    if (!src) throw new Error('keine Quelle hinterlegt');
    if (src.unavailable) { manifest.profiles.push({ file, available: false, reason: src.unavailable }); console.log(`-  ${file}: nicht verfügbar (${src.unavailable})`); missing++; continue; }
    let bytes;
    if (fs.existsSync(target) && !process.argv.includes('--force')) bytes = new Uint8Array(fs.readFileSync(target));
    else if (src.local) {
      const p = path.join(WINCOLOR, src.local);
      if (!fs.existsSync(p)) throw new Error('nicht gefunden: ' + p);
      bytes = new Uint8Array(fs.readFileSync(p));
    } else if (src.fromPdf) {
      const p = path.join(ANALYSE, 'exports', src.fromPdf);
      if (!fs.existsSync(p)) { if (src.optional) { console.log(`-  ${file}: übersprungen (nur private Vergleichstests)`); continue; } throw new Error('nicht gefunden: ' + p); }
      const doc = mupdf.PDFDocument.openDocument(fs.readFileSync(p), 'application/pdf');
      const buf = doc.getTrailer().get('Root').get('OutputIntents').get(0).get('DestOutputProfile').readStream();
      bytes = buf.asUint8Array().slice();
      buf.destroy(); doc.destroy();
    } else if (src.zip) {
      const z = await fetchBytes(src.url);
      if (z[0] !== 0x50 || z[1] !== 0x4b) throw new Error(src.url + ': keine Zip-Datei (eci.org leitet alte Links auf HTML um)');
      const entries = unzipSync(z, { filter: (f) => f.name === src.zip });
      if (!entries[src.zip]) throw new Error(`${src.url}: ${src.zip} fehlt im Paket`);
      bytes = entries[src.zip];
    } else bytes = await fetchBytes(src.url);
    const info = checkIcc(bytes, file);
    fs.writeFileSync(target, bytes);
    manifest.profiles.push({ file, available: true, bytes: bytes.length, space: info.space, iccVersion: info.version, source: src.url || src.local || src.fromPdf, by: src.by, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
    console.log(`ok ${file.padEnd(32)} ${(bytes.length / 1e6).toFixed(2).padStart(5)} MB  ${info.space} v${info.version}  ${src.by}`);
    ok++;
  } catch (e) {
    manifest.profiles.push({ file, available: false, reason: e.message });
    console.log(`!! ${file}: ${e.message}`);
    missing++;
  }
}
fs.writeFileSync(path.join(DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
const total = manifest.profiles.filter((p) => p.available).reduce((a, p) => a + p.bytes, 0);
console.log(`\n${ok} Profile bereit (${(total / 1e6).toFixed(1)} MB), ${missing} nicht verfügbar. Übersicht: profiles/manifest.json`);
