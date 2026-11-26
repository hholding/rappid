// Bereich Export: Vorlage (Auswahl mit Suche), Karten Auswahl, Ausgabe, Farbe, PDF-Standard, Bilder; Export mit
// Fortschritt. Der Verlauf mit Bericht steht im Bereich Verlauf.
import { h, icon, card, row, note, chip, combo, segmented, select, toggle, prompt, pickFile, download } from './dom.js';
import { t, msg } from './i18n.js';
import { exportPresetItems, exportPresetName, profileItems, statusText, frameCount } from './labels.js';
import { EXPORT_PRESETS, DOWNSAMPLING } from '../../convert/presets.js';
import { stateFromPreset, isModified, optionsFromState } from '../../shared/exportstate.js';
import { orderFrames } from '../../shared/naming.js';
import { toHex } from '../../convert/colors.js';
import { summarizeExport, reportList } from './history.js';
import { HISTORY_KEEP } from './create.js';

export const UNAVAILABLE = ['SWOP2013C5.icc', 'generic_cmyk.icc'];

/** Exporteinstellungen ohne Dokumentinhalte (für Verlauf und Diagnosezeile). */
export const exportOptsSummary = (o) => ({
  color: o.color, profile: o.profileName || null, black: o.black, pdfx4: !!o.pdfx4, trimBoxes: !!o.trimBoxes, cropToTrim: !!o.cropToTrim,
  illustrator: !!o.illustrator, exportAs: o.exportAs, maxDpi: o.maxDpi || null, rescale: !!o.rescale, customColors: (o.customColors || []).length,
});

export function createExportView(app) {
  const ui = { framesOpen: false, jobId: null };
  const custom = () => app.store.exportPresets || [];
  const presetOf = (id) => EXPORT_PRESETS.find((p) => p.id === id) || custom().find((p) => p.id === id);
  const set = (patch) => { Object.assign(app.exp, patch); app.render(); };
  const frames = () => orderFrames(app.sel.exportFrames || [], app.exp.order);
  const profileMissing = () => app.exp.colorConversion && app.exp.color === 'cmyk' && !app.engine.hasProfile(app.exp.profile);

  /** Name der aktuellen Einstellungen: Vorlage, bei Änderungen mit Zusatz "angepasst". */
  function currentLabel() {
    const p = presetOf(app.exp.presetId);
    if (!p) return t('exp.ownSettings');
    const name = exportPresetName(p);
    return isModified(app.exp, p) ? t('exp.modified', { name }) : name;
  }

  // ---------- Karten ----------
  function selectionCard(fr) {
    const withTrim = fr.filter((f) => f.hasTrim).length;
    return card(t('exp.card.selection'), [
      row(t('exp.frames'), fr.length
        ? h('button', { class: 'link', 'data-act': 'frames', onclick: () => { ui.framesOpen = !ui.framesOpen; app.render(); } }, frameCount(fr.length), ui.framesOpen ? icon.chevronD() : icon.chevronR())
        : h('span', { class: 'val' }, t('exp.noFrames')), { infoText: t('info.frames') }),
      ui.framesOpen && fr.length ? h('ol', { class: 'pages' }, fr.map((f, i) => h('li', {}, h('span', { class: 'n' }, `${i + 1}`), f.name))) : null,
      row(t('exp.order'), select([{ value: 'name', label: t('order.name') }, { value: 'ltr', label: t('order.ltr') }, { value: 'ttb', label: t('order.ttb') }], app.exp.order, (v) => set({ order: v })), { infoText: t('info.order') }),
      fr.length ? note(withTrim ? t('exp.trimFound', { n: withTrim, total: fr.length }) : t('exp.trimNone'), withTrim ? '' : 'plain') : null,
    ], { name: 'selection' });
  }

  function outputCard(fr) {
    const s = app.exp;
    const scaled = fr.some((f) => f.created && f.scale !== 1);
    return card(t('exp.card.output'), [
      row(t('exp.files'), segmented([{ value: 'single', label: t('exp.single') }, { value: 'separate', label: t('exp.separate') }], s.exportAs, (v) => set({ exportAs: v })), { infoText: t('info.files') }),
      scaled ? row(t('exp.rescale'), toggle(s.rescale, (v) => set({ rescale: v }), { label: t('exp.rescale') }), { infoText: t('info.rescale') }) : null,
    ], { name: 'output' });
  }

  function colorCard() {
    const s = app.exp;
    const collections = app.store.collections || [];
    return card(t('exp.card.color'), [
      row(t('exp.colorSpace'), segmented([{ value: 'cmyk', label: 'CMYK' }, { value: 'rgb', label: 'RGB' }, { value: 'gray', label: t('exp.gray') }], s.color, (v) => set({ color: v })), { infoText: t('info.colorSpace') }),
      s.color === 'cmyk' ? row(t('exp.profile'), select(profileItems(app.engine, UNAVAILABLE), s.profile, (v) => set({ profile: v })), { infoText: t('info.profile') }) : null,
      s.color === 'cmyk' && profileMissing() ? h('div', { class: 'note warn' }, t('exp.profileMissing'), h('div', {}, h('button', { class: 'btn small', onclick: () => loadProfile(s.profile) }, icon.file(), t('exp.loadProfile')))) : null,
      s.color === 'cmyk' ? row(t('exp.customColors'), collections.length
        ? select([{ value: null, label: t('exp.noCustomColors') }, ...collections.map((c) => ({ value: c.name, label: c.name }))], s.collection, (v) => set({ collection: v }))
        : h('button', { class: 'btn small', onclick: () => app.go('colors') }, icon.plus(), t('exp.addColors')), { infoText: t('info.customColors') }) : null,
      s.color !== 'rgb' ? row(t('exp.black'), select(['textAndLines', 'all', 'original'].map((v) => ({ value: v, label: t('black.' + v) })), s.black, (v) => set({ black: v })),
        { infoText: s.color === 'gray' ? t('info.blackGray') : t('info.black') }) : null,
    ], { name: 'color', toggle: { on: s.colorConversion, onChange: (v) => set({ colorConversion: v }) } });
  }

  function standardCard(fr) {
    const s = app.exp;
    const tg = (key) => toggle(s[key], (v) => set({ [key]: v }), { label: t('exp.' + key) });
    return card(t('exp.card.standard'), [
      row('PDF/X-4', tg('pdfx4'), { infoText: t('info.pdfx4') }),
      row(t('exp.trimBoxes'), tg('trimBoxes'), { infoText: t('info.trimBoxes') }),
      row(t('exp.cropToTrim'), tg('cropToTrim'), { infoText: t('info.cropToTrim') }),
      row(t('exp.illustrator'), tg('illustrator'), { infoText: t('info.illustrator') }),
    ], { name: 'standard', toggle: { on: s.conformance, onChange: (v) => set({ conformance: v }) } });
  }

  function imagesCard() {
    const s = app.exp;
    return card(t('exp.card.images'), [
      row(t('exp.maxDpi'), select(DOWNSAMPLING.map((d) => ({ value: d, label: `${d} dpi` })), s.maxDpi, (v) => set({ maxDpi: v })), { infoText: t('info.maxDpi') }),
    ], { name: 'images', toggle: { on: s.downsampling, onChange: (v) => set({ downsampling: v }) } });
  }

  /** Karte des laufenden oder letzten Exports dieser Sitzung. */
  function jobCard() {
    const e = (app.store.recentExports || []).find((x) => x.id === ui.jobId);
    if (!e) return null;
    const done = e.status === 'Completed', failed = e.status === 'Failed';
    const dl = app.downloads.get(e.id);
    const kind = done ? 'ok' : failed ? 'err' : 'acc';
    return card(t('exp.card.job'), [
      h('div', { class: 'list-item' },
        h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, e.name), h('div', { class: 'li-sub' }, frameCount(e.pages) + (e.size ? ` · ${(e.size / 1e6).toFixed(1)} MB` : ''))),
        chip([done ? icon.check() : failed ? icon.error() : h('span', { class: 'spin' }), statusText(e)], kind)),
      !done && !failed ? h('div', { class: 'progress busy' }, h('span', {})) : null,
      done && e.report ? h('div', { class: 'li-detail' }, reportList(e.report, e)) : null,
      failed ? note(e.errorKey ? t(e.errorKey) : msg(e.error), 'warn') : null,
      done || failed ? h('div', { class: 'row' }, h('div', { class: 'row-label' }),
        h('div', { class: 'row-ctl' }, dl ? h('a', { class: 'btn small', href: dl.url, download: dl.name }, icon.download(), t('exp.saveAgain')) : null,
          h('button', { class: 'btn small', onclick: () => app.go('history') }, t('exp.toHistory')))) : null,
    ], { name: 'job', action: h('button', { class: 'btn icon small', title: t('common.close'), onclick: () => { ui.jobId = null; app.render(); } }, icon.close()) });
  }

  function view() {
    const fr = frames();
    const s = app.exp;
    const isCustomPreset = custom().some((p) => p.id === s.presetId) && !isModified(s, presetOf(s.presetId));
    const canExport = fr.length > 0 && !profileMissing();
    return [
      app.head(t('nav.export'), fr.length ? t('exp.sub', { frames: frameCount(fr.length) }) : t('exp.subNone')),
      h('div', { class: 'vtop' }, combo({
        name: 'preset', items: exportPresetItems(custom()), value: s.presetId, label: currentLabel(),
        placeholder: t('exp.searchPreset'), emptyText: t('common.noMatch'), onPick: (id) => set(stateFromPreset(presetOf(id), app.exp)),
      })),
      h('div', { class: 'vbody', 'data-scroll': 'export' }, jobCard(), selectionCard(fr), outputCard(fr), colorCard(), standardCard(fr), imagesCard()),
      h('footer', { class: 'vfoot' },
        isCustomPreset
          ? h('button', { class: 'btn', 'data-act': 'delete-preset', onclick: () => deletePreset(s.presetId) }, icon.trash(), t('exp.deletePreset'))
          : h('button', { class: 'btn', 'data-act': 'save-preset', onclick: savePreset }, t('exp.savePreset')),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn accent', 'data-act': 'export', disabled: !canExport, onclick: startExport }, icon.export(), fr.length ? t('exp.run') : t('exp.selectFrames'))),
    ];
  }

  async function loadProfile(file) {
    const f = await pickFile('.icc,.icm');
    if (!f) return;
    try {
      const r = await app.engine.loadProfileFile(file, f, 'CMYK');
      app.toast(r.matches ? t('exp.profileLoaded', { file }) : t('exp.profileLoadedAs', { name: f.name, file }));
    } catch (e) { app.toast(t('exp.profileBad', { msg: e.message }), true); }
    app.render();
  }

  /** Namensvorschlag für eine eigene Vorlage. */
  function suggestion() {
    const o = optionsFromState(app.exp);
    const color = o.color === 'cmyk' ? 'CMYK' : o.color === 'gray' ? t('exp.gray') : 'RGB';
    return t('exp.suggestName', { color, files: o.exportAs === 'separate' ? t('exp.separate') : t('exp.single') });
  }
  async function savePreset() {
    const name = await prompt(t('exp.savePresetTitle'), suggestion(), t('common.save'));
    if (!name) return;
    const id = 'x' + Date.now();
    const { presetId, ...state } = app.exp;
    app.store.exportPresets = [...custom(), { id, label: name, state }];
    app.save('exportPresets');
    set({ presetId: id });
    app.toast(t('exp.presetSaved', { name }));
  }
  function deletePreset(id) {
    app.store.exportPresets = custom().filter((p) => p.id !== id);
    app.save('exportPresets');
    set({ presetId: 'custom' });
  }

  // ---------- Export ausführen (Ablauf unverändert) ----------
  async function startExport() {
    const s = { ...app.exp };
    const opts = optionsFromState(s, app.store.collections || []);
    const fr = frames();
    const entry = { id: Date.now(), name: '…', pages: fr.length, status: 'Exporting', at: Date.now(), error: null, opts: exportOptsSummary(opts) };
    app.store.recentExports = [entry, ...(app.store.recentExports || [])].slice(0, HISTORY_KEEP);
    ui.jobId = entry.id;
    const step = (status, patch = {}) => { Object.assign(entry, { status, ...patch }); app.save('recentExports'); app.render(); };
    step('Exporting');
    try {
      app.engine.start(); // Rechenbausteine schon laden, während Figma exportiert
      const custom000 = (opts.customColors || []).some((m) => toHex(m.rgb) === '000000');
      const got = await app.request({ type: 'export', order: s.order, black: opts.color === 'rgb' ? 'original' : opts.black, custom000 }, 'frames', (m) => step('Exporting', { progress: `${m.i}/${m.n}` }));
      const framesIn = got.frames;
      step(framesIn.length > 1 && opts.exportAs === 'single' ? 'Merging' : 'Preparing');
      const profile = opts.color === 'rgb' ? null : await app.engine.profileBytes(opts.profileName);
      step('Processing');
      const res = await app.engine.run({ frames: framesIn, profileBytes: profile, rescale: opts.rescale, options: { ...opts } }, (x) => step(/^Merging|^Preparing/.test(x) ? x : 'Processing', { progress: /\d+\/\d+/.test(x) ? x.replace(/^\D+/, '') : undefined }));
      step('Downloading', { name: res.file.name });
      const mime = /\.zip$/.test(res.file.name) ? 'application/zip' : 'application/pdf';
      const url = download(res.file.name, res.file.bytes, mime);
      app.downloads.set(entry.id, { url, name: res.file.name });
      window.__lastExport = { name: res.file.name, bytes: res.file.bytes, report: res.reports }; // für die Browser-Tests
      step('Completed', { name: res.file.name, size: res.file.bytes.length, ms: res.ms, report: summarizeExport(res.reports, framesIn, opts), progress: undefined });
      app.toMain({ type: 'notify', text: t('exp.notify', { name: res.file.name }) });
    } catch (e) {
      step('Failed', { error: String(e.message || e), progress: undefined });
    }
  }

  return { view };
}
