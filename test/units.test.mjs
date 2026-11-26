// Einzelteile: JPEG, Farbsammlungen, Dateinamen, Boxen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from './lib/env.mjs';
import { encodeJpeg } from '../src/convert/jpeg.js';
import { parseCollection, exact8 } from '../src/convert/colors.js';
import { safeName, zipName } from '../src/convert/job.js';
import { sliceToPdfRect, pdfRectToSlice, pageFromFrame } from '../src/convert/boxes.js';
import { PROFILES, EXPORT_PRESETS } from '../src/convert/presets.js';
import { rawStreamBytes } from '../src/convert/mu.js';
import { rawCMYK } from '../tools/jpegraw.mjs';

const markers = (j) => {
  const m = []; let i = 2;
  while (i < j.length && j[i] === 0xff && j[i + 1] !== 0xda) {
    const k = j[i + 1], l = (j[i + 2] << 8) | j[i + 3];
    if (k === 0xc0) m.push('SOF0 ' + [...Array(j[i + 9])].map((_, c) => (j[i + 11 + c * 3] >> 4) + 'x' + (j[i + 11 + c * 3] & 15) + 'q' + j[i + 12 + c * 3]).join(' '));
    else if (k === 0xc2) m.push('SOF2');
    else if (k === 0xee) m.push('Adobe t' + j[i + 15]);
    else if (k === 0xdb) m.push('DQT ' + [...j.slice(i + 5, i + 9)].join(','));
    i += 2 + l;
  }
  return m;
};

test('JPEG: Rundreise CMYK, RGB, Grau ohne grobe Fehler', () => {
  for (const ch of [1, 3, 4]) {
    const w = 97, h = 61; // nicht durch 16 teilbar: Randblöcke
    const data = new Uint8Array(w * h * ch);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < ch; k++) data[(y * w + x) * ch + k] = Math.round(((x + y * 2 + k * 40) % 256));
    const j = encodeJpeg({ width: w, height: h, channels: ch, data, quality: 95 });
    let px;
    if (ch === 4) px = rawCMYK(j).data;
    else { const img = new E.mupdf.Image(j); const p = img.toPixmap(); px = Uint8Array.from(p.getPixels()); assert.equal(p.getWidth(), w); }
    let sum = 0; for (let i = 0; i < data.length; i++) sum += Math.abs(px[i] - data[i]);
    assert.ok(sum / data.length < 3, `${ch} Kanäle: mittlere Abweichung ${sum / data.length}`);
  }
});

test('Exakte 8-Bit-Treffer wie Figma sie schreibt', () => {
  assert.deepEqual(exact8(0.392157, 0.058824, 0.160784), [100, 15, 41]);
  assert.equal(exact8(0.5, 0.5, 0.5), null);
});

test('Dateinamen aus Frame-Namen, ZIP-Name', () => {
  assert.equal(safeName('1 | Custom | 210x297 mm'), '1 _ Custom _ 210x297 mm');
  assert.equal(zipName(new Date(2026, 10, 25, 9, 54, 3)), 'export_25_11_2026_095403.zip');
});

test('Slice "Trimbox" -> PDF-Koordinaten (y nach oben), Beschnitt -> BleedBox', () => {
  const H = 858.8976;
  const r = sliceToPdfRect(H, { x: 8.504, y: 8.504, width: 595.275, height: 841.89 });
  assert.ok(Math.abs(r[1] - (H - 8.504 - 841.89)) < 1e-9 && Math.abs(r[3] - (H - 8.504)) < 1e-9);
  const back = pdfRectToSlice(H, r);
  for (const [k, v] of Object.entries({ x: 8.504, y: 8.504, width: 595.275, height: 841.89 })) assert.ok(Math.abs(back[k] - v) < 1e-9, k);
  const p = pageFromFrame({ width: 612.28, height: H, slice: { x: 20, y: 20, width: 500, height: 700 }, bleed: { top: 8.5, right: 8.5, bottom: 8.5, left: 8.5 }, scale: 2 });
  assert.deepEqual(p.bleed.map((v) => +v.toFixed(3)), [11.5, H - 720 - 8.5, 528.5, H - 20 + 8.5].map((v) => +v.toFixed(3)));
  assert.equal(p.rescale, true);
});

test('25 Profile, 11 Export-Presets', () => {
  assert.equal(PROFILES.length, 25);
  assert.equal(EXPORT_PRESETS.length, 11);
  assert.equal(PROFILES.filter((p) => p.default).length, 1);
});
