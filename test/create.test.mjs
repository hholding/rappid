// Anlegen: Geometrie, Umsetzung in Figma (nachgestellt) mit dem Selbsttest, Fehlermeldungen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFigma, STARTER_PAGE_ERROR } from './lib/figmock.mjs';
import { friendlyError, ACTIONS } from '../src/plugin/main/errors.js';
import { computeCreate } from '../src/shared/create.js';
import { SELFTEST_CASES } from '../src/shared/selftest-cases.js';
import { sliceToPdfRect } from '../src/convert/boxes.js';
import { convert, toPx } from '../src/shared/units.js';
import { DOC_PRESETS } from '../src/shared/docpresets.js';
import * as E from './lib/env.mjs';
import * as I from './lib/inspect.mjs';

const mm = (v) => (v * 72) / 25.4;
const near = (a, b, t = 0.01) => Math.abs(a - b) <= t;

test('A4 ungerundet 595.276 x 841.89 px, Letter 612 x 792', () => {
  const a4 = DOC_PRESETS.find((p) => p.id === 'a4');
  assert.ok(near(toPx(a4.w, 'mm'), 595.276, 0.001) && near(toPx(a4.h, 'mm'), 841.89, 0.001));
  assert.deepEqual([toPx(8.5, 'in'), toPx(11, 'in')], [612, 792]);
  assert.equal(DOC_PRESETS.length, 16);
  assert.equal(convert(0.125, 'in', 'mm'), 3.18);
  assert.equal(convert(3, 'mm', 'in'), 0.118);
});

test('Grids: Reihenfolge Beschnittzone, Offset-Zone, Ränder; Farben und Deckkraft', () => {
  const { frames } = computeCreate({ ...SELFTEST_CASES[1].settings, cropMarks: true, offset: 3 });
  const g = frames[0].grids;
  assert.equal(g.length, 12);
  assert.deepEqual(g.map((x) => `${x.pattern} ${x.alignment}`).slice(0, 4), ['ROWS MIN', 'ROWS MAX', 'COLUMNS MIN', 'COLUMNS MAX']);
  assert.ok(g.slice(0, 8).every((x) => x.color.r === 1 && x.color.g === 0 && x.color.b === 0 && x.color.a === 0.1));
  assert.ok(g.slice(8).every((x) => x.color.r === 0 && near(x.color.g, 0x29 / 255, 1e-9) && x.color.b === 1 && x.color.a === 0.05));
  assert.ok(near(g[0].sectionSize, mm(6)), 'Beschnittzone = Beschnitt + Offset');
  assert.ok(near(g[4].sectionSize, mm(3)), 'Offset-Zone');
  assert.ok(near(g[8].sectionSize, mm(16)), 'Ränder ab Frame-Kante: Beschnitt + Offset + Rand');
  assert.ok(g.every((x) => x.count === 1 && x.gutterSize === 1 && x.offset === 0));
});

test('Selbsttest Create im Starter-Tarif (3 Seiten): keine neue Seite, prüft auf der aktuellen Seite und räumt auf', async () => {
  const { figma, page } = createFigma(); // Starter-Tarif, Datei hat schon 3 Seiten
  globalThis.figma = figma;
  assert.throws(() => figma.createPage(), /Starter plan only comes with 3 pages/, 'nachgestellte API wirft wie Figma');
  const own = figma.createRectangle(); own.name = 'Eigene Ebene'; own.x = 100; own.resize(500, 400);
  page.selection = [own];
  const { runSelfTest } = await import('../src/plugin/main/selftest.js');
  const msg = await runSelfTest('de');
  assert.match(msg, /^Selbsttest Create bestanden: 5 Varianten, 4 Grid-Style\(s\) neu\. Testframes wieder entfernt\./, msg);
  assert.equal(figma.root.children.length, 3, 'keine Figma-Seite angelegt');
  assert.equal(figma.currentPage, page, 'auf der aktuellen Seite geblieben');
  assert.deepEqual(page.children.map((n) => n.name), ['Eigene Ebene'], 'Testframes wieder gelöscht, eigene Ebene unberührt');
  assert.equal((await figma.getLocalGridStylesAsync()).length, 0, 'neue Grid-Styles wieder gelöscht');
  assert.deepEqual(page.selection, [own], 'Auswahl wiederhergestellt');
  const msg2 = await runSelfTest('de');
  assert.equal(msg2, msg, 'zweiter Lauf gleich');
  E.record({ test: 'Selbsttest Create (nachgestellt, Starter-Tarif)', ergebnis: msg });
});

test('Selbsttest: vorhandener Grid-Style wird verwendet und bleibt; Testframes liegen rechts neben dem Inhalt', async () => {
  const { figma, page } = createFigma();
  globalThis.figma = figma;
  const { createPages } = await import('../src/plugin/main/create.js');
  await createPages(SELFTEST_CASES[1].settings); // Nutzer hat schon eine Seite mit Rändern angelegt
  const keep = new Set(page.children.map((n) => n.id));
  const styles = (await figma.getLocalGridStylesAsync()).map((s) => s.id);
  const maxRight = Math.max(...page.children.map((n) => n.x + n.width));
  const seen = [];
  const orig = figma.createFrame;
  figma.createFrame = () => { const f = orig(); seen.push(f); return f; };
  const { runSelfTest } = await import('../src/plugin/main/selftest.js');
  const msg = await runSelfTest('de');
  figma.createFrame = orig;
  assert.match(msg, /bestanden: 5 Varianten, 3 Grid-Style\(s\) neu/, msg);
  assert.ok(seen.every((f) => f.x >= maxRight + 1000), 'abseits angelegt');
  assert.deepEqual(page.children.map((n) => n.id).filter((id) => !keep.has(id)), []);
  assert.deepEqual((await figma.getLocalGridStylesAsync()).map((s) => s.id), styles, 'vorhandener Style bleibt');
});

test('Fehler der Figma-API mitten im Selbsttest: alles aufgeräumt, Meldung auf Deutsch', async () => {
  const { figma, page } = createFigma();
  globalThis.figma = figma;
  let n = 0;
  const orig = figma.createSlice;
  figma.createSlice = () => { if (++n === 4) throw new Error('in createSlice: Cannot edit a read-only document'); return orig(); };
  const { runSelfTest } = await import('../src/plugin/main/selftest.js');
  const err = await runSelfTest('de').then(() => null, (e) => e);
  assert.ok(err, 'Fehler kommt durch');
  assert.equal(page.children.length, 0, 'halb angelegte Testframes gelöscht');
  assert.equal((await figma.getLocalGridStylesAsync()).length, 0);
  const text = friendlyError(err, ACTIONS.selftest);
  assert.match(text, /^Selbsttest Create nicht möglich\. Die Datei ist schreibgeschützt/);
  assert.doesNotMatch(text, /createSlice|read-only/, 'keine rohe Meldung');
});

test('Fehlermeldungen: Starter-Tarif und Unbekanntes auf Deutsch, eigene Meldungen unverändert', async () => {
  const starter = friendlyError(new Error(STARTER_PAGE_ERROR), ACTIONS.create);
  assert.equal(starter, 'Anlegen der Seiten nicht möglich. Der Figma-Tarif dieser Datei erlaubt diesen Schritt nicht (im Starter-Tarif z. B. mehr als 3 Seiten).');
  assert.match(friendlyError(new Error('xyz internal'), ACTIONS.export), /^Export nicht möglich\. Figma hat einen unerwarteten Fehler gemeldet\. .*Konsole/);
  const { KnownError } = await import('../src/plugin/main/errors.js');
  assert.equal(friendlyError(new KnownError('Eigene Meldung.'), ACTIONS.export), 'Eigene Meldung.');
});

test('Das Plugin benutzt keine tarifabhängigen Funktionen (createPage, Seitenwechsel)', () => {
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
  walk(fileURLToPath(new URL('../src/plugin', import.meta.url)));
  assert.ok(files.length > 10);
  for (const f of files) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /createPage\s*\(|setCurrentPageAsync|currentPage\s*=[^=]/, f);
});

test('Anlegen in Figma: Ebenenaufbau, Sperren, Plugin-Daten mit Beschnitt für die BleedBox', async () => {
  const { figma } = createFigma();
  globalThis.figma = figma;
  const { createPages } = await import('../src/plugin/main/create.js');
  const r = await createPages(SELFTEST_CASES[2].settings);
  const fr = await figma.getNodeByIdAsync(r.frameIds[0]);
  assert.deepEqual(fr.children.map((n) => `${n.type}:${n.name}:${n.locked}`), ['GROUP:Crop Marks:true', 'SLICE:Trimbox:true']);
  assert.deepEqual(figma.currentPage.selection, [fr], 'nach dem Anlegen ausgewählt');
  const d = JSON.parse(fr.getPluginData('rappid'));
  assert.equal(d.created, true);
  assert.equal(d.scale, 1);
  assert.ok(near(d.bleed.left, mm(2)) && near(d.bleed.bottom, mm(5)));
  assert.ok(near(d.offset, mm(3)));
});

test('Contain mit zu großem Beschnitt meldet einen Fehler', () => {
  assert.throws(() => computeCreate({ ...SELFTEST_CASES[3].settings, bleed: { top: 120, bottom: 120, left: 2, right: 2 } }), /größer als die Seite/);
});

test('Selbsttest und Fehlermeldung auf Englisch (Standard)', async () => {
  const { figma } = createFigma();
  globalThis.figma = figma;
  const { runSelfTest } = await import('../src/plugin/main/selftest.js');
  assert.match(await runSelfTest(), /^Self-test passed: 5 variants, 4 new grid style\(s\)\. Test frames removed again\.$/);
  const { ACTIONS_EN } = await import('../src/plugin/main/errors.js');
  assert.match(friendlyError(new Error(STARTER_PAGE_ERROR), ACTIONS_EN.create, 'en'), /^Creating pages not possible\. This file’s Figma plan/);
});
