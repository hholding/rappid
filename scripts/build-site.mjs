// Baut die statische Website nach site/ (HTML und CSS, keine Abhängigkeiten, bereit für Vercel).
// Quellen: site-src/ (Seitenvorlagen mit {{PLATZHALTERN}}), Name, Adressen und Anbieter aus src/config.js,
// Bildschirmfotos aus out/shots/ (node scripts/screenshots.mjs), Schrift und Wortmarke aus assets/.
// Aufruf: npm run site
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const SRC = path.join(ROOT, 'site-src');
const OUT = path.join(ROOT, 'site');
const { CONFIG } = await import('../src/config.js');
const { PROFILES, BUNDLED_PROFILES, GRAY_PROFILE } = await import('../src/convert/presets.js');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const ver = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', name, 'package.json'), 'utf8')).version;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const isTodo = (s) => /^\[TODO/.test(String(s));
// Offene Werte in src/config.js beginnen mit "[TODO". Die Website zeigt dafür keine Platzhalter, sondern lässt den
// Eintrag weg oder nennt ihn als "coming soon"; der Build meldet am Ende, welche Werte noch offen sind.
const link = (url, text) => `<a href="${esc(url)}" rel="noopener">${esc(text)}</a>`;

// Herkunft und Bedingungen der Profile (Stand 26.11.2026, geprüft an den Quellen)
const ECI = 'https://www.eci.org/en/downloads';
const REGISTRY = 'https://www.color.org/registry/index.xalter';
const ADOBE = 'https://www.adobe.com/support/downloads/iccprofiles/iccprofiles_win.html';
const TERMS = {
  'eciCMYK_v2.icc': ['European Color Initiative (ECI), FOGRA59', ECI, 'No license text on the download page; copyright notice in the profile.'],
  'ISOcoated_v2_eci.icc': ['ECI, FOGRA39', ECI, '“may be used, embedded, exchanged, and shared without restriction. It may not be altered or sold”'],
  'ISOcoated_v2_300_eci.icc': ['ECI, FOGRA39 (300 %)', ECI, '“may be used, embedded, exchanged, and shared without restriction. It may not be altered or sold”'],
  'PSOcoated_v3.icc': ['ECI, FOGRA51', ECI, '“may not be distributed, sold or altered without written permission of ECI”'],
  'PSOuncoated_v3_FOGRA52.icc': ['ECI, FOGRA52', ECI, '“may not be distributed, sold or altered without written permission of ECI”'],
  'GRACoL2013_CRPC6.icc': ['Idealliance, via the ICC Profile Registry', REGISTRY, '“may be used, embedded, exchanged, and shared without restriction. It may not be altered, or sold”'],
  'JapanColor2011Coated.icc': ['Japan Printing Machinery Manufacturers Association, via the ICC Profile Registry', REGISTRY, '“may be used, embedded, exchanged, and shared without restriction. However, it may not be altered, or sold”'],
  'default_gray.icc': ['Artifex Software (Ghostscript), sGray', 'https://github.com/ArtifexSoftware/ghostpdl/tree/master/iccprofiles', 'AGPL-3.0 (part of GPL Ghostscript)'],
};
const WHERE = (p) => {
  if (/eci|PSO|ISOcoated/i.test(p.file)) return link(ECI, 'European Color Initiative (eci.org)');
  if (/VIGC|GRACoL|SWOP|JapanColor2011/.test(p.file)) return link(REGISTRY, 'ICC Profile Registry (color.org)');
  if (/JapanColor|JapanWeb|CoatedFOGRA39/.test(p.file)) return link(ADOBE, 'Adobe ICC profiles');
  return 'not available';
};
const UNAVAILABLE = ['SWOP2013C5.icc', 'generic_cmyk.icc'];
const bundled = BUNDLED_PROFILES.map((f) => {
  const [by, url, terms] = TERMS[f];
  const label = f === GRAY_PROFILE.file ? `Grayscale (${GRAY_PROFILE.label})` : (PROFILES.find((p) => p.file === f) || { label: f }).label;
  return `    <tr><td>${esc(label)}<br><code>${esc(f)}</code></td><td>${link(url, by)}</td><td>${esc(terms)}</td></tr>`;
}).join('\n');
const other = PROFILES.filter((p) => !BUNDLED_PROFILES.includes(p.file) && !UNAVAILABLE.includes(p.file))
  .map((p) => `    <tr><td>${esc(p.label)}<br><code>${esc(p.file)}</code></td><td>${WHERE(p)}</td></tr>`).join('\n');

const C = CONFIG.COMPANY;
const wordmark = fs.readFileSync(path.join(ROOT, 'assets/rappid-wordmark.svg'), 'utf8').replace(/<\?xml[^>]*>/, '');
const today = new Date();
const VARS = {
  NAME: CONFIG.NAME, VERSION: pkg.version, YEAR: today.getFullYear(),
  UPDATED: today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
  FEEDBACK_URL: esc(CONFIG.FEEDBACK_URL), ROADMAP_URL: esc(CONFIG.ROADMAP_URL), SUPPORT_EMAIL: esc(CONFIG.SUPPORT_EMAIL),
  COMPANY_NAME: esc(C.name), COMPANY_STREET: esc(C.street), COMPANY_CITY: esc(C.city), COMPANY_COUNTRY: esc(C.country),
  COMPANY_DIRECTOR: esc(C.director), COMPANY_REGISTER: esc(C.register), COMPANY_VAT: esc(C.vatId),
  COMPANY_EMAIL: esc(C.email),
  COMMUNITY_BUTTON: isTodo(CONFIG.COMMUNITY_URL) ? '<span class="btn soon" aria-disabled="true">Coming soon to Figma Community</span>' : `<a class="btn primary" href="${esc(CONFIG.COMMUNITY_URL)}" rel="noopener">Get it on Figma Community</a>`,
  COMMUNITY_LINK: isTodo(CONFIG.COMMUNITY_URL) ? 'coming soon' : link(CONFIG.COMMUNITY_URL, 'Figma Community'),
  SOURCE_LINK: isTodo(CONFIG.SOURCE_URL) ? '' : link(CONFIG.SOURCE_URL, 'Source code'),
  SOURCE_SENTENCE: isTodo(CONFIG.SOURCE_URL) ? 'The source code will be published with the first release.' : `Source code: ${link(CONFIG.SOURCE_URL, CONFIG.SOURCE_URL)}.`,
  MUPDF_VERSION: ver('mupdf'), LCMS_VERSION: ver('lcms-wasm'), FFLATE_VERSION: ver('fflate'),
  PROFILES_BUNDLED: bundled, PROFILES_OTHER: other,
  WORDMARK: wordmark,
};
const fill = (s, vars) => s.replace(/\{\{([A-Za-z_-]+)\}\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

// site/ neu aufbauen; .vercel (Verknüpfung mit dem Vercel-Projekt, lokal) bleibt erhalten
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f !== '.vercel') fs.rmSync(path.join(OUT, f), { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'fonts'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'images'), { recursive: true });
const layout = fs.readFileSync(path.join(SRC, 'layout.html'), 'utf8');
const pages = fs.readdirSync(path.join(SRC, 'pages')).filter((f) => f.endsWith('.html'));
for (const f of pages) {
  const id = f.replace(/\.html$/, '');
  const raw = fs.readFileSync(path.join(SRC, 'pages', f), 'utf8');
  const head = /^<!--\s*title:\s*(.*?)\s*\|\s*description:\s*(.*?)\s*-->\n/.exec(raw);
  if (!head) throw new Error(f + ': Kopfzeile (title | description) fehlt');
  const cur = Object.fromEntries(pages.map((p) => ['CUR_' + p.replace(/\.html$/, ''), p === f ? ' aria-current="page"' : '']));
  const vars = { ...VARS, ...cur, TITLE: fill(head[1], VARS), DESCRIPTION: fill(head[2], VARS) };
  const html = fill(fill(layout, { ...vars, CONTENT: fill(raw.slice(head[0].length), vars) }), vars);
  const left = html.match(/\{\{[A-Za-z_-]+\}\}/g);
  if (left) throw new Error(f + ': offene Platzhalter ' + [...new Set(left)].join(', '));
  fs.writeFileSync(path.join(OUT, f), html);
}
fs.copyFileSync(path.join(SRC, 'style.css'), path.join(OUT, 'style.css'));
fs.copyFileSync(path.join(ROOT, 'assets/fonts/Platypi-latin.woff2'), path.join(OUT, 'fonts/Platypi-latin.woff2'));
fs.copyFileSync(path.join(ROOT, 'assets/fonts/OFL.txt'), path.join(OUT, 'fonts/OFL.txt'));
// Favicon: Bildmarke, hell/dunkel nach Systemthema
const mark = fs.readFileSync(path.join(ROOT, 'assets/rappid-mark.svg'), 'utf8')
  .replace('<svg ', '<svg style="color:#1d1d1d;--wm-cut:#fff" ')
  .replace(/<path/, '<style>@media (prefers-color-scheme: dark){svg{color:#f0f0f0!important;--wm-cut:#1e1e1e!important}}</style><path');
fs.writeFileSync(path.join(OUT, 'favicon.svg'), mark);
// Bildschirmfotos
const SHOTS = path.join(ROOT, 'out/shots');
const shotNames = ['export', 'export-light', 'export-done', 'create', 'check', 'colors'];
for (const s of shotNames) {
  const from = path.join(SHOTS, s + '.png');
  if (fs.existsSync(from)) fs.copyFileSync(from, path.join(OUT, 'images', s + '.png'));
  else if (fs.existsSync(path.join(SRC, 'images', s + '.png'))) fs.copyFileSync(path.join(SRC, 'images', s + '.png'), path.join(OUT, 'images', s + '.png'));
  else throw new Error(`Bildschirmfoto ${s}.png fehlt (node scripts/screenshots.mjs)`);
  fs.mkdirSync(path.join(SRC, 'images'), { recursive: true });
  fs.copyFileSync(path.join(OUT, 'images', s + '.png'), path.join(SRC, 'images', s + '.png')); // Kopie im Repo, damit site/ ohne Testdaten baubar bleibt
}
fs.writeFileSync(path.join(OUT, 'vercel.json'), JSON.stringify({
  cleanUrls: true, trailingSlash: false,
  headers: [{ source: '/(.*)', headers: [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Content-Security-Policy', value: "default-src 'self'; img-src 'self'; style-src 'self'; font-src 'self'; script-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'" },
  ] }],
}, null, 2) + '\n');
fs.writeFileSync(path.join(OUT, 'DEPLOY.md'), fill(fs.readFileSync(path.join(SRC, 'DEPLOY.md'), 'utf8'), VARS));
fs.writeFileSync(path.join(OUT, '.vercelignore'), ['DEPLOY.md', '.vercelignore', ''].join('\n')); // Anleitung nicht mit ausliefern
// Auf den Seiten darf kein Platzhalter stehen; offene Werte aus src/config.js werden hier gemeldet.
const leaked = pages.filter((f) => /\[TODO|\{\{/.test(fs.readFileSync(path.join(OUT, f), 'utf8')));
if (leaked.length) throw new Error('Platzhalter auf den Seiten: ' + leaked.join(', '));
const open = [...Object.entries(CONFIG), ...Object.entries(C).map(([k, v]) => ['COMPANY.' + k, v])].filter(([, v]) => isTodo(v)).map(([k, v]) => `${k}: ${v}`);
console.log(`site/: ${pages.length} Seiten, ${shotNames.length} Bilder, keine Platzhalter auf den Seiten.`);
console.log(open.length ? `Noch offen in src/config.js (die Website zeigt dafür "Coming soon" oder lässt den Eintrag weg):\n  ${open.join('\n  ')}` : 'Keine offenen Werte in src/config.js.');
