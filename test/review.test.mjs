// Review: DPI, Preflight, Erkennung von Endformat und Beschnitt (Logik und Hauptprogramm mit nachgestellter Figma-API).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFigma, solid } from './lib/figmock.mjs';
import { imageDpi, evaluatePreflight, detectLayout, matchPreset, fmtSize, fmtBleed, DETECTED } from '../src/shared/review.js';
import { computeCreate } from '../src/shared/create.js';
import { SELFTEST_CASES } from '../src/shared/selftest-cases.js';

const IMG = { w: 442, h: 457 };
const fillNode = (w) => ({ w, h: (w * 457) / 442 });

test('DPI: 530, 159, 1061, 133 (FILL) und 265 (CROP)', () => {
  const d = [60, 200, 30, 240].map((w) => Math.round(imageDpi({ scaleMode: 'FILL' }, fillNode(w), IMG).dpi));
  assert.deepEqual(d, [530, 159, 1061, 133]);
  const crop = imageDpi({ scaleMode: 'CROP', imageTransform: [[0.5, 0, 0.25], [0, 0.5, 0.25]] }, fillNode(60), IMG);
  assert.equal(Math.round(crop.dpi), 265);
  assert.equal(crop.visible, 0.25);
  assert.equal(Math.round(imageDpi({ scaleMode: 'FIT' }, { w: 221, h: 400 }, IMG).dpi), 144);
  assert.equal(Math.round(imageDpi({ scaleMode: 'TILE', scalingFactor: 0.5 }, { w: 500, h: 500 }, IMG).dpi), 144);
  const fill = imageDpi({ scaleMode: 'FILL' }, { w: 442, h: 100 }, IMG);
  assert.ok(Math.abs(fill.visible - 100 / 457) < 1e-9, 'FILL beschneidet oben/unten');
});

test('Druckcheck: 1 Warnung, 2 Hinweise für die fünf Testbilder', () => {
  const f = (name, dpi, visible = 1, n = 1) => ({ nodeId: name, nodeName: name, visibleImageFills: n, dpi, visible });
  const r = evaluatePreflight([f('Image small', 530), f('Image medium', 159), f('Image cropped', 265, 0.25), f('Image tiny', 1061), f('Image large', 133)]);
  assert.equal(r.summary, '1 Warnung, 2 Hinweise');
  assert.deepEqual(r.checks.map((c) => [c.id, c.severity, c.items.length]), [['lowres', 'warning', 1], ['highres', 'alert', 1], ['cropped', 'alert', 1], ['stacked', 'passed', 0]]);
  // Schwellen
  const one = (dpi) => evaluatePreflight([f('x', dpi)]).checks.find((c) => c.id === 'lowres').severity;
  assert.deepEqual([one(71.9), one(72), one(149.9), one(150)], ['issue', 'warning', 'warning', 'passed']);
  assert.equal(evaluatePreflight([f('x', 600)]).checks.find((c) => c.id === 'highres').severity, 'passed');
  assert.equal(evaluatePreflight([f('x', 601)]).checks.find((c) => c.id === 'highres').severity, 'alert');
  assert.equal(evaluatePreflight([f('x', 300, 1, 2), f('x', 300, 1, 2)]).checks.find((c) => c.id === 'stacked').items.length, 1);
  assert.equal(evaluatePreflight([{ nodeId: 'e', nodeName: 'e', visibleImageFills: 1, error: 'kaputt' }]).summary, 'Bestanden, einige Bilder nicht geprüft');
  assert.equal(evaluatePreflight([f('x', 300)]).summary, 'Bestanden');
});

test('Erkennung: Haas-Print-Seite, Slice, Beschnitt-Grids, Ebenengröße', () => {
  const spec = computeCreate(SELFTEST_CASES[2].settings); // A5, Beschnitt 3/5/2/4, Schnittmarken Offset 3
  const f = spec.frames[0];
  const plugin = detectLayout({ width: f.width, height: f.height, created: spec.pluginData, slice: f.slice, grids: f.grids });
  assert.equal(plugin.detected, DETECTED.plugin);
  assert.equal(fmtSize(plugin.trim.w, plugin.trim.h, 'mm'), '148 × 210 mm');
  assert.equal(fmtBleed(plugin.bleed, 'mm'), 'oben 3, unten 5, links 2, rechts 4 mm', 'Beschnitt ohne Offset der Schnittmarken');
  const slice = detectLayout({ width: f.width, height: f.height, created: null, slice: f.slice, grids: [] });
  assert.equal(slice.detected, DETECTED.slice);
  assert.equal(fmtBleed(slice.bleed, 'mm'), 'oben 6, unten 8, links 5, rechts 7 mm', 'fremde Seite: Abstand Slice bis Kante');
  const b = computeCreate(SELFTEST_CASES[1].settings).frames[0]; // A4, Beschnitt 3, Ränder 10
  const guides = detectLayout({ width: b.width, height: b.height, created: null, slice: null, grids: b.grids });
  assert.equal(guides.detected, DETECTED.guides);
  assert.equal(fmtSize(guides.trim.w, guides.trim.h, 'mm'), '210 × 297 mm');
  assert.equal(fmtBleed(guides.bleed, 'mm'), '3 mm (alle Seiten)');
  assert.equal(matchPreset(guides.trim.w, guides.trim.h), 'A4');
  assert.equal(fmtSize(guides.trim.w, guides.trim.h, 'in'), '8.268 × 11.693 in');
  assert.equal(fmtSize(guides.layer.w, guides.layer.h, 'px'), '612.3 × 858.9 px');
  const plain = detectLayout({ width: 500, height: 300, created: null, slice: null, grids: [] });
  assert.equal(plain.detected, DETECTED.size);
  assert.equal(plain.bleed, null);
  assert.equal(matchPreset(841.89, 595.276), 'A4 (quer)');
});

test('Hauptprogramm: Layout-Zeilen, DPI mit "Mixed" und "Error", Preflight-Bericht', async () => {
  const m = createFigma({ images: { h1: { width: 442, height: 457 }, h2: { width: 4000, height: 3200 } } });
  globalThis.figma = m.figma;
  const { createPages } = await import('../src/plugin/main/create.js');
  const review = await import('../src/plugin/main/review.js');
  const r = await createPages(SELFTEST_CASES[1].settings);
  const fr = await m.figma.getNodeByIdAsync(r.frameIds[0]);
  const img = (name, w, fills) => { const n = m.figma.createRectangle(); Object.assign(n, { name, fills }); n.resize(w, (w * 457) / 442); fr.appendChild(n); return n; };
  img('Bild groß', 240, [{ type: 'IMAGE', imageHash: 'h1', scaleMode: 'FILL', visible: true }]);
  img('Bild doppelt', 200, [{ type: 'IMAGE', imageHash: 'h2', scaleMode: 'FILL', visible: true }, { type: 'IMAGE', imageHash: 'h1', scaleMode: 'FILL', visible: true }]);
  img('Bild kaputt', 60, [{ type: 'IMAGE', imageHash: 'fehlt', scaleMode: 'FILL', visible: true }]);
  m.figma.currentPage.selection = [fr];
  const rows = review.layoutRows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].detected, DETECTED.plugin);
  assert.equal(rows[0].match, 'A4');
  assert.equal(review.selectionCount().images, 3);
  const dpi = await review.dpiRows();
  const by = (n) => dpi.find((x) => x.name === n);
  assert.equal(by('Bild groß').dpi, 133);
  assert.equal(by('Bild doppelt').mixed, true);
  assert.equal(Math.round(by('Bild doppelt').fills[0].dpi), 159, 'oberste Füllung zuerst');
  assert.equal(by('Bild kaputt').error, true);
  const rep = await review.preflightReport();
  assert.equal(rep.layers, 1);
  assert.equal(rep.checks.find((c) => c.id === 'stacked').items[0].name, 'Bild doppelt');
  assert.equal(rep.unchecked, 1);
  assert.match(rep.summary, /Warnung/);
});
