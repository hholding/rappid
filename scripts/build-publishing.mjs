// Baut das Veröffentlichungspaket für die Figma Community nach publishing/: Listing-Texte, Antworten zur Datensicherheit,
// Klickliste, Icon 128 × 128, Titelbild 1920 × 1080 (dazu 1920 × 960, das Figma derzeit für Titelbilder nennt) und
// Galeriebilder aus echten Bildschirmfotos (out/shots/ oder site-src/images/). Name und Angaben aus src/config.js.
// Aufruf: npm run publishing
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = path.join(ROOT, 'publishing');
const { CONFIG, pageUrl } = await import('../src/config.js');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const N = CONFIG.NAME;
fs.mkdirSync(path.join(OUT, 'images'), { recursive: true });
const fill = (s) => s.replace(/\{\{(\w+)\}\}/g, (m, k) => ({
  NAME: N, VERSION: pkg.version, SUPPORT_EMAIL: CONFIG.SUPPORT_EMAIL, WEBSITE_URL: CONFIG.WEBSITE_URL, FEEDBACK_URL: CONFIG.FEEDBACK_URL,
  ROADMAP_URL: CONFIG.ROADMAP_URL, SOURCE_URL: CONFIG.SOURCE_URL, PRIVACY_URL: pageUrl('privacy'), DISCLAIMER_URL: pageUrl('disclaimer'),
  LICENSES_URL: pageUrl('licenses'), COMPANY: CONFIG.COMPANY.name,
}[k] ?? m));
for (const f of fs.readdirSync(path.join(ROOT, 'publishing-src')).filter((x) => x.endsWith('.md'))) {
  fs.writeFileSync(path.join(OUT, f), fill(fs.readFileSync(path.join(ROOT, 'publishing-src', f), 'utf8')));
}

// Bilder
const shotDir = fs.existsSync(path.join(ROOT, 'out/shots/export.png')) ? path.join(ROOT, 'out/shots') : path.join(ROOT, 'site-src/images');
const dataUrl = (p, type) => `data:${type};base64,${fs.readFileSync(p).toString('base64')}`;
const font = dataUrl(path.join(ROOT, 'assets/fonts/Platypi-latin.woff2'), 'font/woff2');
const wordmark = fs.readFileSync(path.join(ROOT, 'assets/rappid-wordmark.svg'), 'utf8');
const mark = fs.readFileSync(path.join(ROOT, 'assets/rappid-mark.svg'), 'utf8');
const shot = (n) => dataUrl(path.join(shotDir, n + '.png'), 'image/png');
const base = `<style>@font-face{font-family:Platypi;src:url(${font}) format("woff2");font-weight:300 800}
*{box-sizing:border-box}html,body{margin:0}body{background:#1e1e1e;color:#f0f0f0;font-family:"Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased;--wm-cut:#1e1e1e}
h1,h2{font-family:Platypi,Georgia,serif;font-weight:500;letter-spacing:-.01em;margin:0}
.shot{border-radius:22px;overflow:hidden;border:1px solid #333;box-shadow:0 40px 80px rgba(0,0,0,.45)}.shot img{display:block;width:100%}</style>`;
const pages = {
  'icon-128': [128, 128, `<div style="width:128px;height:128px;background:#1e1e1e;display:flex;align-items:center;justify-content:center;color:#f0f0f0;--wm-cut:#1e1e1e">${mark.replace('<svg ', '<svg style="height:84px;width:auto" ')}</div>`],
  'cover-1920x1080': [1920, 1080, cover(1080)],
  'cover-1920x960': [1920, 960, cover(960)],
  'gallery-1-export': [1920, 1080, gallery('Export print-ready PDF/X-4', 'CMYK or grayscale with an embedded profile, TrimBox and BleedBox. Converted on your computer.', 'export')],
  'gallery-2-report': [1920, 1080, gallery('Pure black for text', 'Text, fine strokes and crop marks become 0/0/0/100. The report lists every layer that stays four-color.', 'export-done')],
  'gallery-3-create': [1920, 1080, gallery('Pages in print size', 'Formats, margins, bleed and crop marks. Each page gets a locked “Trimbox” slice.', 'create')],
  'gallery-4-check': [1920, 1080, gallery('Check before you export', 'Effective image resolution and a print check for low resolution, stacked fills and heavy crops.', 'check')],
  'gallery-5-colors': [1920, 1080, gallery('Exact brand colors', 'Fixed CMYK values for individual RGB colors, saved in collections you can share.', 'colors')],
};
function cover(h) {
  return `<div style="width:1920px;height:${h}px;display:grid;grid-template-columns:1fr 640px;gap:96px;align-items:center;padding:0 140px">
    <div><div style="color:#f0f0f0;--wm-cut:#1e1e1e">${wordmark.replace('<svg ', '<svg style="height:120px;width:auto;display:block" ')}</div>
      <h1 style="font-size:84px;line-height:1.05;margin-top:56px">Print-ready PDFs<br>from Figma.</h1>
      <p style="font-size:34px;line-height:1.4;color:#ababab;margin:32px 0 0;max-width:820px">CMYK and grayscale PDF/X-4, converted on your computer. Free.</p></div>
    <div class="shot"><img src="${shot('export')}"></div></div>`;
}
function gallery(title, text, img) {
  return `<div style="width:1920px;height:1080px;display:grid;grid-template-columns:1fr 720px;gap:120px;align-items:center;padding:0 160px">
    <div><h2 style="font-size:76px;line-height:1.08">${title}</h2><p style="font-size:34px;line-height:1.45;color:#ababab;margin:36px 0 0">${text}</p>
    <div style="margin-top:56px;color:#7c7c7c;--wm-cut:#1e1e1e">${wordmark.replace('<svg ', '<svg style="height:48px;width:auto;display:block" ')}</div></div>
    <div class="shot"><img src="${shot(img)}"></div></div>`;
}
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage();
for (const [name, [w, h, body]] of Object.entries(pages)) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><meta charset="utf-8">${base}<body>${body}</body>`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, 'images', name + '.png') });
  console.log(`publishing/images/${name}.png (${w} × ${h})`);
}
for (const n of ['export', 'export-done', 'create', 'check', 'colors']) fs.copyFileSync(path.join(shotDir, n + '.png'), path.join(OUT, 'images', `ui-${n}.png`));
await browser.close();
