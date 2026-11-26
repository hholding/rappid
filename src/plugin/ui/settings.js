// Bereich Einstellungen: Sprache, Startwerte, Profile, gespeicherte Daten, Hilfe und Version.
import { h, icon, card, row, chip, segmented, select } from './dom.js';
import { t, setLang } from './i18n.js';
import { docPresetName, exportPresetName, profileName } from './labels.js';
import { EXPORT_PRESETS, PROFILES, GRAY_PROFILE } from '../../convert/presets.js';
import { DOC_PRESETS } from '../../shared/docpresets.js';
import { CONFIG, pageUrl } from '../../config.js';

export function createSettingsView(app) {
  const upd = (patch) => { app.store.settings = { ...app.store.settings, ...patch }; app.save('settings'); app.render(); };

  const link = (id, label, url) => row(label, h('button', { class: 'btn small', 'data-link': id, onclick: () => app.openUrl(url) }, t('set.open'), icon.external()));

  function view() {
    const s = app.store.settings;
    const docOpts = [...DOC_PRESETS.map((p) => ({ value: p.id, label: docPresetName(p) })), ...(app.store.docPresets || []).map((p) => ({ value: p.id, label: p.label, group: t('pgroup.custom') }))];
    const expOpts = [...EXPORT_PRESETS.map((p) => ({ value: p.id, label: exportPresetName(p) })), ...(app.store.exportPresets || []).map((p) => ({ value: p.id, label: p.label, group: t('pgroup.custom') }))];
    const bundled = PROFILES.filter((p) => app.engine.isBundled(p.file));
    const loaded = PROFILES.filter((p) => !app.engine.isBundled(p.file) && app.engine.hasProfile(p.file));
    return [
      app.head(t('nav.settings'), t('set.sub')),
      h('div', { class: 'vbody', 'data-scroll': 'settings' },
        card(t('set.card.lang'), [
          row(t('set.lang'), segmented([{ value: 'de', label: 'Deutsch' }, { value: 'en', label: 'English' }], s.lang, (v) => { setLang(v); upd({ lang: v }); })),
        ], { name: 'lang' }),
        card(t('set.card.start'), [
          row(t('set.defaultDoc'), select(docOpts, s.defaultDoc, (v) => upd({ defaultDoc: v })), { infoText: t('info.defaultDoc') }),
          row(t('set.defaultExport'), select(expOpts, s.defaultExport, (v) => upd({ defaultExport: v })), { infoText: t('info.defaultExport') }),
        ], { name: 'start' }),
        card(t('set.card.profiles'), [
          row(t('set.bundled'), chip(String(bundled.length + 1), 'acc'), { sub: [...bundled.map((p) => p.label), GRAY_PROFILE.label].join(', ') }),
          row(t('set.loaded'), chip(String(loaded.length)), { sub: loaded.length ? loaded.map((p) => profileName(p.file)).join(', ') : t('set.loadedNone') }),
          h('div', { class: 'note plain' }, t('set.profilesHint')),
        ], { name: 'profiles' }),
        card(t('set.card.data'), [
          row(t('set.stored'), null, { sub: t('set.storedText') }),
          row(t('set.engine'), h('span', { class: 'val' }, app.engine.loadMs ? t('set.engineLoaded', { ms: app.engine.loadMs }) : t('set.engineLater'))),
        ], { name: 'data' }),
        card(t('set.card.help'), h('div', { class: 'help' },
          ['create', 'review', 'export', 'colors', 'black'].map((k) => h('p', {}, h('strong', {}, t('help.' + k + '.title') + ' '), t('help.' + k)))), { name: 'help' }),
        card(t('set.card.about'), [
          row(t('set.version'), h('span', { class: 'val' }, `${CONFIG.NAME} ${app.version}`)),
          link('website', t('set.website'), CONFIG.WEBSITE_URL),
          link('roadmap', t('set.roadmap'), CONFIG.ROADMAP_URL),
          link('feedback', t('set.feedback'), CONFIG.FEEDBACK_URL),
          link('licenses', t('set.licenses'), pageUrl('licenses')),
          row(t('set.disclaimer'), h('button', { class: 'btn small', 'data-link': 'disclaimer', onclick: () => app.showDisclaimer(false) }, t('set.show'))),
          row(t('set.privacy'), null, { sub: t('set.privacyText') }),
        ], { name: 'about' })),
    ];
  }
  return { view };
}
