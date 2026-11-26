// Bereich Prüfen: Maße (Endformat, Beschnitt, Herkunft je Ebene), Bildauflösung (je Bildfüllung), Druckcheck (Berichte).
// Gerechnet wird im Hauptprogramm mit src/shared/review.js; hier nur Darstellung und Übersetzung.
import { h, icon, card, row, chip, segmented } from './dom.js';
import { t, num } from './i18n.js';
import { DETECTED, SEVERITY_ORDER } from '../../shared/review.js';
import { fromPx } from '../../shared/units.js';

const SEV_ICON = { issue: icon.error, warning: icon.warn, alert: icon.info, passed: icon.check };
const DETECTED_KEY = Object.fromEntries(Object.entries(DETECTED).map(([k, v]) => [v, k]));

/** Zahl in Einheit: in 3 Stellen, mm und px 1 Stelle. */
const v = (px, unit) => { const d = unit === 'in' ? 3 : 1; return num(String(Math.round(fromPx(px, unit) * 10 ** d) / 10 ** d)); };
const size = (w, hh, unit) => `${v(w, unit)} × ${v(hh, unit)} ${unit}`;
function bleedText(b, unit) {
  if (!b) return t('rev.noBleed');
  const vals = [b.top, b.bottom, b.left, b.right].map((x) => v(x, unit));
  if (vals.every((x) => x === vals[0])) return t('rev.bleedAll', { v: `${vals[0]} ${unit}` });
  return t('rev.bleedSides', { top: vals[0], bottom: vals[1], left: vals[2], right: vals[3], unit });
}
const matchText = (m) => (m ? m.replace(' (quer)', ' ' + t('rev.landscape')) : '–');
const dpiKind = (d) => (d < 72 ? 'err' : d < 150 ? 'warn' : d > 600 ? 'info' : 'ok');

/** Einträge des Druckchecks in der gewählten Sprache (Werte kommen auf Deutsch aus dem Hauptprogramm). */
function itemValue(s) {
  let m;
  if ((m = /^(\d+) % sichtbar$/.exec(s))) return t('pf.visible', { n: m[1] });
  if ((m = /^(\d+) Bildfüllungen$/.exec(s))) return t('pf.fills', { n: m[1] });
  return s;
}
function summaryText(r) {
  const count = (sev) => r.checks.reduce((n, c) => n + c.items.filter((i) => i.severity === sev).length, 0);
  const parts = ['issue', 'warning', 'alert'].filter((s) => count(s)).map((s) => t('pf.count.' + s, { n: count(s) }));
  return parts.length ? parts.join(', ') : r.unchecked ? t('pf.passedUnchecked') : t('pf.passed');
}

export function createReviewView(app) {
  const ui = { tab: 'size', unit: 'mm', open: new Set(), dpi: null, dpiBusy: false, reports: [], openReports: new Set(), openChecks: new Set(), busy: false };
  const zoom = (id) => app.toMain({ type: 'zoom', id });
  const jump = (id) => h('button', { class: 'btn icon small', title: t('rev.jump'), 'aria-label': t('rev.jump'), onclick: (e) => { e.stopPropagation(); zoom(id); } }, icon.target());

  // ---------- Maße ----------
  function sizeView() {
    const rows = app.sel.layout || [];
    const u = ui.unit;
    if (!rows.length) return [card(t('rev.card.size'), h('div', { class: 'empty' }, h('h3', {}, t('rev.nothing')), h('p', {}, t('rev.nothingText'))))];
    return rows.map((r) => card(r.name, [
      row(t('rev.trim'), h('span', { class: 'val' }, h('strong', {}, size(r.trim.w, r.trim.h, u))), { infoText: t('info.trim') }),
      row(t('rev.withBleed'), h('span', { class: 'val' }, size(r.layer.w, r.layer.h, u))),
      row(t('rev.bleed'), h('span', { class: 'val' }, bleedText(r.bleed, u))),
      row(t('rev.match'), h('span', { class: 'val' }, matchText(r.match))),
      row(t('rev.detected'), chip(t('rev.det.' + (DETECTED_KEY[r.detected] || 'size')), r.hasTrim ? 'acc' : ''), { infoText: t('info.detected') }),
    ], { name: 'layer', cls: 'named', action: jump(r.id) }));
  }

  // ---------- Bildauflösung ----------
  async function checkDpi() {
    ui.dpiBusy = true; app.render();
    try { ui.dpi = (await app.request({ type: 'review-dpi' }, 'dpi')).rows; } catch (e) { app.toast(e.message, true); }
    ui.dpiBusy = false; app.render();
  }
  function dpiView() {
    const rows = ui.dpi;
    if (!rows) return [card(t('rev.card.dpi'), h('div', { class: 'empty' }, h('h3', {}, t('rev.dpiStart')), h('p', {}, t('rev.dpiText'))))];
    if (!rows.length) return [card(t('rev.card.dpi'), h('div', { class: 'empty' }, h('h3', {}, t('rev.dpiNone'))))];
    return [card(t('rev.card.dpi'), rows.map((r) => {
      const open = ui.open.has('d' + r.id);
      const expandable = r.mixed || r.error;
      const val = r.error ? chip(t('rev.error'), 'err') : r.mixed ? chip(t('rev.mixed', { n: r.fills.length })) : chip(`${r.dpi} dpi`, dpiKind(r.dpi));
      return [
        h('div', { class: 'list-item' + (expandable ? ' click' : ''), 'data-dpi': r.id, onclick: () => { if (expandable) { open ? ui.open.delete('d' + r.id) : ui.open.add('d' + r.id); app.render(); } } },
          jump(r.id), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, r.name)), val, expandable ? (open ? icon.chevronD() : icon.chevronR()) : null),
        open ? r.fills.map((f, i) => row(t('rev.fill', { n: i + 1 }) + (i === 0 ? ' ' + t('rev.top') : ''), f.error ? chip(t('rev.unreadable'), 'err') : chip(`${Math.round(f.dpi)} dpi`, dpiKind(f.dpi)), { cls: 'sub-row', sub: f.px ? `${f.px} px` : null })) : null,
      ];
    }), { name: 'dpi', action: chip(t('rev.dpiTarget')) })];
  }

  // ---------- Druckcheck ----------
  async function runPreflight() {
    ui.busy = true; app.render();
    try {
      const r = (await app.request({ type: 'review-preflight' }, 'preflight')).report;
      ui.reports.unshift(r);
      ui.openReports = new Set([r.id]);
    } catch (e) { app.toast(e.message, true); }
    ui.busy = false; app.render();
  }
  function preflightView() {
    if (!ui.reports.length) return [card(t('rev.card.preflight'), h('div', { class: 'empty' }, h('h3', {}, t('pf.none')), h('p', {}, t('pf.noneText'))))];
    const time = (x) => new Date(x).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    return ui.reports.map((r) => {
      const open = ui.openReports.has(r.id);
      const title = `${time(r.at)} · ${r.layers === 1 ? t('rev.layer1') : t('rev.layers', { n: r.layers })}`;
      const kind = { issue: 'err', warning: 'warn', alert: 'info', passed: 'ok' }[r.severity];
      return card(title, [
        h('div', { class: 'list-item click', 'data-report': r.id, onclick: () => { open ? ui.openReports.delete(r.id) : ui.openReports.add(r.id); app.render(); } },
          h('span', { class: 'sev ' + r.severity }, SEV_ICON[r.severity]()), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, summaryText(r))), open ? icon.chevronD() : icon.chevronR()),
        open ? [...r.checks].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity)).map((c) => {
          const key = r.id + c.id, copen = ui.openChecks.has(key);
          const passed = c.severity === 'passed';
          return [
            h('div', { class: 'list-item click', 'data-check': c.id, onclick: () => { copen ? ui.openChecks.delete(key) : ui.openChecks.add(key); app.render(); } },
              h('span', { class: 'sev ' + c.severity }, SEV_ICON[c.severity]()),
              h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, t(`pf.${c.id}.${passed ? 'pass' : 'fail'}`))),
              chip(passed ? t('pf.ok') : c.items.length === 1 ? t('rev.layer1') : t('rev.layers', { n: c.items.length }), { issue: 'err', warning: 'warn', alert: 'info', passed: 'ok' }[c.severity]),
              copen ? icon.chevronD() : icon.chevronR()),
            copen ? [h('div', { class: 'note plain' }, t(`pf.${c.id}.explain`)),
              c.items.map((it) => h('div', { class: 'list-item sub-row', 'data-item': it.nodeId }, jump(it.nodeId), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, it.name)), h('span', { class: 'sev ' + it.severity }, itemValue(it.value))))] : null,
          ];
        }) : null,
      ], { name: 'report', action: [chip(t('pf.sev.' + r.severity), kind), h('button', { class: 'btn icon small', title: t('pf.delete'), 'aria-label': t('pf.delete'), 'data-act': 'delete-report', onclick: () => { ui.reports = ui.reports.filter((x) => x !== r); app.render(); } }, icon.close())] });
    });
  }

  function view() {
    const counts = app.sel.counts || {};
    const layers = (app.sel.layout || []).length;
    const sub = ui.tab === 'size' ? (layers ? (layers === 1 ? t('rev.layer1') : t('rev.layers', { n: layers })) + ' ' + t('rev.selected') : t('rev.noneSelected'))
      : ui.tab === 'dpi' ? (counts.images ? t('rev.images', { n: counts.images }) : t('rev.noImages'))
        : (counts.layers ? (counts.layers === 1 ? t('rev.layer1') : t('rev.layers', { n: counts.layers })) + ' ' + t('rev.selected') : t('rev.noneSelected'));
    const foot = ui.tab === 'dpi'
      ? h('button', { class: 'btn accent', 'data-act': 'check-dpi', disabled: !counts.images || ui.dpiBusy, onclick: checkDpi }, ui.dpiBusy ? [h('span', { class: 'spin' }), t('rev.checking')] : t('rev.checkDpi'))
      : ui.tab === 'preflight'
        ? h('button', { class: 'btn accent', 'data-act': 'run-preflight', disabled: !counts.layers || ui.busy, onclick: runPreflight }, ui.busy ? [h('span', { class: 'spin' }), t('rev.checking')] : t('rev.runPreflight'))
        : null;
    return [
      app.head(t('nav.review'), sub, ui.tab === 'size' ? segmented(['mm', 'in', 'px'].map((x) => ({ value: x, label: x })), ui.unit, (x) => { ui.unit = x; app.render(); }, { small: true }) : null),
      h('div', { class: 'vtop' }, h('div', { class: 'seg wide', role: 'tablist' }, [['size', t('rev.tab.size')], ['dpi', t('rev.tab.dpi')], ['preflight', t('rev.tab.preflight')]].map(([id, label]) =>
        h('button', { class: ui.tab === id ? 'on' : '', role: 'tab', 'data-tab': id, 'aria-selected': ui.tab === id ? 'true' : 'false', onclick: () => { ui.tab = id; app.render(); } }, label)))),
      h('div', { class: 'vbody', 'data-scroll': 'review-' + ui.tab }, ui.tab === 'dpi' ? dpiView() : ui.tab === 'preflight' ? preflightView() : sizeView()),
      foot ? h('footer', { class: 'vfoot' }, foot.getAttribute('data-act') === 'run-preflight' && ui.reports.length ? h('button', { class: 'btn', onclick: () => { ui.reports = []; app.render(); } }, t('pf.clearAll')) : null, h('span', { class: 'grow' }), foot) : null,
    ];
  }

  return { view, onSelection() { ui.dpi = null; } };
}
