// Create im Hauptprogramm: legt die Seiten nach computeCreate an (Figma-API).
// Ein vorhandener, gleicher Grid-Style "Bleed & Margins" wird wiederverwendet,
// statt pro Seite einen neuen anzulegen.
import { computeCreate } from '../../shared/create.js';
import { PLUGIN_DATA_KEY } from '../../shared/brand.js';

export const STYLE_NAME = 'Bleed & Margins';
const sameGrids = (a, b) => a.length === b.length && a.every((g, i) => {
  const h = b[i];
  return g.pattern === h.pattern && g.alignment === h.alignment && Math.abs(g.sectionSize - h.sectionSize) < 1e-3 && g.count === h.count
    && g.gutterSize === h.gutterSize && g.offset === h.offset && ['r', 'g', 'b', 'a'].every((c) => Math.abs(g.color[c] - h.color[c]) < 1e-3);
});

/** Grid-Style mit genau diesen Grids finden oder anlegen. Rückgabe: [id, neu angelegt?] */
export async function gridStyleFor(grids) {
  const existing = (await figma.getLocalGridStylesAsync()).find((s) => s.name === STYLE_NAME && sameGrids(s.layoutGrids, grids));
  if (existing) return [existing.id, false];
  const s = figma.createGridStyle();
  s.name = STYLE_NAME;
  s.layoutGrids = grids;
  return [s.id, true];
}

function addMark(frame, mk, weight) {
  const ln = figma.createLine();
  frame.appendChild(ln);
  ln.name = mk.name;
  const vertical = mk.x1 === mk.x2;
  ln.resize(Math.abs(vertical ? mk.y2 - mk.y1 : mk.x2 - mk.x1), 0);
  if (vertical) ln.rotation = -90; // Linie läuft vom Startpunkt nach unten
  ln.x = Math.min(mk.x1, mk.x2);
  ln.y = Math.min(mk.y1, mk.y2);
  ln.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
  ln.strokeWeight = weight;
  ln.strokeAlign = 'CENTER';
  return ln;
}

/**
 * Legt die Seiten an. Rückgabe { names, count, styleCreated, frameIds }.
 * at: optionale Startposition (Selbsttest); sonst Mitte des sichtbaren Bereichs.
 */
export async function createPages(settings, { at, select = true } = {}) {
  const spec = computeCreate(settings);
  const first = spec.frames[0], last = spec.frames[spec.frames.length - 1];
  const totalW = last.x + last.width;
  const x0 = at ? at.x : Math.round(figma.viewport.center.x - totalW / 2);
  const y0 = at ? at.y : Math.round(figma.viewport.center.y - first.height / 2);
  let styleId = null, styleCreated = false;
  if (first.grids.length) [styleId, styleCreated] = await gridStyleFor(first.grids);
  const created = [];
  for (const f of spec.frames) {
    const fr = figma.createFrame();
    fr.name = f.name;
    fr.resize(f.width, f.height);
    fr.x = x0 + f.x;
    fr.y = y0;
    fr.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
    fr.clipsContent = true;
    if (styleId) await fr.setGridStyleIdAsync(styleId);
    if (f.marks.length) {
      const lines = f.marks.map((mk) => addMark(fr, mk, f.strokeWeight));
      const g = figma.group(lines, fr, 0); // unterste Ebene
      g.name = 'Crop Marks';
      g.locked = true;
    }
    const sl = figma.createSlice();
    fr.appendChild(sl);
    sl.name = f.slice.name;
    sl.x = f.slice.x;
    sl.y = f.slice.y;
    sl.resize(f.slice.width, f.slice.height);
    sl.locked = true;
    fr.setPluginData(PLUGIN_DATA_KEY, JSON.stringify(spec.pluginData));
    created.push(fr);
  }
  if (select) {
    figma.currentPage.selection = created;
    figma.viewport.scrollAndZoomIntoView(created);
  }
  return { names: created.map((n) => n.name), count: created.length, styleCreated, frameIds: created.map((n) => n.id), spec };
}
