// Bereich Anlegen: Format (Auswahl mit Suche), Karten Format, Ränder, Beschnitt mit Schnittmarken, Skalierung.
// Was auf der Arbeitsfläche entsteht (Frame-Namen, Slice "Trimbox", Grids, "Crop Marks") bleibt unverändert.
import { h, icon, card, row, note, combo, segmented, select, toggle, numberInput, prompt, confirmDialog } from './dom.js';
import { t } from './i18n.js';
import { docPresetItems, docPresetName, sizeLabel, scaleItems } from './labels.js';
import { DEFAULTS, presetById } from '../../shared/docpresets.js';
import { convertExact } from '../../shared/units.js';
import { docPresetSuggestion } from '../../shared/naming.js';
import { computeCreate } from '../../shared/create.js';

const SIDES = ['top', 'bottom', 'left', 'right'];
const MANY_PAGES = 200;
export const HISTORY_KEEP = 100; // Verlauf: die letzten Einträge bleiben, damit der lokale Speicher klein bleibt
const all4 = (v) => ({ top: v, bottom: v, left: v, right: v });

export function defaultsFor(unit) {
  const d = DEFAULTS[unit];
  return { margins: all4(d.margin), bleed: all4(d.bleed), weight: d.weight, offset: d.offset, length: d.length };
}

/** Zustand aus eingebautem Format: nur Größe, Abschnitte aus, Seitenzahl bleibt. */
export function fromBuiltin(p, prev) {
  return { ...(prev || {}), ...defaultsFor(p.unit), presetId: p.id, w: p.w, h: p.h, unit: p.unit, pages: prev ? prev.pages : 1,
    marginsOn: false, marginsLinked: true, bleedOn: false, bleedLinked: true, bleedMode: 'expand', cropMarks: false, advancedOn: false, scale: 1 };
}

const SETTING_KEYS = ['w', 'h', 'unit', 'marginsOn', 'margins', 'marginsLinked', 'bleedOn', 'bleed', 'bleedLinked', 'bleedMode', 'cropMarks', 'weight', 'offset', 'length', 'advancedOn', 'scale'];
const pick = (s) => Object.fromEntries(SETTING_KEYS.map((k) => [k, JSON.parse(JSON.stringify(s[k]))]));

export function createCreateView(app) {
  const ui = { done: false };
  if (!app.cr) app.cr = fromBuiltin(presetById('letter'));
  const custom = () => app.store.docPresets || [];
  const set = (patch) => { Object.assign(app.cr, patch); app.render(); };

  /** Gilt noch ein Format? Eingebaut: gleiche Größe und Einheit, Abschnitte aus. Eigen: alle Werte gleich.
   *  name geht in den Frame-Namen (unverändert), display ist die Anzeige in der Oberfläche. */
  function activePreset() {
    const s = app.cr;
    const b = presetById(s.presetId);
    if (b) return b.w === s.w && b.h === s.h && b.unit === s.unit && !s.marginsOn && !s.bleedOn && !s.advancedOn ? { name: b.label, display: docPresetName(b) } : null;
    const c = custom().find((p) => p.id === s.presetId);
    if (c && JSON.stringify(pick({ ...c.settings })) === JSON.stringify(pick(s))) return { name: c.label, custom: true, display: c.label };
    return null;
  }

  function changeUnit(unit) {
    const s = app.cr;
    if (unit === s.unit) return;
    const c = (v) => convertExact(v, s.unit, unit); // ungerundet, damit Hin- und Rückwechsel nichts verschiebt
    const c4 = (o) => ({ top: c(o.top), bottom: c(o.bottom), left: c(o.left), right: c(o.right) });
    set({ unit, w: c(s.w), h: c(s.h), margins: c4(s.margins), bleed: c4(s.bleed), offset: c(s.offset), length: c(s.length) });
  }

  const dec = () => (app.cr.unit === 'in' ? 3 : 2);
  const len = (v, onChange, label) => numberInput(v, onChange, { suffix: app.cr.unit, decimals: dec(), label });

  /** Vier Seiten: verknüpft eine Zeile, sonst vier. */
  function sideRows(key, linkedKey, label) {
    const s = app.cr;
    const linked = s[linkedKey];
    const setSide = (side, v) => set({ [key]: linked ? all4(v) : { ...s[key], [side]: v } });
    return [
      row(t('cr.sameAll'), toggle(linked, (v) => set({ [linkedKey]: v, ...(v ? { [key]: all4(s[key].top) } : {}) }), { label: t('cr.sameAll') })),
      linked ? row(label, len(s[key].top, (v) => setSide('top', v), label))
        : SIDES.map((side) => row(t('side.' + side), len(s[key][side], (v) => setSide(side, v), t('side.' + side)), { cls: 'sub-row' })),
    ];
  }

  function cards() {
    const s = app.cr;
    const portrait = s.w <= s.h;
    return [
      card(t('cr.card.format'), [
        row(t('cr.width'), len(s.w, (v) => set({ w: v, presetId: presetById(s.presetId) ? null : s.presetId }), t('cr.width'))),
        row(t('cr.height'), len(s.h, (v) => set({ h: v, presetId: presetById(s.presetId) ? null : s.presetId }), t('cr.height'))),
        row(t('cr.unit'), segmented([{ value: 'mm', label: 'mm' }, { value: 'in', label: 'in' }], s.unit, changeUnit)),
        row(t('cr.orientation'), segmented([{ value: true, label: t('cr.portrait') }, { value: false, label: t('cr.landscape') }], portrait, () => set({ w: s.h, h: s.w, presetId: null })), { infoText: t('info.orientation') }),
        row(t('cr.pages'), numberInput(s.pages, (v) => set({ pages: Math.max(1, Math.round(v)) }), { min: 1, label: t('cr.pages') }), { infoText: t('info.pages') }),
      ], { name: 'format' }),
      card(t('cr.card.margins'), sideRows('margins', 'marginsLinked', t('cr.margin')), { name: 'margins', toggle: { on: s.marginsOn, onChange: (v) => set({ marginsOn: v }) } }),
      card(t('cr.card.bleed'), [
        sideRows('bleed', 'bleedLinked', t('cr.bleed')),
        row(t('cr.bleedMode'), segmented([{ value: 'expand', label: t('cr.expand') }, { value: 'contain', label: t('cr.contain') }], s.bleedMode, (v) => set({ bleedMode: v })), { infoText: t('info.bleedMode') }),
        row(t('cr.cropMarks'), toggle(s.cropMarks, (v) => set({ cropMarks: v }), { label: t('cr.cropMarks') }), { infoText: t('info.cropMarks') }),
        s.cropMarks ? [
          row(t('cr.weight'), numberInput(s.weight, (v) => set({ weight: v }), { suffix: 'pt', label: t('cr.weight') }), { cls: 'sub-row', infoText: t('info.weight') }),
          row(t('cr.offset'), len(s.offset, (v) => set({ offset: v }), t('cr.offset')), { cls: 'sub-row', infoText: t('info.offset') }),
          row(t('cr.length'), len(s.length, (v) => set({ length: v }), t('cr.length')), { cls: 'sub-row' }),
          Object.values(s.bleed).some((b) => s.offset < b) ? note(t('cr.offsetHint'), 'warn') : null,
        ] : null,
      ], { name: 'bleed', toggle: { on: s.bleedOn, onChange: (v) => set({ bleedOn: v }) } }),
      card(t('cr.card.scale'), [
        row(t('cr.factor'), select(scaleItems(), s.scale, (v) => set({ scale: v })), { infoText: t('info.scale') }),
        s.scale !== 1 ? note(t('cr.scaleHint')) : null,
      ], { name: 'scale', toggle: { on: s.advancedOn, onChange: (v) => set({ advancedOn: v }) } }),
    ];
  }

  function view() {
    const s = app.cr;
    const active = activePreset();
    return [
      app.head(t('nav.create'), `${sizeLabel(s.w, s.h, s.unit)} · ${s.pages === 1 ? t('cr.onePage') : t('sum.pages', { n: s.pages })}`),
      h('div', { class: 'vtop' }, combo({
        name: 'format', items: docPresetItems(custom()), value: active ? s.presetId : null, label: active ? active.display : t('cr.customSize'),
        placeholder: t('cr.searchFormat'), emptyText: t('common.noMatch'), onPick: pickFormat,
      })),
      h('div', { class: 'vbody', 'data-scroll': 'create' }, cards()),
      h('footer', { class: 'vfoot' },
        active && active.custom
          ? h('button', { class: 'btn', 'data-act': 'delete-preset', onclick: deletePreset }, icon.trash(), t('cr.deletePreset'))
          : h('button', { class: 'btn', 'data-act': 'save-preset', onclick: savePreset }, t('cr.savePreset')),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn accent' + (ui.done ? ' done' : ''), 'data-act': 'create', onclick: create }, ui.done ? [icon.check(), t('cr.done')] : [icon.create(), s.pages === 1 ? t('cr.createOne') : t('cr.createMany', { n: s.pages })])),
    ];
  }

  function pickFormat(id) {
    const b = presetById(id);
    const c = custom().find((p) => p.id === id);
    if (b) app.cr = fromBuiltin(b, app.cr);
    else if (c) app.cr = { ...app.cr, ...JSON.parse(JSON.stringify(c.settings)), presetId: c.id }; // eigene Vorlage: auch Ränder und Beschnitt
    app.render();
  }

  async function savePreset() {
    const name = await prompt(t('cr.savePresetTitle'), docPresetSuggestion(app.cr.w, app.cr.h, app.cr.unit).replace(/^Custom/, t('cr.ownPrefix')), t('common.save'));
    if (!name) return;
    const id = 'd' + Date.now();
    app.store.docPresets = [...custom(), { id, label: name, settings: pick(app.cr) }];
    app.save('docPresets');
    set({ presetId: id });
    app.toast(t('cr.presetSaved', { name }));
  }
  function deletePreset() {
    app.store.docPresets = custom().filter((p) => p.id !== app.cr.presetId);
    app.save('docPresets');
    set({ presetId: null });
  }

  async function create() {
    const s = app.cr;
    const active = activePreset();
    const presetLabel = active ? { name: active.name, ...(active.custom ? { custom: true } : {}) } : null;
    const settings = { ...pick(s), pages: s.pages, presetLabel };
    try { computeCreate(settings); } catch (e) { app.toast(t('cr.invalid', { msg: e.message }), true); return; }
    // keine Obergrenze; bei sehr vielen Seiten nur eine Rückfrage, weil Figma dabei lange beschäftigt ist
    if (s.pages > MANY_PAGES && !(await confirmDialog(t('cr.manyTitle'), t('cr.manyText', { n: s.pages }), t('cr.createMany', { n: s.pages })))) return;
    try {
      const r = await app.request({ type: 'create', settings }, 'created');
      const entry = { id: Date.now(), at: Date.now(), title: active ? active.display : t('cr.customSize'), settings: { ...settings, presetId: s.presetId } };
      app.store.recentCreations = [entry, ...(app.store.recentCreations || [])].slice(0, HISTORY_KEEP);
      app.save('recentCreations');
      ui.done = true; app.render();
      setTimeout(() => { ui.done = false; app.render(); }, 1500);
      app.toast(r.count === 1 ? t('cr.createdOne') : t('cr.createdMany', { n: r.count }));
    } catch (e) { app.toast(e.message, true); }
  }

  /** Einstellungen eines Verlaufseintrags übernehmen (aus dem Bereich Verlauf). */
  function applyHistory(e) {
    const { presetLabel, pages, presetId, ...rest } = e.settings;
    app.cr = { ...app.cr, ...JSON.parse(JSON.stringify(rest)), pages, presetId: presetId || null };
    app.go('create');
  }

  return {
    view, applyHistory,
    onInit() {
      const def = app.store.settings.defaultDoc;
      const b = presetById(def);
      const c = custom().find((p) => p.id === def);
      app.cr = b ? fromBuiltin(b) : c ? { ...fromBuiltin(presetById('letter')), ...JSON.parse(JSON.stringify(c.settings)), presetId: c.id } : fromBuiltin(presetById('letter'));
    },
  };
}
