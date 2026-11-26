// Bereich Prüfen im Browser: Maße je Ebene mit Einheiten, Bildauflösung mit mehreren Füllungen und Fehler, Druckcheck-Berichte.
export default async function (t) {
  const { ui, page } = t;
  const mm = (v) => (v * 72) / 25.4;
  await page.evaluate((a4) => {
    window.mainState.layout = [
      { id: '2:1', name: '1 | Custom | 210x297 mm', type: 'FRAME', trim: { w: a4.w, h: a4.h }, layer: { w: a4.lw, h: a4.lh }, bleed: { top: a4.b, bottom: a4.b, left: a4.b, right: a4.b }, detected: 'Von rappid angelegt', hasTrim: true, match: 'A4' },
      { id: '3:1', name: 'Fremde Fläche', type: 'RECTANGLE', trim: { w: 300, h: 200 }, layer: { w: 300, h: 200 }, bleed: null, detected: 'Ebenengröße', hasTrim: false, match: null },
    ];
    window.mainState.counts = { layers: 2, images: 3 };
    window.postSelection();
    window.mainHandlers['review-dpi'] = (m, send) => send({ type: 'dpi', id: m.id, rows: [
      { id: '4:1', name: 'Image small (high DPI)', dpi: 530, fills: [{ dpi: 530.4 }], mixed: false, error: false },
      { id: '5:1', name: 'Doppelt', dpi: null, fills: [{ dpi: 159.2, px: '442×457' }, { dpi: 1061, px: '4000×3200' }], mixed: true, error: false },
      { id: '6:1', name: 'Kaputt', dpi: null, fills: [{ error: 'Bild nicht lesbar' }], mixed: false, error: true },
    ] });
    window.mainHandlers['review-preflight'] = (m, send) => send({ type: 'preflight', id: m.id, report: {
      id: 1, at: new Date(2026, 10, 25, 10, 55).getTime(), layers: 1, summary: '1 Warnung, 2 Hinweise', severity: 'warning', unchecked: 0, images: 5,
      checks: [
        { id: 'lowres', severity: 'warning', items: [{ nodeId: '7:1', name: 'Image large (low DPI)', value: '133 dpi', severity: 'warning' }] },
        { id: 'highres', severity: 'alert', items: [{ nodeId: '8:1', name: 'Image tiny', value: '1061 dpi', severity: 'alert' }] },
        { id: 'cropped', severity: 'alert', items: [{ nodeId: '9:1', name: 'Image cropped', value: '25 % sichtbar', severity: 'alert' }] },
        { id: 'stacked', severity: 'passed', items: [] },
      ] } });
  }, { w: mm(210), h: mm(297), lw: mm(216), lh: mm(303), b: mm(3) });
  await t.nav('review'); await t.wait(50);
  t.check('Maße: "2 Ebenen ausgewählt", je Ebene eine Karte', await ui.evaluate(() => /2 Ebenen ausgewählt/.test(document.querySelector('.vsub').textContent) && document.querySelectorAll('.card[data-card="layer"]').length === 2));
  const c1 = () => ui.evaluate(() => document.querySelector('.card[data-card="layer"]').innerText.replace(/\s+/g, ' '));
  t.check('Karte: Endformat 210 × 297 mm, mit Beschnitt 216 × 303 mm, 3 mm rundum, A4, rappid', /Endformat 210 × 297 mm/.test(await c1()) && /216 × 303 mm/.test(await c1()) && /3 mm rundum/.test(await c1()) && /Passt zu A4/.test(await c1()) && /Erkannt über rappid/.test(await c1()), await c1());
  t.check('Fremde Ebene: kein Beschnitt, Ebenengröße', await ui.evaluate(() => /Beschnitt kein/.test(document.querySelectorAll('.card[data-card="layer"]')[1].innerText.replace(/\s+/g, ' ')) && /Ebenengröße/.test(document.querySelectorAll('.card[data-card="layer"]')[1].innerText)));
  await t.shot('review');
  await t.click('.vhead .seg button', 'in'); await t.wait(50);
  t.check('Einheit in: 8,268 × 11,693 in', /8,268 × 11,693 in/.test(await c1()));
  await t.click('.vhead .seg button', 'px'); await t.wait(50);
  t.check('Einheit px: 595,3 × 841,9 px', /595,3 × 841,9 px/.test(await c1()));
  await t.click('.vhead .seg button', 'mm'); await t.wait(50);
  await ui.evaluate(() => document.querySelector('.card[data-card="layer"] .card-head .btn').click()); await t.wait(30);
  t.check('Zur Ebene springen (Nachricht "zoom")', await page.evaluate(() => window.mainLog.some((m) => m.type === 'zoom' && m.id === '2:1')));
  await t.click('[data-tab]', 'Bildauflösung'); await t.wait(50);
  t.check('Bildauflösung: "3 Ebenen mit Bildern ausgewählt"', /3 Ebenen mit Bildern ausgewählt/.test(await ui.evaluate(() => document.querySelector('.vsub').textContent)));
  await ui.evaluate(() => document.querySelector('[data-act="check-dpi"]').click()); await t.wait(100);
  await ui.evaluate(() => [...document.querySelectorAll('[data-dpi]')].find((r) => /Doppelt/.test(r.textContent)).click()); await t.wait(50);
  await t.shot('review_dpi');
  t.check('530 dpi, "2 Füllungen" aufklappbar (oberste zuerst), Fehler', await ui.evaluate(() => {
    const txt = document.querySelector('.card[data-card="dpi"]').innerText.replace(/\s+/g, ' ');
    return /530 dpi/.test(txt) && /2 Füllungen/.test(txt) && /Fehler/.test(txt) && /Bildfüllung 1 \(oben\)/.test(txt) && /159 dpi/.test(txt) && /1061 dpi/.test(txt);
  }));
  t.check('Werte farbig nach Schwelle (1061 dpi als Hinweis)', await ui.evaluate(() => [...document.querySelectorAll('.card[data-card="dpi"] .chip')].some((c) => c.textContent === '1061 dpi' && c.classList.contains('info'))));
  await t.click('[data-tab]', 'Druckcheck'); await t.wait(50);
  await ui.evaluate(() => document.querySelector('[data-act="run-preflight"]').click()); await t.wait(100);
  await ui.evaluate(() => document.querySelector('[data-check="lowres"]').click()); await t.wait(50);
  await t.shot('review_preflight');
  t.check('Bericht "10:55 · 1 Ebene", "1 Warnung, 2 Hinweise", schwerste Prüfung zuerst', await ui.evaluate(() => {
    const card = document.querySelector('.card[data-card="report"]');
    const checks = [...card.querySelectorAll('[data-check]')].map((x) => x.dataset.check);
    return /10:55 · 1 Ebene/i.test(card.querySelector('h4').textContent) && /1 Warnung, 2 Hinweise/.test(card.innerText) && checks[0] === 'lowres' && checks[3] === 'stacked' && /Keine gestapelten Bildfüllungen/.test(card.innerText);
  }));
  t.check('Aufgeklappt: Erklärung und Ebene mit Wert', await ui.evaluate(() => /Unter 150 dpi/.test(document.body.innerText) && /Image large \(low DPI\)/.test(document.body.innerText) && /133 dpi/.test(document.body.innerText)));
  await ui.evaluate(() => document.querySelector('[data-item="7:1"] .btn').click()); await t.wait(30);
  t.check('Klick auf Ebene springt dorthin', await page.evaluate(() => window.mainLog.some((m) => m.type === 'zoom' && m.id === '7:1')));
  await ui.evaluate(() => document.querySelector('[data-act="delete-report"]').click()); await t.wait(50);
  t.check('Bericht einzeln entfernbar', /Noch kein Druckcheck/.test(await ui.evaluate(() => document.body.innerText)));
  await t.click('[data-tab]', 'Maße');
}
