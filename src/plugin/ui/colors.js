// Bereich Farben: Sammlungen mit festen CMYK-Werten für einzelne RGB-Farben. Dateiformat "rappid-colors";
// der Import liest zusätzlich ein älteres Sammlungsformat.
import { h, icon, card, chip, select, numberInput, prompt, menu, pickFile, download } from './dom.js';
import { t } from './i18n.js';
import { parseCollection, serializeColors, toHex } from '../../convert/colors.js';
import { CONFIG } from '../../config.js';


export function createColorsView(app) {
  const ui = { index: 0 };
  const cols = () => app.store.collections || [];
  const save = (list) => { app.store.collections = list; app.save('collections'); app.render(); };
  const uniqueName = (n) => { const names = new Set(cols().map((c) => c.name)); let x = n, i = 2; while (names.has(x)) x = `${n} ${i++}`; return x; };

  async function newCollection(first = false) {
    const n = first ? t('col.defaultName') : await prompt(t('col.newTitle'), uniqueName(t('col.defaultName')), t('col.create'));
    if (!n) return;
    const list = cols();
    list.push({ name: uniqueName(n), maps: first ? [{ rgb: [0, 0, 0], cmyk: [0, 0, 0, 0] }] : [] });
    ui.index = list.length - 1;
    save(list);
  }

  async function importCollection() {
    const f = await pickFile('.json,application/json');
    if (!f) return;
    try {
      const c = parseCollection(await f.text());
      const list = cols();
      list.push({ name: uniqueName(c.name), maps: c.maps });
      ui.index = list.length - 1;
      save(list);
      app.toast(t('col.imported', { name: c.name, n: c.maps.length }));
    } catch (e) { app.toast(t('col.importFailed', { msg: /Farbsammlung/.test(e.message) ? t('col.badFile') : e.message }), true); }
  }

  function mapRow(c, m, i) {
    const hex = toHex(m.rgb);
    const hexIn = h('input', { type: 'text', value: hex, maxlength: 7, 'aria-label': t('col.hex') });
    hexIn.addEventListener('change', () => {
      const v = hexIn.value.replace('#', '').trim().toUpperCase();
      if (!/^[0-9A-F]{6}$/.test(v)) { hexIn.value = hex; app.toast(t('col.badHex'), true); return; }
      m.rgb = [0, 2, 4].map((k) => parseInt(v.slice(k, k + 2), 16)); save(cols());
    });
    const dup = c.maps.findIndex((x) => toHex(x.rgb) === hex) !== i;
    return h('div', { class: 'cmap' + (dup ? ' dup' : ''), title: dup ? t('col.dup') : undefined },
      h('label', { class: 'hexbox' }, h('span', { class: 'swatch', style: { background: '#' + hex } }), h('span', { class: 'dimhash', style: { color: 'var(--dim)' } }, '#'), hexIn),
      h('span', { class: 'arrow' }, icon.chevronR()),
      ['C', 'M', 'Y', 'K'].map((k, j) => numberInput(Math.round(m.cmyk[j] * 1000) / 10, (v) => { m.cmyk[j] = Math.min(100, v) / 100; save(cols()); }, { prefix: k, label: `${k} %` })),
      h('button', { class: 'btn icon small', title: t('col.remove'), 'aria-label': t('col.remove'), onclick: () => { c.maps.splice(i, 1); save(cols()); } }, icon.minus()));
  }

  function view() {
    const list = cols();
    if (!list.length) {
      return [
        app.head(t('nav.colors'), t('col.sub')),
        h('div', { class: 'vbody', 'data-scroll': 'colors' }, card(t('col.card.start'), h('div', { class: 'empty' },
          h('h3', {}, t('col.none')), h('p', {}, t('col.noneText')),
          h('div', { class: 'actions' }, h('button', { class: 'btn', 'data-act': 'import', onclick: importCollection }, t('col.import')),
            h('button', { class: 'btn accent', 'data-act': 'start', onclick: () => newCollection(true) }, icon.plus(), t('col.start')))))),
      ];
    }
    ui.index = Math.min(ui.index, list.length - 1);
    const c = list[ui.index];
    return [
      app.head(t('nav.colors'), t('col.sub')),
      h('div', { class: 'vtop' }, h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
        select(list.map((x, i) => ({ value: i, label: x.name })), ui.index, (v) => { ui.index = v; app.render(); }, { wide: true, title: t('col.collection') }),
        h('button', { class: 'btn icon', title: t('col.menu'), 'aria-label': t('col.menu'), 'data-act': 'menu', onclick: (ev) => menu(ev.currentTarget, [
          { label: t('col.new'), onClick: () => newCollection() },
          { label: t('col.rename'), onClick: async () => { const n = await prompt(t('col.renameTitle'), c.name, t('col.renameOk')); if (n && n !== c.name) { const nn = uniqueName(n); if (app.exp.collection === c.name) app.exp.collection = nn; c.name = nn; save(list); } } },
          { label: t('col.export'), onClick: () => download(c.name.replace(/[\\/:*?"<>|]/g, '_') + `.${CONFIG.NAME}-colors.json`, new TextEncoder().encode(serializeColors(c)), 'application/json') },
          { label: t('col.import'), onClick: importCollection },
          { label: t('col.delete'), danger: true, onClick: () => { list.splice(ui.index, 1); if (app.exp.collection === c.name) app.exp.collection = null; ui.index = 0; save(list); } },
        ]) }, icon.dots()))),
      h('div', { class: 'vbody', 'data-scroll': 'colors' },
        card(t('col.card.maps'), c.maps.length ? c.maps.map((m, i) => mapRow(c, m, i)) : h('div', { class: 'empty' }, h('p', {}, t('col.emptyMaps'))),
          { name: 'maps', action: chip(String(c.maps.length)) }),
        h('div', { class: 'note plain', style: { margin: '0' } }, t('col.hint'))),
      h('footer', { class: 'vfoot' }, h('button', { class: 'btn', 'data-act': 'import', onclick: importCollection }, t('col.import')), h('span', { class: 'grow' }),
        h('button', { class: 'btn accent', 'data-act': 'add', onclick: () => { c.maps.push({ rgb: [0, 0, 0], cmyk: [0, 0, 0, 0] }); save(list); } }, icon.plus(), t('col.add'))),
    ];
  }
  return { view };
}
