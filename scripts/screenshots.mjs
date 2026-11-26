// Echte Bildschirmfotos der Oberfläche auf Englisch (Website und Listing). Bedient das gebaute Plugin in Chrome wie die
// Klickprüfungen (nachgestelltes Hauptprogramm, echter Export) und speichert PNGs in doppelter Auflösung nach out/shots/.
// Aufruf: npm run build && node scripts/screenshots.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const { CONFIG } = await import('../src/config.js');
const OUT = path.join(ROOT, 'out', 'shots');
const PRIVATE_PDF = path.join(ROOT, 'private/fixtures/00_native_figma_export.pdf');
const samplePdfBytes = fs.existsSync(PRIVATE_PDF) ? fs.readFileSync(PRIVATE_PDF) : Buffer.from((await import('../test/lib/sample.mjs')).samplePdf());
fs.mkdirSync(OUT, { recursive: true });
const files = { '/ui.html': fs.readFileSync(path.join(ROOT, 'dist', CONFIG.NAME, 'ui.html')), '/00.pdf': samplePdfBytes, '/mock.js': fs.readFileSync(path.join(ROOT, 'test/browser/mockmain.js')) };
const host = http.createServer((req, res) => {
  if (files[req.url]) { res.setHeader('Content-Type', req.url.endsWith('.js') ? 'text/javascript' : req.url.endsWith('.html') ? 'text/plain; charset=utf-8' : 'application/pdf'); return res.end(files[req.url]); }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1e1e1e"><script src="/mock.js"></script>');
});
await new Promise((r) => host.listen(0, '127.0.0.1', r));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width: 560, height: 680, deviceScaleFactor: 2 } });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${host.address().port}/`);
const mm = (v) => (v * 72) / 25.4;
await page.evaluate((a4) => {
  window.store = {
    settings: { lang: 'en', disclaimer: 1, defaultDoc: 'a4', defaultExport: 'cmyk-eu' },
    collections: [{ name: 'Brand colors', maps: [{ rgb: [0, 0, 0], cmyk: [0, 0, 0, 1] }, { rgb: [255, 187, 157], cmyk: [0, 0.3, 0.35, 0] }, { rgb: [30, 64, 120], cmyk: [1, 0.75, 0.1, 0.2] }] }],
  };
  window.mainState.exportFrames = [{ id: '1:1', name: 'Flyer A4 | 210x297 mm', x: 0, y: 0, w: a4.lw, h: a4.lh, hasTrim: true, scale: 1, created: true }];
  window.mainState.counts = { layers: 1, images: 3 };
  window.mainState.layout = [{ id: '1:1', name: 'Flyer A4 | 210x297 mm', type: 'FRAME', trim: { w: a4.w, h: a4.h }, layer: { w: a4.lw, h: a4.lh }, bleed: { top: a4.b, bottom: a4.b, left: a4.b, right: a4.b }, detected: `Von ${'rappid'} angelegt`, hasTrim: true, match: 'A4' }];
  window.mockExport = { name: 'Flyer A4 | 210x297 mm', richBlack: [{ name: 'Background', kind: 'Fläche' }] };
  window.mainHandlers.create = (m, send) => send({ type: 'created', id: m.id, names: ['x'], count: m.settings.pages, styleCreated: false });
  window.mainHandlers['review-preflight'] = (m, send) => send({ type: 'preflight', id: m.id, report: {
    id: 1, at: Date.now(), layers: 1, severity: 'warning', unchecked: 0, images: 3,
    checks: [
      { id: 'lowres', severity: 'warning', items: [{ nodeId: '7:1', name: 'Hero photo', value: '133 dpi', severity: 'warning' }] },
      { id: 'highres', severity: 'alert', items: [{ nodeId: '8:1', name: 'Logo bitmap', value: '1061 dpi', severity: 'alert' }] },
      { id: 'cropped', severity: 'passed', items: [] }, { id: 'stacked', severity: 'passed', items: [] },
    ] } });
}, { w: mm(210), h: mm(297), lw: mm(216), lh: mm(303), b: mm(3) });
// Name aus der Konfiguration für die Erkennung "von <Name> angelegt"
await page.evaluate((name) => { window.mainState.layout[0].detected = `Von ${name} angelegt`; }, CONFIG.NAME);
await page.evaluate(() => window.start());
let ui;
for (let i = 0; i < 100 && !ui; i++) { await new Promise((r) => setTimeout(r, 100)); ui = page.frames().find((f) => f !== page.mainFrame()); }
await ui.waitForFunction(() => window.__app && document.querySelector('.nav'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name) => { await ui.evaluate(() => document.querySelectorAll('.toast,.bubble').forEach((x) => x.remove())); await page.screenshot({ path: path.join(OUT, name + '.png') }); console.log('out/shots/' + name + '.png'); };
const nav = async (id) => { await ui.evaluate((id) => document.querySelector(`.nav-item[data-nav="${id}"]`).click(), id); await wait(100); };
const theme = (light) => ui.evaluate((l) => document.documentElement.classList.toggle('figma-light', l), light);
await wait(300);

// Export: Vorlage CMYK Europe, dann echter Export mit Bericht
await nav('export');
await shot('export');
// Für das Foto des Berichts: Stufe "Everything pure black" (das nachgestellte Hauptprogramm setzt keine Markerfarbe)
await ui.evaluate(() => { const s = [...document.querySelectorAll('.card[data-card="color"] select')].find((x) => [...x.options].some((o) => o.textContent === 'Everything pure black')); s.value = [...s.options].find((o) => o.textContent === 'Everything pure black').value; s.dispatchEvent(new Event('change')); });
await ui.evaluate(() => document.querySelector('[data-act="export"]').click());
await ui.waitForFunction(() => /Done|Failed/.test(document.querySelector('.card[data-card="job"] .chip')?.textContent || ''), { timeout: 120000 });
await shot('export-done');
await theme(true); await shot('export-light'); await theme(false);
// Create: A4 mit Beschnitt und Schnittmarken
await nav('create');
await ui.evaluate(() => document.querySelector('.card[data-card="bleed"] .card-head .tgl').click()); await wait(60);
await ui.evaluate(() => [...document.querySelectorAll('.card[data-card="bleed"] .row')].find((r) => r.querySelector('.lbl').textContent === 'Crop marks').querySelector('.tgl').click()); await wait(60);
await ui.evaluate(() => document.querySelector('.vbody').scrollTo(0, 0));
await shot('create');
// Check: Druckcheck
await nav('review');
await ui.evaluate(() => document.querySelector('[data-tab="preflight"]').click()); await wait(60);
await ui.evaluate(() => document.querySelector('[data-act="run-preflight"]').click()); await wait(120);
await ui.evaluate(() => document.querySelector('[data-check="lowres"]').click()); await wait(60);
await shot('check');
await ui.evaluate(() => document.querySelector('[data-tab="size"]').click()); await wait(60);
await shot('check-size');
// Colors
await nav('colors');
await shot('colors');
await theme(true); await shot('colors-light'); await theme(false);
await browser.close();
host.close();
