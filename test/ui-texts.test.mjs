// Oberfläche ohne Browser: Sprachdatei vollständig (Deutsch und Englisch), eigene Bezeichnungen, eigenes Farbformat,
// Fenstergröße. Die Klickprüfungen im Browser stehen in test/browser/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STR, t, setLang, num } from '../src/plugin/ui/i18n.js';
import { EXPORT_PRESETS } from '../src/convert/presets.js';
import { CHECKS, DETECTED } from '../src/shared/review.js';
import { ACTIONS } from '../src/plugin/main/errors.js';
import { parseCollection, serializeColors } from '../src/convert/colors.js';
import { serializeCollection } from './lib/legacy-colors.mjs';

const UI = fileURLToPath(new URL('../src/plugin/ui/', import.meta.url));
const src = fs.readdirSync(UI).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(UI, f), 'utf8')).join('\n');

test('Sprachdatei: jeder feste Schlüssel der Oberfläche steht in Deutsch und Englisch', () => {
  const keys = new Set([...src.matchAll(/\bt\(\s*'([a-zA-Z0-9.\-_]+)'\s*[,)]/g)].map((m) => m[1]));
  assert.ok(keys.size > 150, `nur ${keys.size} Schlüssel gefunden`);
  for (const k of keys) for (const l of ['de', 'en']) assert.ok(k in STR[l], `${l}: ${k} fehlt`);
});

test('Sprachdatei: zusammengesetzte Schlüssel (Vorlagen, Status, Fehler, Prüfungen) vollständig', () => {
  const need = [
    ...EXPORT_PRESETS.map((p) => 'preset.' + p.id),
    ...['print', 'screen', 'basic', 'custom'].map((g) => 'pgroup.' + g), ...['na', 'eu', 'jp'].map((g) => 'profile.group.' + g), ...['iso', 'ansi', 'misc'].map((g) => 'dgroup.' + g),
    ...['Exporting', 'Merging', 'Preparing', 'Processing', 'Downloading', 'Completed', 'Failed'].map((s) => 'status.' + s),
    ...['textAndLines', 'all', 'original'].flatMap((b) => ['black.' + b, 'black.short.' + b]),
    ...['plan', 'readonly', 'locked', 'memory', 'gone', 'font', 'unknown', 'interrupted'].map((c) => 'err.' + c),
    ...Object.keys(ACTIONS).filter((a) => a !== 'selftest').map((a) => 'action.' + a), 'action.other',
    ...CHECKS.flatMap((c) => ['pass', 'fail', 'explain'].map((x) => `pf.${c.id}.${x}`)),
    ...['issue', 'warning', 'alert'].map((s) => 'pf.count.' + s), ...['issue', 'warning', 'alert', 'passed'].map((s) => 'pf.sev.' + s),
    ...Object.keys(DETECTED).map((d) => 'rev.det.' + d), ...['top', 'bottom', 'left', 'right'].map((s) => 'side.' + s),
    ...['text', 'line', 'fill', 'stroke', 'strokeW', 'other'].map((k) => 'kind.' + k), ...['create', 'review', 'export', 'colors', 'black'].flatMap((k) => ['help.' + k, `help.${k}.title`]),
    ...['create', 'review', 'export', 'colors', 'history', 'settings'].map((n) => 'nav.' + n),
  ];
  for (const k of need) for (const l of ['de', 'en']) assert.ok(k in STR[l], `${l}: ${k} fehlt`);
});

test('Sprachdatei: beide Sprachen haben dieselben Schlüssel und Platzhalter', () => {
  const de = Object.keys(STR.de).sort(), en = Object.keys(STR.en).sort();
  assert.deepEqual(de.filter((k) => !(k in STR.en)), [], 'nur Deutsch');
  assert.deepEqual(en.filter((k) => !(k in STR.de)), [], 'nur Englisch');
  const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  for (const k of de) assert.equal(ph(STR.en[k]), ph(STR.de[k]), `Platzhalter ${k}`);
});

test('Vorlagen-Namen im Code entsprechen der englischen Sprachdatei; Einzahl und Zahlenformat', () => {
  for (const p of EXPORT_PRESETS) assert.equal(STR.en['preset.' + p.id], p.label, p.id);
  setLang('de');
  assert.equal(t('preset.cmyk-eu'), 'CMYK Europa (FOGRA59)');
  assert.equal(t('pf.count.warning', { n: 1 }), '1 Warnung', 'Einzahl');
  assert.equal(t('pf.count.alert', { n: 2 }), '2 Hinweise');
  assert.equal(num('8.268 × 11.693 in'), '8,268 × 11,693 in');
  setLang('en');
  assert.equal(t('preset.cmyk-eu'), 'CMYK Europe (FOGRA59)');
  assert.equal(num('8.268'), '8.268');
  setLang('de');
});

test('Farbsammlung: eigenes Format "rappid-colors" schreiben und lesen, ältere Formate weiter lesbar', () => {
  const c = { name: 'Hausfarben', maps: [{ rgb: [100, 15, 41], cmyk: [0, 0.85, 0.6, 0.55] }, { rgb: [253, 170, 107], cmyk: [0, 0.4, 0.6, 0] }] };
  const json = serializeColors(c, new Date('2026-11-25T10:00:00Z'));
  const o = JSON.parse(json);
  assert.equal(o.type, 'rappid-colors');
  assert.deepEqual(parseCollection(json.replace('rappid-colors', 'haas-print-colors')), c, 'Dateien der Vorgängerversion lesbar');
  assert.equal(o.version, 1);
  assert.deepEqual(o.colors[0], { rgb: '#640F29', cmyk: [0, 85, 60, 55] });
  assert.deepEqual(parseCollection(json), c);
  assert.deepEqual(parseCollection(serializeCollection(c)).maps.map((m) => m.rgb), c.maps.map((m) => m.rgb), 'älteres Sammlungsformat weiter lesbar');
  assert.throws(() => parseCollection('{"type":"rappid-colors","colors":[{"rgb":"#12","cmyk":[0,0,0,0]}]}'), /ungültig/);
});

test('Fenster 560 × 680', () => {
  const code = fs.readFileSync(fileURLToPath(new URL('../src/plugin/code.js', import.meta.url)), 'utf8');
  assert.match(code, /width: 560, height: 680/);
});

test('Englisch ist Standard; Meldungen des Rechenteils werden übersetzt', async () => {
  const { msg, setLang: set, lang } = await import('../src/plugin/ui/i18n.js');
  set(undefined);
  assert.equal(lang(), 'en', 'unbekannt -> Englisch');
  assert.equal(msg('Farbraum /CS0 nicht in den Ressourcen'), 'Color space /CS0 is missing from the resources.');
  assert.equal(msg('Anmerkungen werden beim Verschieben/Skalieren nicht mitbewegt'), 'Annotations are not moved when pages are shifted or scaled.');
  assert.equal(msg('PostScript-Operator nicht unterstützt: roll'), 'Unsupported PostScript operator: roll.');
  assert.equal(msg('etwas Unbekanntes'), 'etwas Unbekanntes', 'Unbekanntes bleibt');
  // jede deutsche Meldung des Rechenteils hat eine Übersetzung
  const conv = ['convert.js', 'cms.js', 'functions.js', 'shading.js', 'job.js', 'jpeg.js'].map((f) => fs.readFileSync(fileURLToPath(new URL('../src/convert/' + f, import.meta.url)), 'utf8')).join('\n');
  // Ausdruck wie 'Farbraum /' + nm + ' nicht …' zu Beispieltext zusammensetzen (Variablen -> X)
  const found = [...conv.matchAll(/(?:warn\(|throw new Error\(|warning: )((?:'[^'$]*'|[\w.[\]()]+)(?:\s*\+\s*(?:'[^'$]*'|[\w.[\]()]+(?:\s*\/\s*\d+)?))*)/g)]
    .filter((m) => m[1].startsWith("'"))
    .map((m) => m[1].split(/\s*\+\s*/).map((p) => (p.startsWith("'") ? p.slice(1, -1) : 'X')).join(''));
  assert.ok(found.length >= 15, 'Meldungen gefunden: ' + found.length);
  for (const s of found) assert.notEqual(msg(s), s, 'ohne Übersetzung: ' + s);
  set('de');
  assert.equal(msg('Keine Seiten ausgewählt'), 'Keine Seiten ausgewählt.');
});
