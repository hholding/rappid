// Bereich Export im Browser: Vorlage mit Suche, Karten, Statusleiste, Export mit echtem Rechenteil und Abnahmeprüfung,
// Bericht, eigene Vorlage, gebündelte und nachzuladende Profile, Info-Sprechblase, helles Thema.
export default async function (t) {
  const { ui, page } = t;
  await t.wait(300);
  await t.nav('export');
  const label = () => ui.evaluate(() => document.querySelector('.combo[data-combo="preset"] .combo-label').textContent);
  const text = () => ui.evaluate(() => document.body.innerText);
  t.check('Export: Standardvorlage "Einfaches PDF (RGB)"', (await label()) === 'Einfaches PDF (RGB)', await label());
  t.check('Kopf "1 Frame ausgewählt"', await ui.evaluate(() => document.querySelector('.vhead h1').textContent === 'Export' && /1 Frame ausgewählt/.test(document.querySelector('.vsub').textContent)));
  t.check('Statusleiste ohne Umwandlung: "RGB, ohne Farbumwandlung"', /RGB, ohne Farbumwandlung/.test(await ui.evaluate(() => document.querySelector('.status').innerText)));
  // Suche in der Vorlagen-Auswahl
  await ui.evaluate(() => document.querySelector('.combo[data-combo="preset"]').click()); await t.wait(50);
  await ui.evaluate(() => { const s = document.querySelector('.combo-search'); s.value = 'japan'; s.dispatchEvent(new Event('input')); }); await t.wait(30);
  await t.shot('export_search');
  t.check('Suche "japan" findet genau die Japan-Vorlage', await ui.evaluate(() => { const it = [...document.querySelectorAll('.combo-item')]; return it.length === 1 && /Japan/.test(it[0].textContent); }));
  await ui.evaluate(() => document.querySelector('.combo-search').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))); await t.wait(30);
  t.check('Esc schließt die Liste', await ui.evaluate(() => !document.querySelector('.combo-pop')));
  await t.combo('preset', 'europa', 'CMYK Europa (FOGRA59)');
  t.check('Vorlage "CMYK Europa (FOGRA59)" gewählt', (await label()) === 'CMYK Europa (FOGRA59)', await label());
  t.check('Karte Auswahl: Hinweis Trimbox "1 von 1 Frames"', /1 von 1 Frames haben einen Slice „Trimbox“/.test(await text()));
  t.check('Profil FOGRA59 gewählt, Statusleiste "FOGRA59 … · Text & Linien 100 K"', await ui.evaluate(() => [...document.querySelectorAll('.card[data-card="color"] select')].some((s) => /^FOGRA59 \(eciCMYK_v2\)$/.test(s.selectedOptions[0]?.textContent || ''))
    && /FOGRA59 \(eciCMYK_v2\)\s*·\s*Text & Linien 100 K/.test(document.querySelector('.status').innerText)));
  t.check('Karten Auswahl, Ausgabe, Farbumwandlung, PDF-Standard, Bilder', await ui.evaluate(() => ['selection', 'output', 'color', 'standard', 'images'].every((c) => document.querySelector(`.card[data-card="${c}"]`))));
  t.check('Kartenüberschriften in Versalien, Schalter rund', await ui.evaluate(() => getComputedStyle(document.querySelector('.card-head h4')).textTransform === 'uppercase' && getComputedStyle(document.querySelector('.tgl')).borderRadius === '10px'));
  t.check('Navigation: Export als gefüllte Pille in Akzentfarbe #FFBB9D', await ui.evaluate(() => getComputedStyle(document.querySelector('.nav-item.on')).backgroundColor === 'rgb(255, 187, 157)' && document.querySelector('.nav-item.on').dataset.nav === 'export'));
  await t.shot('export');
  await t.click('.card[data-card="output"] .seg button', 'Je Frame ein PDF'); await t.wait(50);
  t.check('Änderung zeigt "· angepasst"', (await label()) === 'CMYK Europa (FOGRA59) · angepasst', await label());
  await t.click('.card[data-card="output"] .seg button', 'Ein PDF'); await t.wait(50);
  t.check('Zurück auf Vorlagenwerte zeigt wieder den Namen', (await label()) === 'CMYK Europa (FOGRA59)');
  await ui.evaluate(() => document.querySelector('.info').click()); await t.wait(50);
  t.check('Info-Symbol zeigt Sprechblase', await ui.evaluate(() => !!document.querySelector('.bubble') && document.querySelector('.bubble').textContent.length > 20));
  await ui.evaluate(() => document.querySelector('.bubble').remove());
  await t.choose('Über das Profil'); await t.wait(50); // damit das Ergebnis mit Soll 01 verglichen werden kann
  const t0 = Date.now();
  await t.click('.vfoot button', 'Exportieren');
  await ui.waitForFunction(() => { const c = document.querySelector('.card[data-card="job"] .chip'); return c && /Fertig|Fehlgeschlagen/.test(c.textContent); }, { timeout: 120000 });
  await t.shot('export_done');
  const status = await ui.evaluate(() => document.querySelector('.card[data-card="job"]').innerText.replace(/\s+/g, ' '));
  t.check('Export fertig, Karte "Aktueller Export" im Bereich Export', /Fertig/.test(status), status.slice(0, 120) + ` · ${Date.now() - t0} ms`);
  const exp = await t.lastExport('ui_export_cmyk_eu.pdf');
  t.check('Dateiname wie bisher', exp.name === '1 _ Custom _ 210x297 mm.pdf', exp.name);
  const s0 = t.runStep0(exp.path);
  t.check('Abnahmeprüfungen Schritt 0 auf das Ergebnis aus der Oberfläche', s0.ok, s0.info);
  t.check('Bericht nennt die vierfarbige Ebene beim Namen', /Schwarze Fläche · Fläche/.test(status));
  t.check('Verlauf gespeichert', await page.evaluate(() => (window.store.recentExports || []).length === 1 && window.store.recentExports[0].status === 'Completed'));
  // eigene Vorlage
  await ui.evaluate(() => document.querySelector('[data-act="save-preset"]').click()); await t.wait(100);
  await t.shot('export_save_dialog');
  t.check('Dialog "Export-Vorlage sichern" mit Vorschlag', await ui.evaluate(() => document.querySelector('.dialog h3').textContent === 'Export-Vorlage sichern' && document.querySelector('.dialog input').value === 'Meine Vorlage (CMYK, Ein PDF)'), await ui.evaluate(() => document.querySelector('.dialog input').value));
  await t.click('.dialog .btn.accent', 'Speichern'); await t.wait(100);
  t.check('Eigene Vorlage gewählt, aus "Als Vorlage sichern" wird "Vorlage löschen"', (await label()) === 'Meine Vorlage (CMYK, Ein PDF)' && await ui.evaluate(() => !!document.querySelector('[data-act="delete-preset"]')));
  t.check('Vorlage gespeichert', await page.evaluate(() => (window.store.exportPresets || []).length === 1));
  await ui.evaluate(() => document.querySelector('[data-act="delete-preset"]').click()); await t.wait(50);
  t.check('Vorlage gelöscht', await page.evaluate(() => window.store.exportPresets.length === 0));
  // Profile
  const pickProfile = (p) => ui.evaluate((p) => { const s = document.querySelector('.card[data-card="color"] select'); const o = [...s.options].find((x) => x.textContent === p || x.textContent.startsWith(p + ' ·')); s.value = o.value; s.dispatchEvent(new Event('change')); }, p);
  for (const p of ['GRACoL 2013', 'Japan Color 2011']) {
    await pickProfile(p); await t.wait(50);
    t.check(`Gebündelt, ohne Datei exportierbar: ${p}`, await ui.evaluate(() => !/nicht eingebaut/.test(document.body.innerText) && !document.querySelector('[data-act="export"]').disabled));
  }
  await pickProfile('GRACoL 2013 Uncoated'); await t.wait(50);
  await t.shot('export_profile_missing');
  t.check('Nicht gebündeltes Profil: "Datei nötig", Hinweis mit Laden-Knopf, Export gesperrt', await ui.evaluate(() => /Datei nötig/.test(document.querySelector('.card[data-card="color"] select').selectedOptions[0].textContent)
    && /nicht eingebaut/.test(document.body.innerText) && /Profil aus Datei laden/.test(document.body.innerText) && document.querySelector('[data-act="export"]').disabled));
  t.check('SWOP 2013C5 und Generic CMYK ausgegraut', await ui.evaluate(() => { const o = [...document.querySelectorAll('option')].filter((x) => /^(SWOP 2013C5|Generic CMYK)/.test(x.textContent)); return o.length === 2 && o.every((x) => x.disabled); }));
  await pickProfile('FOGRA59 (eciCMYK_v2)'); await t.wait(50);
  await t.theme(true); await t.wait(50);
  await t.shot('export_light');
  t.check('Helles Thema folgt Figma (Klasse figma-light)', await ui.evaluate(() => getComputedStyle(document.body).backgroundColor === 'rgb(245, 245, 245)'));
  await t.theme(false);
}
