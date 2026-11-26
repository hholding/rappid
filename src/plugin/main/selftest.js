// Selbsttest Create (Plugin-Menü "Selbsttest Create"): legt fünf Varianten auf der aktuellen Seite
// rechts neben dem vorhandenen Inhalt an, prüft Name, Größe, Slice, Grids, Schnittmarken und Grid-Style gegen die
// dokumentierten Zahlen und löscht danach alles wieder, was er angelegt hat (Frames und neue Grid-Styles).
// Er legt keine Figma-Seite an: Im Starter-Tarif sind nur 3 Seiten erlaubt.
import { createPages, STYLE_NAME } from './create.js';
import { SELFTEST_CASES } from '../../shared/selftest-cases.js';
import { PLUGIN_DATA_KEY } from '../../shared/brand.js';

const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const GAP = 2000; // Abstand zum vorhandenen Inhalt

/** Startpunkt rechts neben allem, was auf der Seite liegt. */
function freeSpot(page) {
  let right = null, top = null;
  for (const n of page.children) {
    const b = n.absoluteBoundingBox;
    if (!b) continue;
    right = right === null ? b.x + b.width : Math.max(right, b.x + b.width);
    top = top === null ? b.y : Math.min(top, b.y);
  }
  return right === null ? { x: 0, y: 0 } : { x: Math.round(right + GAP), y: Math.round(top) };
}

function check(c, frames, err) {
  if (frames.length !== c.expect.pages) err(`${frames.length} instead of ${c.expect.pages} pages`);
  frames.forEach((fr, i) => {
    if (fr.name !== c.expect.names[i]) err(`name "${fr.name}" instead of "${c.expect.names[i]}"`);
    if (!near(fr.width, c.expect.width) || !near(fr.height, c.expect.height)) err(`size ${fr.width}×${fr.height} instead of ${c.expect.width}×${c.expect.height}`);
    if (i > 0 && !near(fr.x - frames[i - 1].x - frames[i - 1].width, 32)) err('gap between pages is not 32 px');
    if (!fr.clipsContent) err('clipsContent off');
    const fill = fr.fills[0];
    if (!fill || fill.color.r !== 1 || fill.color.g !== 1 || fill.color.b !== 1) err('fill is not white');
    const sl = fr.findOne((n) => n.type === 'SLICE');
    if (!sl || sl.name !== c.expect.slice.name || !sl.locked) err('slice missing, misnamed or not locked');
    else if (!near(sl.x, c.expect.slice.x) || !near(sl.y, c.expect.slice.y) || !near(sl.width, c.expect.slice.width) || !near(sl.height, c.expect.slice.height)) err(`Slice ${sl.x},${sl.y} ${sl.width}×${sl.height} instead of ${JSON.stringify(c.expect.slice)}`);
    const grids = fr.layoutGrids;
    if (grids.length !== c.expect.grids) err(`${grids.length} instead of ${c.expect.grids} layout grids`);
    const g = fr.findOne((n) => n.type === 'GROUP' && n.name === 'Crop Marks');
    if (c.expect.marks) {
      if (!g || !g.locked || fr.children[0] !== g) err('group "Crop Marks" missing, not locked or not the bottom layer');
      else {
        const names = g.children.map((n) => n.name).sort().join(',');
        if (names !== c.expect.marks.names.join(',')) err('mark names ' + names);
        for (const ln of g.children) {
          const want = c.expect.marks.boxes[ln.name];
          const bb = ln.absoluteBoundingBox, fb = fr.absoluteBoundingBox;
          const box = { x: bb.x - fb.x, y: bb.y - fb.y, w: bb.width, h: bb.height };
          if (!want || !near(box.x, want.x, 0.05) || !near(box.y, want.y, 0.05) || !near(box.w, want.w, 0.05) || !near(box.h, want.h, 0.05)) err(`${ln.name} at ${JSON.stringify(box)} instead of ${JSON.stringify(want)}`);
          if (!near(ln.strokeWeight, c.expect.marks.weight)) err(`${ln.name} weight ${ln.strokeWeight} instead of ${c.expect.marks.weight}`);
        }
      }
    } else if (g) err('crop marks created although off');
    const data = JSON.parse(fr.getPluginData(PLUGIN_DATA_KEY) || '{}');
    if (!data.created || !near(data.scale, c.expect.scale)) err('plugin data (scale factor) missing');
  });
}

/** Kopfzeilen in der eingestellten Sprache; Einzelbefunde sind Diagnosetext (englisch). */
const TEXT = {
  de: { pass: (n, s) => `Selbsttest Create bestanden: ${n} Varianten, ${s} Grid-Style(s) neu. Testframes wieder entfernt.`, fail: (n) => `Selbsttest Create: ${n} Abweichung(en).` },
  en: { pass: (n, s) => `Self-test passed: ${n} variants, ${s} new grid style(s). Test frames removed again.`, fail: (n) => `Self-test: ${n} deviation(s).` },
};

export async function runSelfTest(lang = 'en') {
  const T = TEXT[lang] || TEXT.en;
  const page = figma.currentPage;
  const before = new Set(page.children.map((n) => n.id));
  const selection = [...page.selection];
  const stylesBefore = new Set((await figma.getLocalGridStylesAsync()).map((s) => s.id));
  const problems = [];
  const ok = [];
  let newStyles = 0, leftovers = 0;
  try {
    const at = freeSpot(page);
    let y = at.y;
    for (const c of SELFTEST_CASES) {
      const r = await createPages(c.settings, { at: { x: at.x, y }, select: false });
      const frames = await Promise.all(r.frameIds.map((id) => figma.getNodeByIdAsync(id)));
      check(c, frames, (m) => problems.push(`${c.title}: ${m}`));
      if (!problems.some((p) => p.startsWith(c.title))) ok.push(c.title);
      y += c.expect.height + 120;
    }
    newStyles = (await figma.getLocalGridStylesAsync()).filter((s) => !stylesBefore.has(s.id) && s.name === STYLE_NAME).length;
    const distinct = new Set(SELFTEST_CASES.filter((c) => c.expect.grids).map((c) => JSON.stringify(c.expect.gridKey))).size;
    if (newStyles > distinct) problems.push(`grid styles: ${newStyles} created, at most ${distinct} expected`);
  } finally {
    // Aufräumen, auch nach einem Fehler: alles, was vorher nicht auf der Seite lag, und neue Grid-Styles
    for (const n of [...page.children]) if (!before.has(n.id)) { try { n.remove(); } catch (_) { leftovers++; } }
    for (const s of await figma.getLocalGridStylesAsync()) if (!stylesBefore.has(s.id)) { try { s.remove(); } catch (_) { leftovers++; } }
    try { page.selection = selection.filter((n) => !n.removed); } catch (_) { /* Auswahl nicht wiederherstellbar */ }
  }
  if (leftovers) problems.push(`${leftovers} test layer(s) or styles could not be removed`);
  const msg = problems.length ? `${T.fail(problems.length)} ${problems.slice(0, 3).join(' | ')}` : T.pass(ok.length, newStyles);
  console.log('rappid self-test', { ok, problems });
  return msg;
}
