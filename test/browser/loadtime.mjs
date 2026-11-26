// Ladezeit der Oberfläche: vom Einsetzen von ui.html in ein Plugin-Fenster (iframe, sandbox allow-scripts) bis
// "bereit" (Oberfläche gezeichnet und Init-Nachricht an das Hauptprogramm gesendet). Median aus 7 Läufen.
// Aufruf: node test/browser/loadtime.mjs [pfad/zur/ui.html]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const { CONFIG } = await import('../../src/config.js');
const file = process.argv[2] || path.join(ROOT, 'dist', CONFIG.NAME, 'ui.html');
const html = fs.readFileSync(file, 'utf8');
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage();
await page.goto('about:blank');
const runs = [];
for (let i = 0; i < 7; i++) {
  const r = await page.evaluate((html) => new Promise((resolve) => {
    document.body.innerHTML = '';
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts');
    f.style.cssText = 'width:560px;height:680px;border:0';
    const t0 = performance.now();
    const onMsg = (e) => {
      const m = e.data && e.data.pluginMessage;
      if (m && m.type === 'init') { window.removeEventListener('message', onMsg); resolve(performance.now() - t0); }
    };
    window.addEventListener('message', onMsg);
    f.srcdoc = html;
    document.body.appendChild(f);
  }), html);
  runs.push(r);
}
await browser.close();
runs.sort((a, b) => a - b);
console.log(JSON.stringify({ file: path.relative(ROOT, file), mb: +(html.length / 1e6).toFixed(2), medianMs: Math.round(runs[3]), minMs: Math.round(runs[0]), maxMs: Math.round(runs[6]) }));
