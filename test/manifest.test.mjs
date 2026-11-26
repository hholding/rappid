// Veröffentlichte Fassung ohne Selbsttest, Entwicklungsfassung (--selftest) mit Menüpunkt "Run self-test".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { CONFIG } from '../src/config.js';
import { pluginManifest, mainBuildOptions } from '../scripts/plugin-variant.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const mainCode = async (selftest) => (await esbuild.build({
  entryPoints: [path.join(ROOT, 'src/plugin/code.js')], bundle: true, write: false, logLevel: 'silent', loader: { '.svg': 'text' },
  ...mainBuildOptions({ selftest }),
})).outputFiles[0].text;

test('Manifest: Standard ohne Selbsttest, Entwicklungsfassung mit', () => {
  const pub = pluginManifest(CONFIG);
  assert.deepEqual(pub.menu, [{ name: `Open ${CONFIG.NAME}`, command: 'open' }]);
  assert.equal(pub.id, CONFIG.PLUGIN_ID);
  assert.deepEqual(pub.networkAccess, { allowedDomains: ['none'] });
  const dev = pluginManifest(CONFIG, { selftest: true });
  assert.deepEqual(dev.menu.map((m) => m.command || 'separator'), ['open', 'separator', 'selftest']);
  assert.equal(dev.menu[2].name, 'Run self-test');
});

test('code.js: Selbsttest nur in der Entwicklungsfassung enthalten', async () => {
  const pub = await mainCode(false), dev = await mainCode(true);
  assert.doesNotMatch(pub, /Self-test passed|runSelfTest|SELFTEST_CASES|"selftest"/, 'veröffentlichte Fassung enthält Selbsttest-Code');
  assert.match(dev, /Self-test passed/);
  assert.match(dev, /figma\.command === "selftest"/);
});
