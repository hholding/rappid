// Baut das Plugin nach dist/<Name aus src/config.js>/ (manifest.json, code.js, ui.html).
// Eingebettet (kein Netz nötig): Oberfläche, Rechenteil (mupdf, LittleCMS, Umwandlung) und die Kernprofile.
// Alle übrigen Profile lädt man im Export über "Profil aus Datei laden" aus profiles/ (npm run profiles).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const { CONFIG } = await import('../src/config.js');
const OUT = path.join(ROOT, 'dist', CONFIG.NAME);
const rd = (p) => fs.readFileSync(path.join(ROOT, p));
const { BUNDLED_PROFILES } = await import('../src/convert/presets.js');
const { pluginManifest, mainBuildOptions } = await import('./plugin-variant.mjs');
// Schalter --selftest (npm run build:dev): Menüpunkt "Run self-test" und Selbsttest-Code mitbauen. Standard: ohne.
const SELFTEST = process.argv.includes('--selftest');

const bundle = async (entry, opts) => (await esbuild.build({ entryPoints: [path.join(ROOT, entry)], bundle: true, write: false, minify: true, logLevel: 'warning', loader: { '.svg': 'text' }, ...opts })).outputFiles[0].text;
const engineCode = await bundle('src/plugin/engine.js', { format: 'esm', platform: 'browser', target: 'es2022', external: ['node:*', 'module', 'fs', 'path', 'url'] });
const VERSION = JSON.parse(rd('package.json')).version;
const appCode = await bundle('src/plugin/ui/app.js', { format: 'iife', platform: 'browser', target: 'es2020', define: { __VERSION__: JSON.stringify(VERSION) } });
const mainCode = await bundle('src/plugin/code.js', mainBuildOptions({ selftest: SELFTEST }));

const gz64 = (b) => zlib.gzipSync(b, { level: 9 }).toString('base64');
const missing = BUNDLED_PROFILES.filter((f) => !fs.existsSync(path.join(ROOT, 'profiles', f)));
if (missing.length) { console.error('Profile fehlen: ' + missing.join(', ') + '\nBitte zuerst "npm run profiles" ausführen.'); process.exit(1); }
const payload = {
  engine: gz64(Buffer.from(engineCode)),
  mupdf: gz64(rd('node_modules/mupdf/dist/mupdf-wasm.wasm')),
  lcms: gz64(rd('node_modules/lcms-wasm/dist/lcms.wasm')),
  profiles: Object.fromEntries(BUNDLED_PROFILES.map((f) => [f, gz64(rd('profiles/' + f))])),
};
const ui = rd('src/plugin/ui/index.html').toString('utf8')
  .replace('__PAYLOAD__', () => JSON.stringify(payload))
  .replace('__APP__', () => appCode.replace(/<\/script/gi, '<\\/script'))
  .replace('__FONT__', () => rd('assets/fonts/Platypi-latin.woff2').toString('base64'));

// Figma lehnt beim Veröffentlichen Plugins über 15 MB ab ("plugin code exceeds max size of 15MB"); mit Reserve 14,5 MB.
const MAX_BYTES = 14.5e6;
const total = Buffer.byteLength(ui) + Buffer.byteLength(mainCode);
if (total > MAX_BYTES) {
  console.error(`Plugin zu groß: code.js + ui.html = ${(total / 1e6).toFixed(2)} MB, erlaubt sind ${MAX_BYTES / 1e6} MB (Figma-Grenze 15 MB). Weniger Profile in BUNDLED_PROFILES (src/convert/presets.js) einbauen.`);
  process.exit(1);
}

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'ui.html'), ui);
fs.writeFileSync(path.join(OUT, 'code.js'), mainCode);
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(pluginManifest(CONFIG, { selftest: SELFTEST }), null, 2));
const mb = (n) => (n / 1e6).toFixed(2) + ' MB';
console.log(`dist/${CONFIG.NAME}/ui.html ${mb(ui.length)} (Oberfläche ${mb(appCode.length)}, Rechenteil ${mb(engineCode.length)}, Profile ${BUNDLED_PROFILES.length}), code.js ${mb(mainCode.length)}, zusammen ${mb(total)} von höchstens ${mb(MAX_BYTES)}, ${SELFTEST ? 'Entwicklungsfassung mit Selbsttest' : 'ohne Selbsttest'}`);
