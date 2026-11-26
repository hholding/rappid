// Oberfläche. Navigation links (Anlegen, Prüfen, Export, Farben, Verlauf, Einstellungen),
// Inhalt als Karten, unten die Statusleiste mit Profil und Schwarz-Stufe.
import { h, icon, wordmark, copyText } from './dom.js';
import { CONFIG, pageUrl } from '../../config.js';
import { createEngine } from './engine.js';
import { t, msg, setLang, lang } from './i18n.js';
import { createExportView } from './export.js';
import { createCreateView } from './create.js';
import { createReviewView } from './review.js';
import { createColorsView } from './colors.js';
import { createHistoryView } from './history.js';
import { createSettingsView } from './settings.js';
import { EXPORT_PRESETS, PROFILES } from '../../convert/presets.js';
import { DEFAULT_EXPORT_STATE, stateFromPreset, optionsFromState } from '../../shared/exportstate.js';
import { exportOptsSummary } from './export.js';

const payload = JSON.parse(document.getElementById('payload').textContent);
const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';
export const DEFAULT_SETTINGS = { defaultDoc: 'letter', defaultExport: 'basic', lang: 'en' };
/** Fassung des Haftungsausschlusses; steigt sie, wird er beim nächsten Start erneut zur Bestätigung gezeigt. */
export const DISCLAIMER_VERSION = 1;

const app = {
  view: 'create', version: VERSION,
  store: { settings: { ...DEFAULT_SETTINGS }, docPresets: [], exportPresets: [], collections: [], recentExports: [], recentCreations: [] },
  sel: { exportFrames: [], layout: [], counts: {} },
  exp: { ...DEFAULT_EXPORT_STATE },
  downloads: new Map(),
  engine: createEngine(payload),
  views: {},
};
window.__app = app; // für die Browser-Tests

app.toMain = (m) => parent.postMessage({ pluginMessage: m }, '*');
app.save = (key) => app.toMain({ type: 'store', key, value: app.store[key] });

// Anfrage an das Hauptprogramm mit Antworttyp; onProgress für Zwischenmeldungen
let reqId = 1;
const waiting = new Map();
app.request = (msg, replyType, onProgress) => new Promise((resolve, reject) => {
  const id = reqId++;
  waiting.set(id, { resolve, reject, replyType, onProgress });
  app.toMain({ ...msg, id });
});

/** Fehlermeldung des Hauptprogramms in der gewählten Sprache. */
app.errorText = (m) => (!m.code || m.code === 'own' ? msg(m.message) : t('err.' + m.code, { action: t('action.' + (m.source || 'other')) }));

/** Adresse im Standardbrowser öffnen (figma.openExternal im Hauptprogramm). */
app.openUrl = (url) => app.toMain({ type: 'open-url', url });

/**
 * Diagnosezeile für Rückmeldungen: Version, Figma Desktop oder Browser, Sprache, zuletzt genutzte Exporteinstellungen.
 * Keine Dokumentinhalte (keine Frame-, Ebenen- oder Sammlungsnamen).
 */
app.diagnostics = () => {
  const last = (app.store.recentExports || []).find((e) => e.opts);
  const o = last ? last.opts : exportOptsSummary(optionsFromState(app.exp, app.store.collections || []));
  const env = /\bFigma\//.test(navigator.userAgent) ? 'Figma Desktop' : 'Figma in browser';
  const parts = [o.color + (o.profile ? ` ${o.profile}` : ''), o.pdfx4 ? 'PDF/X-4' : 'no PDF/X', `trim ${o.trimBoxes ? 'on' : 'off'}`, `crop ${o.cropToTrim ? 'on' : 'off'}`,
    `illustrator ${o.illustrator ? 'on' : 'off'}`, `black ${o.black}`, o.exportAs, `max dpi ${o.maxDpi || '-'}`, `rescale ${o.rescale ? 'on' : 'off'}`, `custom colors ${o.customColors}`];
  return `${CONFIG.NAME} ${app.version} | ${env} | ui ${lang()} | ${last ? 'last export' : 'current settings'}: ${parts.join(', ')}`;
};

/**
 * Haftungsausschluss: beim ersten Start zum Bestätigen (lässt sich nicht wegklicken), danach jederzeit unter About.
 */
app.showDisclaimer = (firstRun = false) => {
  document.querySelectorAll('.overlay.disclaimer').forEach((x) => x.remove());
  const close = () => overlay.remove();
  const accept = () => {
    app.store.settings = { ...app.store.settings, disclaimer: DISCLAIMER_VERSION };
    app.save('settings');
    close();
  };
  const overlay = h('div', { class: 'overlay disclaimer', onclick: (e) => { if (!firstRun && e.target === overlay) close(); } },
    h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'disclaimer-title' },
      h('h3', { id: 'disclaimer-title' }, t('dis.title')),
      h('ul', { class: 'dialog-list' }, ['dis.p1', 'dis.p2', 'dis.p3'].map((k) => h('li', {}, t(k)))),
      h('button', { class: 'link', 'data-link': 'disclaimer-full', onclick: () => app.openUrl(pageUrl('disclaimer')) }, t('dis.full'), icon.external()),
      h('div', { class: 'dialog-actions' }, firstRun
        ? h('button', { class: 'btn accent', 'data-act': 'accept-disclaimer', onclick: accept }, t('dis.accept'))
        : h('button', { class: 'btn', onclick: close }, t('common.close')))));
  document.body.append(overlay);
};

async function feedback() {
  const ok = await copyText(app.diagnostics());
  app.toast(ok ? t('fb.copied', { version: app.version }) : t('fb.copyFailed', { version: app.version }), !ok);
  app.openUrl(CONFIG.FEEDBACK_URL);
}

app.go = (view) => { app.view = view; document.querySelectorAll('.combo-pop,.menu,.bubble').forEach((x) => x.remove()); app.render(); };

let toastTimer = null;
app.toast = (text, error = false) => {
  document.querySelectorAll('.toast').forEach((x) => x.remove());
  document.body.append(h('div', { class: 'toast' + (error ? ' err' : ''), role: 'status' }, text));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => document.querySelectorAll('.toast').forEach((x) => x.remove()), error ? 6000 : 2500);
};

app.views = {
  create: createCreateView(app), review: createReviewView(app), export: createExportView(app),
  colors: createColorsView(app), history: createHistoryView(app), settings: createSettingsView(app),
};
const NAV = ['create', 'review', 'export', 'colors', 'history', 'settings'];

function sidebar() {
  const running = (app.store.recentExports || []).filter((r) => !['Completed', 'Failed'].includes(r.status)).length;
  return h('aside', { class: 'side' },
    h('div', { class: 'brand' }, wordmark()),
    h('nav', { class: 'nav', 'aria-label': t('nav.label') }, NAV.map((id) => h('button', {
      class: 'nav-item' + (app.view === id ? ' on' : ''), 'data-nav': id, 'aria-current': app.view === id ? 'page' : undefined, onclick: () => app.go(id),
    }, icon[id](), h('span', {}, t('nav.' + id)), id === 'history' && running ? h('span', { class: 'badge' }, running) : null))),
    h('div', { class: 'nav-foot' },
      h('button', { class: 'nav-item', 'data-nav-action': 'feedback', title: t('fb.title'), onclick: feedback }, icon.feedback(), h('span', {}, t('nav.feedback'))),
      h('div', { class: 'side-foot' }, selectionText())));
}

function selectionText() {
  const n = (app.sel.counts || {}).layers || 0;
  return n ? t('side.selection', { n }) : t('side.noSelection');
}

/** Statusleiste: links Profil und Schwarz-Stufe des Exports, rechts Version. */
function statusbar() {
  const s = app.exp;
  const color = s.colorConversion ? s.color : 'rgb';
  const profile = color === 'cmyk' ? (PROFILES.find((p) => p.file === s.profile) || { label: s.profile }).label : color === 'gray' ? t('status.gray') : t('status.rgb');
  return h('footer', { class: 'status', 'data-status': '' },
    h('span', { class: 'st-left' }, h('span', { class: 'st-dot' + (color === 'rgb' ? ' rgb' : '') }), h('span', {}, profile),
      color !== 'rgb' ? [h('span', { class: 'st-sep' }, '·'), h('span', {}, t('black.short.' + s.black))] : null),
    h('span', { class: 'st-right' }, `${CONFIG.NAME} ${app.version}`));
}

const scrollMemo = {};
app.render = () => {
  document.querySelectorAll('[data-scroll]').forEach((el) => { scrollMemo[el.dataset.scroll] = el.scrollTop; });
  const root = document.getElementById('app');
  root.replaceChildren(h('div', { class: 'shell' }, sidebar(), h('main', { class: 'content', 'data-view': app.view }, app.views[app.view].view())), statusbar());
  document.querySelectorAll('[data-scroll]').forEach((el) => { if (scrollMemo[el.dataset.scroll]) el.scrollTop = scrollMemo[el.dataset.scroll]; });
};

/** Kopf eines Bereichs: Titel, Unterzeile, rechts optional Bedienelemente. */
app.head = (title, sub, right) => h('header', { class: 'vhead' }, h('div', { class: 'titles' }, h('h1', {}, title), sub ? h('div', { class: 'vsub' }, sub) : null), right || null);

window.onmessage = (e) => {
  const m = e.data && e.data.pluginMessage;
  if (!m) return;
  if (m.id && waiting.has(m.id)) {
    const w = waiting.get(m.id);
    if (m.type === 'error') { waiting.delete(m.id); w.reject(Object.assign(new Error(app.errorText(m)), { code: m.code })); return; }
    if (m.type === w.replyType) { waiting.delete(m.id); w.resolve(m); return; }
    if (w.onProgress) w.onProgress(m);
    return;
  }
  if (m.type === 'init') {
    for (const [k, v] of Object.entries(m.store || {})) if (v !== undefined && v !== null) app.store[k] = v;
    app.store.settings = { ...DEFAULT_SETTINGS, ...(app.store.settings || {}) };
    setLang(app.store.settings.lang);
    const ep = [...EXPORT_PRESETS, ...(app.store.exportPresets || [])].find((p) => p.id === app.store.settings.defaultExport) || EXPORT_PRESETS.find((p) => p.id === 'basic');
    app.exp = stateFromPreset(ep, DEFAULT_EXPORT_STATE);
    // Unterbrochene Exporte (Fenster geschlossen) als abgebrochen markieren
    for (const r of app.store.recentExports || []) if (!['Completed', 'Failed'].includes(r.status)) Object.assign(r, { status: 'Failed', error: null, errorKey: 'err.interrupted' });
    for (const v of Object.values(app.views)) v.onInit && v.onInit();
    app.render();
    if (app.store.settings.disclaimer !== DISCLAIMER_VERSION) app.showDisclaimer(true);
  } else if (m.type === 'selection') {
    app.sel = { ...app.sel, ...m };
    for (const v of Object.values(app.views)) v.onSelection && v.onSelection();
    app.render();
  } else if (m.type === 'error') app.toast(app.errorText(m), true);
  else for (const v of Object.values(app.views)) v.onMessage && v.onMessage(m);
};

app.render();
app.toMain({ type: 'init' });
