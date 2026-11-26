// Öffentlicher Umwandlungstest ohne private Daten: ein selbst erzeugtes, Figma-artiges PDF (sRGB als ICCBased, wie
// Figma es schreibt) mit Markerfarbe, feiner Kontur, großer schwarzer Fläche, Farbfläche, Verlauf und Bild wird nach
// CMYK (FOGRA59, PDF/X-4, TrimBox/BleedBox) und nach Grau umgerechnet. Braucht die Profile aus "npm run profiles".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from './lib/env.mjs';
import * as I from './lib/inspect.mjs';
import { samplePdf } from './lib/sample.mjs';

const need = ['srgb.icc', 'eciCMYK_v2.icc', 'default_gray.icc'].filter((f) => !E.exists(E.ROOT + '/profiles/' + f));
const skip = need.length ? `Profile fehlen (${need.join(', ')}): npm run profiles` : false;

test('CMYK FOGRA59, PDF/X-4: Text und Linien 0/0/0/100, Fläche vierfarbig, alles ohne RGB, Boxen gesetzt', { skip }, async () => {
  const { bytes, report } = await E.convert(samplePdf(), {
    profileFile: 'eciCMYK_v2.icc', color: 'cmyk', black: 'textAndLines', markerColors: [[1, 1, 1]], pdfx4: true, trimBoxes: true,
    pages: [{ trim: [10, 10, 190, 190], bleed: [5, 5, 195, 195] }], outName: 'public_cmyk',
  });
  const ev = I.paintEvents(bytes);
  const fills = ev.filter((e) => e.kind === 'fillPath');
  assert.deepEqual(fills[0].color, [0, 0, 0, 1], 'Text (Markerfarbe) -> 0/0/0/100');
  assert.deepEqual(ev.find((e) => e.kind === 'strokePath').color, [0, 0, 0, 1], 'feine Kontur -> 0/0/0/100');
  const rich = fills[1].color;
  assert.equal(rich.length, 4);
  assert.ok(rich[3] > 0.8 && rich[0] > 0.5 && rich[1] > 0.4, 'große Fläche bleibt vierfarbig: ' + rich);
  assert.ok(fills[2].color.length === 4 && fills[2].color[1] > 0.9 && fills[2].color[2] > 0.8, 'Rot -> M/Y hoch: ' + fills[2].color);
  assert.equal(ev.find((e) => e.kind === 'fillImage').imgCs.includes('CMYK') || ev.find((e) => e.kind === 'fillImage').imgCs.includes('ICC'), true, 'Bild umgerechnet');
  assert.deepEqual(I.findRgb(bytes), [], 'kein RGB mehr im Dokument');
  assert.equal(report.pureBlack, 2);
  assert.equal(report.richBlack, 1);
  const x = I.pdfxInfo(bytes);
  assert.equal(x.pdfxVersion, 'PDF/X-4');
  assert.equal(x.outputIntent.cond, 'eciCMYK_v2.icc');
  assert.equal(x.outputIntent.N, 4);
  const b = I.pageBoxes(bytes)[0];
  assert.deepEqual(b.TrimBox, [10, 10, 190, 190]);
  assert.deepEqual(b.BleedBox, [5, 5, 195, 195]);
});

test('Graustufen (sGray): Markerfarbe wird Schwarz, alles einkanalig', { skip }, async () => {
  const { bytes } = await E.convert(samplePdf(), { profileFile: 'default_gray.icc', color: 'gray', black: 'textAndLines', markerColors: [[1, 1, 1]], pdfx4: true, outName: 'public_gray' });
  const ev = I.paintEvents(bytes).filter((e) => e.kind === 'fillPath' || e.kind === 'strokePath');
  for (const e of ev) assert.equal(e.color.length, 1, e.kind);
  assert.deepEqual(ev[0].color, [0], 'Text schwarz');
  assert.deepEqual(I.findRgb(bytes), []);
  assert.equal(I.pdfxInfo(bytes).outputIntent.N, 1);
});

test('Stufe "Alles rein schwarz": auch die große Fläche 0/0/0/100', { skip }, async () => {
  const { bytes, report } = await E.convert(samplePdf(), { profileFile: 'eciCMYK_v2.icc', color: 'cmyk', black: 'all', markerColors: [[1, 1, 1]] });
  const fills = I.paintEvents(bytes).filter((e) => e.kind === 'fillPath');
  assert.deepEqual(fills[1].color, [0, 0, 0, 1]);
  assert.equal(report.richBlack, 0);
});
