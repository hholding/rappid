// Prüft das gebaute Plugin (dist/rappid/ui.html) in Chrome unter Figma-Bedingungen: iframe mit
// sandbox="allow-scripts" (Ursprung "null"), Hauptprogramm nachgestellt (Speicher, Auswahl; Export liefert den echten
// Figma-Export 00). Die Oberfläche wird per Klick bedient, das Ergebnis mit den Abnahmeprüfungen geprüft,
// Bildschirmfotos landen in out/ui/*.png. Die Bereiche hängen sich über test/browser/ui-*.mjs an.
// Aufruf: node test/browser/plugin.mjs [teil …]   (z. B. export, ohne Angabe alle)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const OUT = path.join(ROOT, 'out');
// Beispiel-PDF für den Export: privater Figma-Export, wenn vorhanden, sonst das selbst erzeugte (test/lib/sample.mjs)
const PRIVATE_PDF = path.join(ROOT, 'private/fixtures/00_native_figma_export.pdf');
const samplePdfBytes = fs.existsSync(PRIVATE_PDF) ? fs.readFileSync(PRIVATE_PDF) : Buffer.from((await import('../lib/sample.mjs')).samplePdf());
const STEP0 = path.join(ROOT, 'private/test/step0.test.mjs');
const files = { '/ui.html': fs.readFileSync(path.join(ROOT, 'dist', (await import('../../src/config.js')).CONFIG.NAME, 'ui.html')), '/00.pdf': samplePdfBytes, '/mock.js': fs.readFileSync(path.join(ROOT, 'test/browser/mockmain.js')) };
const host = http.createServer((req, res) => {
  if (files[req.url]) { res.setHeader('Content-Type', req.url.endsWith('.js') ? 'text/javascript' : req.url.endsWith('.html') ? 'text/plain; charset=utf-8' : 'application/pdf'); return res.end(files[req.url]); }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1e1e1e"><script src="/mock.js"></script>');
});
await new Promise((r) => host.listen(0, '127.0.0.1', r));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width: 560, height: 680, deviceScaleFactor: 2 } });
const page = await browser.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`http://127.0.0.1:${host.address().port}/`);
await page.evaluate(() => window.start());
let ui;
for (let i = 0; i < 100 && !ui; i++) { await new Promise((r) => setTimeout(r, 100)); ui = page.frames().find((f) => f !== page.mainFrame()); }
await ui.waitForFunction(() => window.__app && document.querySelector('.nav'));
fs.mkdirSync(path.join(OUT, 'ui'), { recursive: true });

const t = {
  ui, page, OUT, ROOT,
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  shot: async (name, keepToast = false) => { if (!keepToast) await ui.evaluate(() => document.querySelectorAll('.toast').forEach((x) => x.remove())); await page.screenshot({ path: path.join(OUT, 'ui', `${name}.png`) }); },
  /** Bereich über die Navigation öffnen */
  nav: async (id) => { await ui.evaluate((id) => document.querySelector(`.nav-item[data-nav="${id}"]`).click(), id); await new Promise((r) => setTimeout(r, 80)); },
  /** Eintrag einer Auswahl mit Suche wählen: öffnen, Suchtext tippen, Treffer anklicken */
  combo: async (name, query, label) => {
    await ui.evaluate((n) => document.querySelector(`.combo[data-combo="${n}"]`).click(), name);
    await new Promise((r) => setTimeout(r, 50));
    await ui.evaluate((q) => { const s = document.querySelector('.combo-search'); s.value = q; s.dispatchEvent(new Event('input')); }, query);
    await ui.evaluate((l) => { const it = [...document.querySelectorAll('.combo-item')].find((x) => x.querySelector('.ci-label').textContent === l); if (!it) throw new Error('Eintrag nicht gefunden: ' + l); it.click(); }, label);
    await new Promise((r) => setTimeout(r, 60));
  },
  /** Zeile einer Karte finden (über die Bezeichnung) */
  rowCtl: (cardName, label) => ui.evaluateHandle((c, l) => [...document.querySelectorAll(`.card[data-card="${c}"] .row`)].find((r) => r.querySelector('.lbl').textContent === l), cardName, label),
  theme: (light) => ui.evaluate((l) => document.documentElement.classList.toggle('figma-light', l), light),
  click: (sel, text) => ui.evaluate((sel, text) => { const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().startsWith(text)); if (!el) throw new Error('nicht gefunden: ' + sel + ' ' + text); el.click(); }, sel, text),
  /** Auswahlliste über den sichtbaren Text einer Option setzen */
  choose: (optionText) => ui.evaluate((txt) => { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.textContent.startsWith(txt))); if (!s) throw new Error('Option nicht gefunden: ' + txt); s.value = [...s.options].find((o) => o.textContent.startsWith(txt)).value; s.dispatchEvent(new Event('change')); }, optionText),
  results: [],
  check(name, ok, info = '') { this.results.push({ name, ok, info }); console.log(`${ok ? 'ok    ' : 'FEHLER'} ${name}${info ? ' · ' + info : ''}`); },
  /** Ergebnisdatei des letzten Exports aus dem Plugin-Fenster holen */
  async lastExport(file) {
    const exp = await ui.evaluate(() => { const b = window.__lastExport.bytes; let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return { name: window.__lastExport.name, b64: btoa(s) }; });
    fs.writeFileSync(path.join(OUT, file), Buffer.from(exp.b64, 'base64'));
    return { name: exp.name, path: path.join(OUT, file) };
  },
  runStep0(file) {
    try {
      if (!fs.existsSync(STEP0) || !fs.existsSync(PRIVATE_PDF)) return { ok: true, info: 'übersprungen (private Referenzprüfung fehlt)' };
      const res = execFileSync(process.execPath, ['--test', STEP0], { env: { ...process.env, HAAS_CHECK_FILE: file }, encoding: 'utf8' });
      return { ok: /ℹ fail 0/.test(res), info: (res.match(/ℹ pass (\d+)/) || [])[0] };
    } catch (e) { return { ok: false, info: (e.stdout || '').split('\n').filter((l) => /✖/.test(l)).join(' ') }; }
  },
};

const wanted = process.argv.slice(2);
// Erster Start: Haftungsausschluss zum Bestätigen, nicht wegklickbar.
t.check('Erster Start: Haftungsausschluss "Before you start" mit Bestätigung', await ui.evaluate(() => /Before you start/.test(document.querySelector('.overlay.disclaimer h3')?.textContent || '') && !!document.querySelector('[data-act="accept-disclaimer"]')));
await t.shot('disclaimer');
await ui.evaluate(() => document.querySelector('.overlay.disclaimer').click()); await t.wait(30);
t.check('Klick daneben schließt ihn nicht', await ui.evaluate(() => !!document.querySelector('.overlay.disclaimer')));
await ui.evaluate(() => document.querySelector('[data-act="accept-disclaimer"]').click()); await t.wait(50);
t.check('Bestätigt und gespeichert', await ui.evaluate(() => !document.querySelector('.overlay.disclaimer')) && await page.evaluate(() => window.store.settings && window.store.settings.disclaimer === 1));
// Erster Start: Englisch ist Standard. Die folgenden Prüfungen sind deutsch formuliert, daher Umschalten über die Einstellungen.
await t.wait(300);
t.check('Erster Start auf Englisch (Navigation Create … Settings)', (await ui.evaluate(() => [...document.querySelectorAll('.nav-item[data-nav]')].map((n) => n.textContent).join(','))) === 'Create,Check,Export,Colors,History,Settings');
await t.nav('settings');
await t.click('.card[data-card="lang"] .seg button', 'Deutsch'); await t.wait(80);
for (const part of ['ui-export.mjs', 'ui-create.mjs', 'ui-review.mjs', 'ui-more.mjs'].filter((x) => !wanted.length || wanted.some((w) => x.includes(w)))) {
  const p = path.join(ROOT, 'test/browser', part);
  if (!fs.existsSync(p)) continue;
  console.log(`\n== ${part}`);
  try { await (await import(pathToFileURL(p).href)).default(t); } catch (e) { t.check(part + ' lief durch', false, String(e.message || e)); }
}
if (!wanted.length || wanted.includes('more')) await (await import(pathToFileURL(path.join(ROOT, 'test/browser/ui-more.mjs')).href)).accentAudit(t);
t.check('Keine Fehler in der Konsole', errors.length === 0, errors.join(' | '));

await browser.close();
host.close();
const failed = t.results.filter((r) => !r.ok).length;
console.log(`\n${t.results.length - failed} von ${t.results.length} Prüfungen bestanden`);
process.exit(failed ? 1 : 0);
