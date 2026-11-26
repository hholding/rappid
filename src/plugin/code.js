// Hauptprogramm (läuft in Figmas Sandbox). Leitet Nachrichten der Oberfläche an Export, Create, Review
// weiter und hält den lokalen Speicher (figma.clientStorage: Vorlagen, Einstellungen, Farbsammlungen, Verläufe).
import { exportSelection, exportFrames } from './main/export.js';
import { createPages } from './main/create.js';
import { runSelfTest } from './main/selftest.js';
import { layoutRows, dpiRows, preflightReport, selectionCount } from './main/review.js';
import { friendlyError, errorCode, ACTIONS, ACTIONS_EN } from './main/errors.js';
import { STORE_PREFIX, LEGACY_STORE_PREFIXES } from '../shared/brand.js';
import { CONFIG } from '../config.js';

const STORE_KEYS = ['settings', 'docPresets', 'exportPresets', 'collections', 'recentExports', 'recentCreations'];

// __SELFTEST__ setzt der Build (scripts/build-plugin.mjs): true nur in der Entwicklungsfassung (npm run build:dev).
// In der veröffentlichten Fassung entfernt esbuild diesen Zweig samt Selbsttest-Code.
if (__SELFTEST__ && figma.command === 'selftest') {
  // Meldung in der eingestellten Sprache (Standard Englisch)
  (async () => {
    const settings = (await loadStore()).settings || {};
    const lang = settings.lang === 'de' ? 'de' : 'en';
    try { figma.closePlugin(await runSelfTest(lang)); } catch (e) { figma.closePlugin(friendlyError(e, (lang === 'de' ? ACTIONS : ACTIONS_EN).selftest, lang)); }
  })();
} else {
  figma.showUI(__html__, { width: 560, height: 680, themeColors: true, title: CONFIG.NAME });
  figma.on('selectionchange', () => postSelection());
  figma.on('currentpagechange', () => postSelection());
}

function postSelection() {
  figma.ui.postMessage({ type: 'selection', exportFrames: exportSelection(), layout: layoutRows(), counts: selectionCount() });
}

async function loadStore() {
  const store = {};
  for (const k of STORE_KEYS) {
    store[k] = await figma.clientStorage.getAsync(STORE_PREFIX + k);
    // Einstellungen der Vorgängerversion übernehmen (einmalig, die alten Einträge bleiben unberührt)
    for (const old of LEGACY_STORE_PREFIXES) {
      if (store[k] !== undefined) break;
      const v = await figma.clientStorage.getAsync(old + k);
      if (v !== undefined) { store[k] = v; await figma.clientStorage.setAsync(STORE_PREFIX + k, v); }
    }
  }
  return store;
}

figma.ui.onmessage = async (msg) => {
  try {
    switch (msg.type) {
      case 'init':
        figma.ui.postMessage({ type: 'init', store: await loadStore() });
        postSelection();
        break;
      case 'store':
        if (STORE_KEYS.includes(msg.key)) await figma.clientStorage.setAsync(STORE_PREFIX + msg.key, msg.value);
        break;
      case 'export': {
        const frames = await exportFrames({ order: msg.order, black: msg.black, custom000: msg.custom000, onProgress: (i, n) => figma.ui.postMessage({ type: 'export-progress', id: msg.id, i, n }) });
        figma.ui.postMessage({ type: 'frames', id: msg.id, frames });
        break;
      }
      case 'create': {
        const r = await createPages(msg.settings);
        figma.ui.postMessage({ type: 'created', id: msg.id, names: r.names, count: r.count, styleCreated: r.styleCreated });
        break;
      }
      case 'review-dpi':
        figma.ui.postMessage({ type: 'dpi', id: msg.id, rows: await dpiRows() });
        break;
      case 'review-preflight':
        figma.ui.postMessage({ type: 'preflight', id: msg.id, report: await preflightReport() });
        break;
      case 'zoom': {
        const n = await figma.getNodeByIdAsync(msg.id);
        if (n) { figma.viewport.scrollAndZoomIntoView([n]); figma.currentPage.selection = [n]; }
        break;
      }
      case 'open-url':
        if (/^https:\/\//.test(String(msg.url))) figma.openExternal(msg.url);
        break;
      case 'notify':
        figma.notify(msg.text, { error: !!msg.error });
        break;
      default:
        break;
    }
  } catch (e) {
    figma.ui.postMessage({ type: 'error', id: msg.id, source: msg.type, message: friendlyError(e, ACTIONS[msg.type] || 'Dieser Schritt'), code: errorCode(e) });
  }
};
