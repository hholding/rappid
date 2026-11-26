// Bildvergleich Ergebnis gegen Eingabe ("Softproof"):
//   Erwarteter Eindruck: Eingabe in sRGB gerendert, dann sRGB -> Druckprofil -> sRGB (zeigt die Grenzen des Druckfarbraums)
//   Ergebnis:      Ausgabe von mupdf nach sRGB gerendert; DeviceCMYK läuft dabei über das eingebettete OutputIntent
//                  (so sieht es ein Betrachter; Transparenz wird wie bei der Eingabe im Zielraum RGB verrechnet)
// Die Differenz zeigt Fehler der Umwandlung, nicht die Grenzen des Farbraums. Schreibt Soll|Ergebnis|Differenz als PNG.
import fs from 'node:fs';
import path from 'node:path';
import * as E from './env.mjs';

const fmt = (pt, ch, b) => (pt << 16) | (ch << 3) | b;

function render(bytes, cs, zoom) {
  const doc = E.mupdf.Document.openDocument(bytes, 'application/pdf');
  const page = doc.loadPage(0);
  const pix = page.toPixmap(E.mupdf.Matrix.scale(zoom, zoom), cs, false);
  const w = pix.getWidth(), h = pix.getHeight(), n = pix.getNumberOfComponents(), st = pix.getStride();
  const src = pix.getPixels();
  const px = new Uint8Array(w * h * n);
  for (let y = 0; y < h; y++) px.set(src.subarray(y * st, y * st + w * n), y * w * n);
  pix.destroy(); page.destroy(); doc.destroy();
  return { w, h, n, px };
}

/**
 * @returns {{mean:number, p99:number, over:number, png:string}} Abweichungen je Kanal in 0..255, over = Anteil Pixel mit Abweichung > 16
 */
export async function proof(input, output, profileFile, name, { zoom = 1, gray = false, regions = {}, direct = false } = {}) {
  const lcms = await E.lcms();
  const prof = E.profile(profileFile);
  const dst = lcms.cmsOpenProfileFromMem(prof, prof.length);
  const srgb = lcms.cmsOpenProfileFromMem(E.figmaSrgb, E.figmaSrgb.length);
  const PT = gray ? 3 : 6, NC = gray ? 1 : 4;
  const fwd = lcms.cmsCreateTransform(srgb, fmt(4, 3, 1), dst, fmt(PT, NC, 1), 1, 0x2000);
  const back = lcms.cmsCreateTransform(dst, fmt(PT, NC, 1), srgb, fmt(4, 3, 1), 1, 0x2000);
  const a = render(input, E.mupdf.ColorSpace.DeviceRGB, zoom);
  const b = render(output, E.mupdf.ColorSpace.DeviceRGB, zoom);
  const N = a.w * a.h;
  const strip = (t, src, nIn, nOut) => { const out = new Uint8Array(N * nOut); for (let p = 0; p < N; p += 1 << 18) { const c = Math.min(1 << 18, N - p); out.set(lcms.cmsDoTransform(t, src.subarray(p * nIn, (p + c) * nIn), c).subarray(0, c * nOut), p * nOut); } return out; };
  // direct: Eingabe ist schon ein Druck-PDF (z. B. eine Referenz) -> beide gleich gerendert vergleichen
  const expected = direct ? a.px : strip(back, strip(fwd, a.px, 3, NC), NC, 3);
  const actual = b.px;
  const hist = new Uint32Array(256);
  let sum = 0, over = 0;
  const diff = new Uint8Array(N * 3);
  for (let i = 0; i < N; i++) {
    let m = 0;
    for (let k = 0; k < 3; k++) { const d = Math.abs(expected[i * 3 + k] - actual[i * 3 + k]); sum += d; m = Math.max(m, d); hist[d]++; }
    if (m > 16) over++;
    const v = Math.min(255, m * 4);
    diff[i * 3] = 255; diff[i * 3 + 1] = 255 - v; diff[i * 3 + 2] = 255 - v;
  }
  let acc = 0, p99 = 0;
  for (let d = 0; d < 256; d++) { acc += hist[d]; if (acc >= N * 3 * 0.99) { p99 = d; break; } }
  // Soll | Ergebnis | Differenz (rot = Abweichung x4) nebeneinander
  const W = a.w * 3 + 20;
  const pix = new E.mupdf.Pixmap(E.mupdf.ColorSpace.DeviceRGB, [0, 0, W, a.h], false);
  const dst8 = pix.getPixels(); const ps = pix.getStride();
  dst8.fill(255);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) for (let k = 0; k < 3; k++) {
    const i = (y * a.w + x) * 3 + k;
    dst8[y * ps + x * 3 + k] = expected[i];
    dst8[y * ps + (a.w + 10 + x) * 3 + k] = actual[i];
    dst8[y * ps + (2 * a.w + 20 + x) * 3 + k] = diff[i];
  }
  const png = path.join(E.OUT, `proof_${name}.png`);
  fs.writeFileSync(png, pix.asPNG());
  pix.destroy();
  for (const t of [fwd, back]) lcms.cmsDeleteTransform(t);
  lcms.cmsCloseProfile(dst); lcms.cmsCloseProfile(srgb);
  // Felder (pt, y von oben): Mittel und Maximum
  const reg = {};
  for (const [k, [x0, y0, x1, y1]] of Object.entries(regions)) {
    let rs = 0, rm = 0, rn = 0;
    for (let y = Math.round(y0 * zoom); y < Math.round(y1 * zoom); y++) for (let x = Math.round(x0 * zoom); x < Math.round(x1 * zoom); x++) for (let c = 0; c < 3; c++) { const i = (y * a.w + x) * 3 + c; const d = Math.abs(expected[i] - actual[i]); rs += d; rm = Math.max(rm, d); rn++; }
    reg[k] = { mean: +(rs / rn).toFixed(2), max: rm };
  }
  return { mean: sum / (N * 3), p99, over: over / N, png, regions: reg };
}
