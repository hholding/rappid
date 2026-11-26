// Hauptprogramm Export (Figma-API nachgestellt) und Zustand des Export-Tabs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFigma, solid } from './lib/figmock.mjs';
import { EXPORT_PRESETS } from '../src/convert/presets.js';
import { stateFromPreset, optionsFromState, isModified } from '../src/shared/exportstate.js';
import { frameName, orderFrames } from '../src/shared/naming.js';
import * as mod from '../src/plugin/main/export.js';
import * as black from '../src/plugin/black.js';

function setup() {
  const m = createFigma();
  globalThis.figma = m.figma;
  return m;
}

function testFrame(figma) {
  const f = figma.createFrame(); f.name = '1 | Custom | 210x297 mm'; f.x = 100; f.y = 50; f.resize(612.28, 858.9); f.fills = [solid(1, 1, 1)];
  const add = (n, props) => { Object.assign(n, props); f.appendChild(n); return n; };
  return {
    f,
    slice: add(figma.createSlice(), { name: 'Trimbox', x: 8.504, y: 8.504, width: 595.28, height: 841.89 }),
    text: add(figma.createText(), { name: 'Schwarzer Text', fills: [solid(0, 0, 0)] }),
    redText: add(figma.createText(), { name: 'Roter Text', fills: [solid(1, 0, 0)] }),
    rect: add(figma.createRectangle(), { name: 'Schwarze Fläche', fills: [solid(0, 0, 0)] }),
    thin: add(figma.createRectangle(), { name: 'Kontur 0,5 pt', fills: [], strokes: [solid(0, 0, 0)], strokeWeight: 0.5 }),
    thick: add(figma.createRectangle(), { name: 'Kontur 3 pt', fills: [], strokes: [solid(0, 0, 0)], strokeWeight: 3 }),
    line: add(figma.createLine(), { name: 'Linie 4 pt', strokes: [solid(0, 0, 0)], strokeWeight: 4 }),
    hidden: add(figma.createRectangle(), { name: 'Versteckt', fills: [solid(0, 0, 0)], visible: false }),
  };
}
const isM = (p) => [p.color.r, p.color.g, p.color.b].every((v) => Math.round(v * 255) === 1);

test('Markerfarbe: #010101, belegt -> nächste; Text, Konturen <= 2 pt, Linien markiert; Fläche und 3-pt-Kontur nicht', async () => {
  const { figma } = setup();
  const n = testFrame(figma);
  const copy = n.f.clone();
  const r = await black.applyMarkers(copy);
  assert.deepEqual(r.marker, [1, 1, 1]);
  const by = (name) => copy.findOne((x) => x.name === name);
  assert.ok(isM(by('Schwarzer Text').fills[0]));
  assert.ok(!isM(by('Roter Text').fills[0]));
  assert.ok(isM(by('Kontur 0,5 pt').strokes[0]));
  assert.ok(!isM(by('Kontur 3 pt').strokes[0]));
  assert.ok(isM(by('Linie 4 pt').strokes[0]), 'Linien-Ebenen unabhängig von der Stärke');
  assert.equal(by('Schwarze Fläche').fills[0].color.r, 0, 'Fläche bleibt #000000');
  assert.deepEqual([r.texts, r.strokes, r.lines], [1, 1, 1]);
  assert.equal(n.text.fills[0].color.r, 0, 'Frame im Dokument unverändert');
  n.redText.fills = [solid(1 / 255, 1 / 255, 1 / 255)];
  const r2 = await black.applyMarkers(n.f.clone());
  assert.deepEqual(r2.marker, [1, 0, 0], 'belegte Markerfarbe wird übersprungen');
});

test('Text mit gemischten Füllungen: nur die schwarzen Abschnitte werden markiert', async () => {
  const { figma } = setup();
  const f = figma.createFrame();
  const t = figma.createText(); f.appendChild(t);
  t.fills = figma.mixed;
  t.characters = 'Schwarz und Rot';
  t.segments = [{ start: 0, end: 7, fills: [solid(0, 0, 0)] }, { start: 7, end: 15, fills: [solid(1, 0, 0)] }];
  const r = await black.applyMarkers(f);
  assert.equal(r.texts, 1);
  assert.ok(isM(t.segments[0].fills[0]));
  assert.equal(t.segments[1].fills[0].color.r, 1);
});

test('Bericht: vierfarbig bleibende Ebenen beim Namen je Stufe', () => {
  const { figma } = setup();
  const n = testFrame(figma);
  const names = (mode, c) => mod.richBlackLayers(n.f, mode, c).map((x) => x.name).sort();
  assert.deepEqual(names('textAndLines'), ['Kontur 3 pt', 'Schwarze Fläche']);
  assert.deepEqual(names('original'), ['Kontur 0,5 pt', 'Kontur 3 pt', 'Linie 4 pt', 'Schwarze Fläche', 'Schwarzer Text']);
  assert.deepEqual(names('all'), []);
  assert.deepEqual(names('original', true), [], 'eigene Zuordnung für 000000');
});

test('exportFrames: Reihenfolge, Trimbox relativ zum Frame, Kopie mit Marker wird gelöscht', async () => {
  const { figma, page } = setup();
  const a = testFrame(figma).f; a.name = '10 | Custom | 210x297 mm';
  const b = testFrame(figma).f; b.name = '2 | Custom | 210x297 mm'; b.x = 900;
  figma.currentPage.selection = [a, b];
  const before = page.children.length;
  const out = await mod.exportFrames({ order: 'name', black: 'textAndLines', custom000: false });
  assert.deepEqual(out.map((x) => x.name), ['2 | Custom | 210x297 mm', '10 | Custom | 210x297 mm']);
  for (const [k, v] of Object.entries({ x: 8.504, y: 8.504, width: 595.28, height: 841.89 })) assert.ok(Math.abs(out[0].slice[k] - v) < 1e-9, k);
  assert.deepEqual(out[0].marker, [1, 1, 1]);
  assert.equal(page.children.length, before, 'keine Kopie übrig');
  assert.deepEqual(out[0].richBlack.map((x) => x.name).sort(), ['Kontur 3 pt', 'Schwarze Fläche']);
  const ltr = await mod.exportFrames({ order: 'ltr', black: 'original' });
  assert.deepEqual(ltr.map((x) => x.name), ['10 | Custom | 210x297 mm', '2 | Custom | 210x297 mm']);
  assert.equal(ltr[0].marker, null);
});

test('Auswahl: nur Frames, Scale Factor nur bei selbst angelegten Seiten (auch Frame-Daten der Vorgängerversion)', () => {
  const { figma } = setup();
  const a = testFrame(figma).f;
  const b = figma.createFrame(); b.name = 'Fremd';
  a.setPluginData('haas', JSON.stringify({ created: true, scale: 2 }));
  figma.currentPage.selection = [a, b, figma.createRectangle()];
  const s = mod.exportSelection();
  assert.equal(s.length, 2);
  assert.deepEqual(s.map((x) => [x.created, x.scale, x.hasTrim]), [[true, 2, true], [false, 1, false]]);
});

test('Vorlagen -> Umwandlungsoptionen', () => {
  const o = (id) => optionsFromState(stateFromPreset(EXPORT_PRESETS.find((p) => p.id === id)));
  assert.deepEqual([o('cmyk-eu').color, o('cmyk-eu').profileName, o('cmyk-eu').pdfx4, o('cmyk-eu').trimBoxes, o('cmyk-eu').maxDpi], ['cmyk', 'eciCMYK_v2.icc', true, true, null]);
  assert.equal(o('cmyk-us').profileName, 'GRACoL2013_CRPC6.icc');
  assert.equal(o('cmyk-jp').profileName, 'JapanColor2011Coated.icc');
  assert.deepEqual([o('gray').color, o('gray').profileName], ['gray', 'default_gray.icc']);
  assert.deepEqual(['web-original', 'web-veryhigh', 'web-high', 'web-medium', 'web-low'].map((id) => [o(id).color, o(id).maxDpi, o(id).pdfx4]), [['rgb', null, false], ['rgb', 600, false], ['rgb', 300, false], ['rgb', 150, false], ['rgb', 72, false]]);
  assert.deepEqual([o('basic').color, o('basic').exportAs, o('basic-bulk').exportAs], ['rgb', 'single', 'separate']);
  const eu = EXPORT_PRESETS.find((p) => p.id === 'cmyk-eu');
  const s = stateFromPreset(eu);
  assert.equal(isModified(s, eu), false);
  assert.equal(isModified({ ...s, illustrator: true }, eu), true);
});

test('Frame-Namen und Exportreihenfolge', () => {
  assert.equal(frameName({ presetLabel: { name: 'A4' }, w: 210, h: 297, unit: 'mm', pages: 1, index: 0 }), 'A4 | 210x297 mm');
  assert.equal(frameName({ presetLabel: null, w: 148, h: 210, unit: 'mm', pages: 1, index: 0 }), 'Custom | 148x210 mm');
  assert.equal(frameName({ presetLabel: { name: 'A4' }, w: 210, h: 297, unit: 'mm', pages: 3, index: 0 }), '1 | Custom | 210x297 mm');
  assert.equal(frameName({ presetLabel: { name: 'Custom 148x210 mm', custom: true }, w: 148, h: 210, unit: 'mm', pages: 1, index: 0 }), 'Custom 148x210 mm | 148x210 mm');
  assert.equal(frameName({ presetLabel: { name: 'Letter' }, w: 8.5, h: 11, unit: 'in', pages: 1, index: 0 }), 'Letter | 8.5x11 in');
  assert.deepEqual(orderFrames([{ name: '10', x: 0, y: 0 }, { name: '2', x: 5, y: 0 }, { name: '1', x: 9, y: 0 }]).map((f) => f.name), ['1', '2', '10']);
  assert.deepEqual(orderFrames([{ name: 'a', x: 50, y: 10 }, { name: 'b', x: 0, y: 10 }, { name: 'c', x: 0, y: 0 }], 'ttb').map((f) => f.name), ['c', 'b', 'a']);
});
