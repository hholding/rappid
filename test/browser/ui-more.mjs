// Bereiche Farben, Verlauf und Einstellungen im Browser; Sprache umschalten; eigenes Farbformat und Import des älteren Sammlungsformats.
// Läuft nach ui-export, ui-create und ui-review (nutzt deren Verlauf).
import fs from 'node:fs';
import path from 'node:path';
import { LEGACY_IMPORT_TYPE } from '../../src/convert/colors.js';

export default async function (t) {
  const { ui, page } = t;
  // ---------- Farben ----------
  await t.nav('colors');
  t.check('Farben: leer mit "Sammlung anlegen" und "Importieren"', await ui.evaluate(() => /Noch keine Sammlung/.test(document.body.innerText) && !!document.querySelector('[data-act="start"]')));
  await ui.evaluate(() => document.querySelector('[data-act="start"]').click()); await t.wait(80);
  t.check('Sammlung "Meine Farben" mit 000000 -> 0/0/0/0, Zähler 1', await ui.evaluate(() => document.querySelector('.vtop select').selectedOptions[0].textContent === 'Meine Farben'
    && document.querySelector('.card[data-card="maps"] .chip').textContent === '1' && document.querySelector('.hexbox input').value === '000000'));
  await ui.evaluate(() => { const i = document.querySelector('.hexbox input'); i.value = '640f29'; i.dispatchEvent(new Event('change')); }); await t.wait(50);
  await ui.evaluate(() => { const n = document.querySelectorAll('.cmap .num input'); [[1, 85], [2, 60], [3, 55]].forEach(([k, v]) => { n[k].value = String(v); n[k].dispatchEvent(new Event('change')); }); }); await t.wait(50);
  await ui.evaluate(() => document.querySelector('[data-act="add"]').click()); await t.wait(50);
  await ui.evaluate(() => { const i = document.querySelectorAll('.hexbox input')[1]; i.value = '640F29'; i.dispatchEvent(new Event('change')); }); await t.wait(50);
  t.check('Doppelte Farbe wird markiert', await ui.evaluate(() => document.querySelectorAll('.cmap')[1].classList.contains('dup')));
  await t.shot('colors');
  t.check('Gespeichert: 640F29 -> 0/85/60/55', await page.evaluate(() => { const m = window.store.collections[0].maps[0]; return m.rgb.join() === '100,15,41' && m.cmyk.map((v) => Math.round(v * 100)).join() === '0,85,60,55'; }));
  // Import: eigenes Format und älteres Sammlungsformat
  const dir = path.join(t.OUT, 'ui');
  const own = path.join(dir, 'haas_colors.json');
  const pff = path.join(dir, 'pff_colors.json');
  fs.writeFileSync(own, JSON.stringify({ type: 'haas-print-colors', version: 1, name: 'Hausfarben', savedAt: '2026-11-25T10:00:00Z', colors: [{ rgb: '#FDAA6B', cmyk: [0, 40, 60, 0] }, { rgb: '#000000', cmyk: [0, 0, 0, 100] }] }));
  fs.writeFileSync(pff, JSON.stringify({ type: LEGACY_IMPORT_TYPE, version: '1.0', collection: { name: 'Altbestand', colorMaps: [{ srcColor: { r: 100, g: 0, b: 0 }, dstColor: { c: 0, m: 100, y: 100, k: 0 } }] } }));
  for (const [file, name, n] of [[own, 'Hausfarben', 2], [pff, 'Altbestand', 1]]) {
    const [chooser] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), ui.evaluate(() => document.querySelector('.vfoot [data-act="import"]').click())]);
    await chooser.accept([file]); await t.wait(200);
    t.check(`Import ${path.basename(file)}: Sammlung "${name}" mit ${n} Farbe(n)`, await page.evaluate((name, n) => { const c = window.store.collections.find((x) => x.name === name); return !!c && c.maps.length === n; }, name, n));
  }
  // ---------- Export nutzt die Sammlung ----------
  await t.nav('export');
  t.check('Export: Eigene Farben bietet die Sammlungen an', await ui.evaluate(() => { const s = [...document.querySelectorAll('.card[data-card="color"] select')].find((x) => [...x.options].some((o) => o.textContent === 'Meine Farben')); return !!s && [...s.options].map((o) => o.textContent).join('|') === 'Keine|Meine Farben|Hausfarben|Altbestand'; }));
  // ---------- Verlauf ----------
  await t.nav('history');
  t.check('Verlauf: Exporte und angelegte Seiten als zwei Abschnitte', await ui.evaluate(() => !!document.querySelector('.card[data-card="exports"]') && document.querySelectorAll('[data-export]').length === 1 && document.querySelectorAll('[data-creation]').length === 3));
  await ui.evaluate(() => document.querySelector('[data-export]').click()); await t.wait(50);
  await t.shot('history');
  t.check('Exporteintrag aufgeklappt: Bericht mit "Schwarze Fläche"', /Schwarze Fläche · Fläche/.test(await ui.evaluate(() => document.querySelector('.card[data-card="exports"]').innerText)));
  const sums = await ui.evaluate(() => [...document.querySelectorAll('[data-creation] .li-sub')].map((x) => x.textContent));
  t.check('Angelegte Seiten mit eigener Zusammenfassung', /^210 × 297 mm · Ränder · Beschnitt außen · 3 Seiten · gerade eben$/.test(sums[1]), sums.join(' | '));
  await ui.evaluate(() => document.querySelectorAll('[data-creation]')[1].querySelector('[data-act="reuse"]').click()); await t.wait(80);
  const back = await ui.evaluate(() => [document.querySelector('.content').dataset.view, document.querySelector('.vsub').textContent,
    [...document.querySelectorAll('.card[data-card="margins"] .row')].find((r) => r.querySelector('.lbl').textContent === 'Rand')?.querySelector('input').value]);
  t.check('"Übernehmen" lädt die Werte in Anlegen (210 × 297 mm, 3 Seiten, Rand 10)', back[0] === 'create' && back[1] === '210 × 297 mm · 3 Seiten' && back[2] === '10', JSON.stringify(back));
  // ---------- Einstellungen und Sprache ----------
  await t.nav('settings');
  await t.shot('settings');
  t.check('Einstellungen: Sprache, Beim Öffnen, ICC-Profile, Daten, Kurz erklärt, Über', await ui.evaluate(() => ['lang', 'start', 'profiles', 'data', 'help', 'about'].every((c) => document.querySelector(`.card[data-card="${c}"]`))));
  t.check('Eingebaute Profile: 4, Version in Statusleiste', await ui.evaluate(() => document.querySelector('.card[data-card="profiles"] .chip').textContent === '4' && /rappid \d+\.\d+\.\d+/.test(document.querySelector('.status').innerText)));
  await ui.evaluate(() => { const s = document.querySelector('.card[data-card="start"] select'); s.value = JSON.stringify('a4'); s.dispatchEvent(new Event('change')); }); await t.wait(50);
  t.check('Startformat A4 gespeichert', await page.evaluate(() => window.store.settings.defaultDoc === 'a4'));
  await t.click('.card[data-card="lang"] .seg button', 'English'); await t.wait(80);
  const navEn = await ui.evaluate(() => [...document.querySelectorAll('.nav-item[data-nav]')].map((n) => n.textContent).join(','));
  t.check('English: Navigation übersetzt, Einstellung gespeichert', navEn === 'Create,Check,Export,Colors,History,Settings' && await page.evaluate(() => window.store.settings.lang === 'en'), navEn);
  await t.shot('settings_en');
  await t.nav('export');
  t.check('English: Export mit eigenen Namen ("Plain PDF (RGB)" bzw. Vorlage), Karten englisch', await ui.evaluate(() => /Color conversion/i.test(document.body.innerText) && /PDF standard/i.test(document.body.innerText) && /selected/.test(document.querySelector('.vsub').textContent)));
  await t.shot('export_en');
  await t.nav('create');
  t.check('English: Dezimalpunkt statt Komma', /^210 × 297 mm · 3 pages$/.test(await ui.evaluate(() => document.querySelector('.vsub').textContent)), await ui.evaluate(() => document.querySelector('.vsub').textContent));
  await t.nav('settings');
  await t.click('.card[data-card="lang"] .seg button', 'Deutsch'); await t.wait(80);
  t.check('Zurück auf Deutsch', (await ui.evaluate(() => document.querySelector('.nav-item[data-nav="review"]').textContent)) === 'Prüfen');
  // Feedback und Links (Adressen aus src/config.js)
  const cfg = await import('../../src/config.js');
  await ui.evaluate(() => document.querySelector('[data-nav-action="feedback"]').click()); await t.wait(120);
  const diag = await ui.evaluate(() => window.__app.diagnostics());
  const opened = (u) => page.evaluate((u) => window.mainLog.some((m) => m.type === 'open-url' && m.url === u), u);
  t.check('Feedback: öffnet das Formular aus der Konfiguration', await opened(cfg.CONFIG.FEEDBACK_URL));
  t.check('Diagnosezeile: Version, Umgebung, Exporteinstellungen, keine Dokumentinhalte',
    /^rappid \d+\.\d+\.\d+ \| Figma in browser \| ui de \| last export: cmyk eciCMYK_v2\.icc, PDF\/X-4/.test(diag) && !/Custom|210x297|Meine Farben|Schwarze Fläche/.test(diag), diag);
  const toast = await ui.evaluate(() => document.querySelector('.toast')?.textContent || '');
  t.check('Hinweis nennt "Message" und "Plugin version" mit Versionsnummer', /„Message“/.test(toast) && /„Plugin version“ \d+\.\d+\.\d+/.test(toast), toast);
  await t.nav('settings');
  for (const [id, url] of [['roadmap', cfg.CONFIG.ROADMAP_URL], ['website', cfg.CONFIG.WEBSITE_URL], ['licenses', cfg.pageUrl('licenses')]]) {
    await ui.evaluate((id) => document.querySelector(`[data-link="${id}"]`).click(), id); await t.wait(30);
    t.check(`About: Link ${id} öffnet ${url}`, await opened(url));
  }
  await ui.evaluate(() => document.querySelector('[data-link="disclaimer"]').click()); await t.wait(30);
  t.check('About: Haftungsausschluss jederzeit anzeigbar (schließbar)', await ui.evaluate(() => /Bevor es losgeht/.test(document.querySelector('.overlay.disclaimer h3').textContent) && !document.querySelector('[data-act="accept-disclaimer"]')));
  await ui.evaluate(() => document.querySelector('.overlay.disclaimer .btn').click()); await t.wait(30);
  // Fehler aus dem Hauptprogramm in der gewählten Sprache
  await page.evaluate(() => window.sendToUi({ type: 'error', source: 'create', code: 'plan', message: 'roh' }));
  await t.wait(50);
  t.check('Fehlermeldung des Hauptprogramms übersetzt (Starter-Tarif)', /Anlegen der Seiten nicht möglich: Der Figma-Tarif/.test(await ui.evaluate(() => document.querySelector('.toast').textContent)));
  await t.shot('error_toast', true);
}

/** Akzentfarbe nur für Ausgewähltes: aktive Navigation, gewähltes Segment, eingeschalteter Schalter, eine Hauptaktion je Ansicht. */
export async function accentAudit(t) {
  for (const light of [false, true]) {
    await t.theme(light);
    for (const v of ['create', 'review', 'export', 'colors', 'history', 'settings']) {
      await t.nav(v);
      const r = await t.ui.evaluate(() => {
        const acc = 'rgb(255, 187, 157)';
        const allowed = (el) => el.matches('.nav-item.on, .seg button.on, .tgl.on, .btn.accent');
        const bad = [...document.querySelectorAll('body *')].filter((el) => { const cs = getComputedStyle(el); return (cs.backgroundColor === acc || cs.color === acc || cs.borderColor === acc) && !allowed(el) && !el.closest('.tgl.on, .btn.accent, .nav-item.on, .seg button.on'); });
        const tinted = [...document.querySelectorAll('.note, .chip, .card')].filter((el) => { const m = getComputedStyle(el).backgroundColor.match(/\d+/g); return m && !(m[0] === m[1] && m[1] === m[2]); });
        return { bad: bad.map((x) => x.className || x.tagName), tinted: tinted.map((x) => x.className), mains: document.querySelectorAll('.content .btn.accent').length };
      });
      t.check(`Akzent nur für Ausgewähltes (${v}, ${light ? 'hell' : 'dunkel'}), keine getönten Flächen, höchstens eine Hauptaktion`, !r.bad.length && !r.tinted.length && r.mains <= 1, JSON.stringify(r));
    }
  }
  await t.theme(false);
}
