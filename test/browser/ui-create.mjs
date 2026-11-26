// Bereich Anlegen im Browser: Format mit Suche, Karten, Einheitenwechsel, Ausrichtung, Ränder/Beschnitt/Schnittmarken,
// Anlegen (Nachricht ans Hauptprogramm mit unveränderten Namen für die Arbeitsfläche), eigene Vorlage.
export default async function (t) {
  const { ui, page } = t;
  await page.evaluate(() => {
    window.createdSettings = [];
    window.mainHandlers.create = (m, send) => { window.createdSettings.push(m.settings); send({ type: 'created', id: m.id, names: ['x'], count: m.settings.pages, styleCreated: false }); };
  });
  await t.nav('create');
  const head = () => ui.evaluate(() => [document.querySelector('.combo[data-combo="format"] .combo-label').textContent, document.querySelector('.vsub').textContent]);
  const input = (card, label) => ui.evaluate((c, l) => [...document.querySelectorAll(`.card[data-card="${c}"] .row`)].find((r) => r.querySelector('.lbl').textContent === l)?.querySelector('input')?.value, card, label);
  const setInput = (card, label, v) => ui.evaluate((c, l, v) => { const i = [...document.querySelectorAll(`.card[data-card="${c}"] .row`)].find((r) => r.querySelector('.lbl').textContent === l).querySelector('input'); i.value = String(v); i.dispatchEvent(new Event('change')); }, card, label, v);
  const cardToggle = (card) => ui.evaluate((c) => document.querySelector(`.card[data-card="${c}"] .card-head .tgl`).click(), card);
  const rowToggle = (card, label) => ui.evaluate((c, l) => [...document.querySelectorAll(`.card[data-card="${c}"] .row`)].find((r) => r.querySelector('.lbl').textContent === l).querySelector('.tgl').click(), card, label);
  const createBtn = () => ui.evaluate(() => document.querySelector('[data-act="create"]').textContent);
  t.check('Start mit Standardformat "US Letter", 8,5 × 11 in', JSON.stringify(await head()) === JSON.stringify(['US Letter', '8,5 × 11 in · 1 Seite']), JSON.stringify(await head()));
  await t.combo('format', 'a4', 'A4');
  t.check('A4 über die Suche gewählt: 210 × 297 mm', JSON.stringify(await head()) === JSON.stringify(['A4', '210 × 297 mm · 1 Seite']), JSON.stringify(await head()));
  await ui.waitForFunction(() => /Seite anlegen/.test(document.querySelector('[data-act="create"]').textContent));
  await t.click('[data-act="create"]', 'Seite anlegen'); await t.wait(100);
  const s1 = await page.evaluate(() => window.createdSettings[0]);
  t.check('Anlegen sendet A4-Werte, Frame-Name bleibt "A4" (Arbeitsfläche unverändert)', s1 && s1.w === 210 && s1.h === 297 && s1.unit === 'mm' && !s1.bleedOn && !s1.marginsOn && s1.presetLabel && s1.presetLabel.name === 'A4' && !s1.presetLabel.display, JSON.stringify(s1 && s1.presetLabel));
  t.check('Knopf zeigt kurz "Angelegt"', /Angelegt/.test(await createBtn()));
  // 3 Seiten, Ränder 10, Beschnitt 3
  await setInput('format', 'Seiten', 3); await t.wait(50);
  await cardToggle('margins'); await t.wait(50);
  await setInput('margins', 'Rand', 10); await t.wait(50);
  await cardToggle('bleed'); await t.wait(50);
  await ui.waitForFunction(() => /anlegen/.test(document.querySelector('[data-act="create"]').textContent));
  t.check('Mit Rändern, Beschnitt und 3 Seiten: "Eigene Maße", Knopf "3 Seiten anlegen"', (await head())[0] === 'Eigene Maße' && /3 Seiten anlegen/.test(await createBtn()), JSON.stringify(await head()) + ' ' + await createBtn());
  t.check('Ränder verknüpft 10, Beschnitt-Vorbelegung 3 mm', (await input('margins', 'Rand')) === '10' && (await input('bleed', 'Beschnitt')) === '3');
  await ui.waitForFunction(() => /anlegen/.test(document.querySelector('[data-act="create"]').textContent));
  await t.click('[data-act="create"]', '3 Seiten'); await t.wait(100);
  const s2 = await page.evaluate(() => window.createdSettings[1]);
  t.check('Anlegen sendet 3 Seiten, Ränder 10, Beschnitt 3, nach außen', s2.pages === 3 && s2.marginsOn && s2.margins.left === 10 && s2.bleedOn && s2.bleed.top === 3 && s2.bleedMode === 'expand' && s2.presetLabel === null);
  // Einheit wechseln
  await t.click('.card[data-card="format"] .seg button', 'in'); await t.wait(50);
  t.check('Einheit in: 210 mm -> 8,268 in, Beschnitt 3 mm -> 0,118 in', (await input('format', 'Breite')) === '8,268' && (await input('bleed', 'Beschnitt')) === '0,118', `${await input('format', 'Breite')} / ${await input('bleed', 'Beschnitt')}`);
  await t.click('.card[data-card="format"] .seg button', 'mm'); await t.wait(50);
  t.check('Zurück auf mm ohne Rundungsfehler: 210', (await input('format', 'Breite')) === '210');
  await t.click('.card[data-card="format"] .seg button', 'Quer'); await t.wait(50);
  t.check('Ausrichtung "Quer" tauscht Breite und Höhe', /^297 × 210 mm/.test((await head())[1]), (await head())[1]);
  // Schnittmarken
  await rowToggle('bleed', 'Schnittmarken'); await t.wait(50);
  t.check('Schnittmarken: Strichstärke 0,5 pt, Abstand 3, Länge 3', (await input('bleed', 'Strichstärke')) === '0,5' && (await input('bleed', 'Abstand')) === '3' && (await input('bleed', 'Länge')) === '3');
  await t.shot('create');
  await rowToggle('margins', 'Alle Seiten gleich'); await t.wait(50);
  t.check('"Alle Seiten gleich" aus: vier Ränder einzeln', await ui.evaluate(() => ['Oben', 'Unten', 'Links', 'Rechts'].every((l) => [...document.querySelectorAll('.card[data-card="margins"] .row .lbl')].some((x) => x.textContent === l))));
  await rowToggle('margins', 'Alle Seiten gleich'); await t.wait(50);
  // Skalierung
  await cardToggle('scale'); await t.wait(50);
  await ui.evaluate(() => { const s = document.querySelector('.card[data-card="scale"] select'); s.value = [...s.options].find((o) => /^2×/.test(o.textContent)).value; s.dispatchEvent(new Event('change')); }); await t.wait(50);
  t.check('Skalierung 2× (144 ppi) mit Hinweis', await ui.evaluate(() => /2× \(144 ppi\)/.test(document.querySelector('.card[data-card="scale"] select').selectedOptions[0].textContent) && /rechnet „Auf Endformat zurückrechnen“/.test(document.querySelector('.card[data-card="scale"]').innerText)));
  await t.shot('create_scale');
  await cardToggle('scale'); await t.wait(50);
  // Eigene Vorlage
  await ui.evaluate(() => document.querySelector('[data-act="save-preset"]').click()); await t.wait(100);
  t.check('Dialog "Format-Vorlage sichern" mit Vorschlag "Eigenes 297x210 mm"', await ui.evaluate(() => document.querySelector('.dialog h3').textContent === 'Format-Vorlage sichern' && document.querySelector('.dialog input').value === 'Eigenes 297x210 mm'), await ui.evaluate(() => document.querySelector('.dialog input').value));
  await t.click('.dialog .btn.accent', 'Speichern'); await t.wait(100);
  t.check('Vorlage aktiv, "Vorlage löschen" sichtbar', (await head())[0] === 'Eigenes 297x210 mm' && await ui.evaluate(() => !!document.querySelector('[data-act="delete-preset"]')));
  await ui.waitForFunction(() => /anlegen/.test(document.querySelector('[data-act="create"]').textContent));
  await t.click('[data-act="create"]', '3 Seiten'); await t.wait(100);
  const s3 = await page.evaluate(() => window.createdSettings[2]);
  t.check('Frame-Name aus eigener Vorlage: Vorlagenname wird übergeben', s3.presetLabel && s3.presetLabel.name === 'Eigenes 297x210 mm' && s3.presetLabel.custom === true);
  await ui.evaluate(() => document.querySelector('.combo[data-combo="format"]').click()); await t.wait(50);
  t.check('Eigene Vorlage in der Format-Auswahl unter "Eigene Vorlagen"', await ui.evaluate(() => /Eigene Vorlagen/i.test(document.querySelector('.combo-pop').innerText) && /Eigenes 297x210 mm/.test(document.querySelector('.combo-pop').innerText)));
  await ui.evaluate(() => document.querySelector('.combo-search').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  await ui.evaluate(() => document.querySelector('[data-act="delete-preset"]').click()); await t.wait(50);
  t.check('Vorlage gelöscht', await page.evaluate(() => window.store.docPresets.length === 0));
  // keine Seitengrenze: bei sehr vielen Seiten nur eine Rückfrage
  await setInput('format', 'Seiten', 250); await t.wait(50);
  await ui.waitForFunction(() => /anlegen/.test(document.querySelector('[data-act="create"]').textContent));
  const before = await page.evaluate(() => window.createdSettings.length);
  await t.click('[data-act="create"]', '250 Seiten'); await t.wait(80);
  t.check('250 Seiten: keine Grenze, Rückfrage "Viele Seiten anlegen?"', await ui.evaluate(() => /Viele Seiten anlegen/.test(document.querySelector('.dialog h3')?.textContent || '')) && (await input('format', 'Seiten')) === '250');
  await t.click('.dialog .btn', 'Abbrechen'); await t.wait(50);
  t.check('Abbrechen legt nichts an', (await page.evaluate(() => window.createdSettings.length)) === before);
  await setInput('format', 'Seiten', 1); await t.wait(50);
}
