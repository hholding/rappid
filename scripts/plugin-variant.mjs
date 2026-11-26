// Zwei Fassungen des Plugins: veröffentlicht (Standard) und Entwicklung (npm run build:dev, Schalter --selftest).
// Nur die Entwicklungsfassung hat den Menüpunkt "Run self-test" und den Selbsttest-Code in code.js.

/** manifest.json */
export function pluginManifest(CONFIG, { selftest = false } = {}) {
  return {
    name: CONFIG.NAME, id: CONFIG.PLUGIN_ID, api: '1.0.0', main: 'code.js', ui: 'ui.html', editorType: ['figma'], documentAccess: 'dynamic-page',
    networkAccess: { allowedDomains: ['none'] },
    menu: selftest
      ? [{ name: `Open ${CONFIG.NAME}`, command: 'open' }, { separator: true }, { name: 'Run self-test', command: 'selftest' }]
      : [{ name: `Open ${CONFIG.NAME}`, command: 'open' }],
  };
}

/** esbuild-Optionen für code.js: __SELFTEST__ als Konstante; ohne Selbsttest wird main/selftest.js durch einen leeren Stummel ersetzt. */
export function mainBuildOptions({ selftest = false } = {}) {
  const stub = {
    name: 'no-selftest',
    setup(b) {
      b.onResolve({ filter: /[\/]main[\/]selftest\.js$/ }, (a) => ({ path: a.path, namespace: 'no-selftest' }));
      b.onLoad({ filter: /.*/, namespace: 'no-selftest' }, () => ({ contents: 'export function runSelfTest() {}', loader: 'js' }));
    },
  };
  return {
    format: 'iife', platform: 'neutral', target: 'es2017', minify: false, minifySyntax: true,
    define: { __SELFTEST__: String(selftest) }, plugins: selftest ? [] : [stub],
  };
}
