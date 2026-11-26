// Bereich Verlauf: zwei Abschnitte, Exporte (Status, Bericht, erneut speichern) und angelegte Seiten (übernehmen).
import { h, icon, card, chip, note } from './dom.js';
import { t, msg } from './i18n.js';
import { statusText, relTime, frameCount, creationText, profileName, kindText } from './labels.js';

/** Bericht aus den Kennzahlen der Umwandlung (Ablauf wie bisher). */
export function summarizeExport(reports, framesIn, opts) {
  const sum = (k) => reports.reduce((a, r) => a + (r[k] || 0), 0);
  const rich = framesIn.flatMap((f) => (f.richBlack || []).map((r) => ({ ...r, page: f.name })));
  const warnings = [...new Set(reports.flatMap((r) => r.warnings || []))];
  return {
    color: opts.color, profile: opts.profileName, black: opts.black,
    pureBlack: sum('pureBlack'), richBlackPaints: sum('richBlack'), richBlackLayers: rich,
    images: sum('images'), downsampled: sum('imagesDownsampled'), shadings: sum('shadings'), customColors: sum('customColors'),
    skipped: framesIn.flatMap((f) => (f.markerInfo && f.markerInfo.skipped) || []), warnings,
  };
}

/** Bericht als Liste. kind der vierfarbigen Ebenen ("Fläche", "Kontur") kommt vom Hauptprogramm. */
export function reportList(r, e) {
  const li = (ic, ...c) => h('li', {}, ic(), h('div', {}, ...c));
  const lines = [];
  if (r.color === 'cmyk' || r.color === 'gray') {
    lines.push(li(icon.check, t('rep.pureBlack', { n: r.pureBlack })));
    if (r.black === 'all') lines.push(li(icon.check, t('rep.richNoneAll')));
    else if (r.richBlackLayers.length) {
      const extra = r.richBlackLayers.length - 12;
      lines.push(li(icon.dot, t('rep.rich', { n: r.richBlackLayers.length }),
        h('ul', {}, r.richBlackLayers.slice(0, 12).map((x) => h('li', {}, `${x.name} · ${kindText(x.kind)}${e.pages > 1 ? ' · ' + x.page : ''}`)), extra > 0 ? h('li', {}, t('rep.more', { n: extra })) : null)));
    } else lines.push(li(icon.check, t('rep.richNone')));
    lines.push(li(icon.dot, t('rep.profile', { name: r.color === 'gray' ? t('status.gray') : profileName(r.profile) })));
  }
  if (r.images) lines.push(li(icon.dot, t('rep.images', { n: r.images })));
  if (r.downsampled) lines.push(li(icon.dot, t('rep.downsampled', { n: r.downsampled })));
  if (r.customColors) lines.push(li(icon.dot, t('rep.customColors', { n: r.customColors })));
  for (const w of r.warnings) lines.push(h('li', { class: 'warn' }, icon.warn(), h('div', {}, msg(w))));
  for (const w of r.skipped) lines.push(h('li', { class: 'warn' }, icon.warn(), h('div', {}, t('rep.markerSkipped', { what: w }))));
  return h('ul', { class: 'report' }, lines);
}

export function createHistoryView(app) {
  const ui = { open: new Set() };

  function exportItem(e) {
    const done = e.status === 'Completed', failed = e.status === 'Failed';
    const open = ui.open.has(e.id);
    const dl = app.downloads.get(e.id);
    const canOpen = !!(e.report || failed);
    return [
      h('div', { class: 'list-item' + (canOpen ? ' click' : ''), 'data-export': e.id, onclick: () => { if (canOpen) { open ? ui.open.delete(e.id) : ui.open.add(e.id); app.render(); } } },
        h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, e.name), h('div', { class: 'li-sub' }, `${frameCount(e.pages)} · ${relTime(e.at)}`)),
        chip([done ? icon.check() : failed ? icon.error() : h('span', { class: 'spin' }), statusText(e)], done ? 'ok' : failed ? 'err' : 'acc'),
        canOpen ? (open ? icon.chevronD() : icon.chevronR()) : null),
      open ? h('div', { class: 'li-detail' },
        failed ? note(e.errorKey ? t(e.errorKey) : msg(e.error), 'warn') : null,
        e.report ? reportList(e.report, e) : null,
        dl ? h('div', { style: { marginTop: '8px' } }, h('a', { class: 'btn small', href: dl.url, download: dl.name }, icon.download(), t('exp.saveAgain'))) : null) : null,
    ];
  }

  function creationItem(e) {
    return h('div', { class: 'list-item', 'data-creation': e.id },
      h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, e.title), h('div', { class: 'li-sub' }, `${creationText(e.settings)} · ${relTime(e.at)}`)),
      h('button', { class: 'btn small', 'data-act': 'reuse', onclick: () => app.views.create.applyHistory(e) }, t('hist.reuse')));
  }

  const clear = (key) => h('button', { class: 'btn icon small', title: t('hist.clear'), 'aria-label': t('hist.clear'), onclick: () => { app.store[key] = []; app.save(key); app.render(); } }, icon.trash());

  function view() {
    const ex = app.store.recentExports || [];
    const cr = app.store.recentCreations || [];
    return [
      app.head(t('nav.history'), t('hist.sub')),
      h('div', { class: 'vbody', 'data-scroll': 'history' },
        card(t('hist.exports'), ex.length ? ex.map(exportItem) : h('div', { class: 'empty' }, h('h3', {}, t('hist.noExports')), h('p', {}, t('hist.noExportsText'))), { name: 'exports', action: ex.length ? clear('recentExports') : null }),
        card(t('hist.creations'), cr.length ? cr.map(creationItem) : h('div', { class: 'empty' }, h('h3', {}, t('hist.noCreations')), h('p', {}, t('hist.noCreationsText'))), { name: 'creations', action: cr.length ? clear('recentCreations') : null })),
    ];
  }
  return { view };
}
