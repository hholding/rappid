// Anlegen: Geometrie der Seiten (ohne Figma-API): Größe, Beschnitt, Ränder, Schnittmarken, Slice "Trimbox".
//
// Expand:  Frame = Endformat + Beschnitt je Seite (+ Offset je Seite bei Schnittmarken); Slice "Trimbox"
// Contain: Frame = eingegebene Größe; Beschnitt und Offset gehen innen ab; Slice "Visible Area (Trimbox)"
// Grids (je 4: Rows MIN/MAX, Columns MIN/MAX, count 1, gutter 1, offset 0), Reihenfolge:
//   rot #FF0000 10 %  Frame-Kante bis Endformat-Kante (Beschnittzone)
//   rot #FF0000 10 %  Offset-Zone (nur mit Schnittmarken)
//   blau #0029FF 5 %  Frame-Kante bis Satzspiegel (Beschnitt + Offset + Rand)
// Schnittmarken: 8 Linien "Mark (TLH)" …, beginnen im Abstand Offset von der Endformat-Kante, Länge nach außen.
// Skalierung: alles mal Faktor, auch die Strichstärke der Marken.

import { toPx } from './units.js';
import { frameName } from './naming.js';

export const PAGE_GAP = 32;
const RED = { r: 1, g: 0, b: 0, a: 0.1 };
const BLUE = { r: 0, g: 0x29 / 255, b: 1, a: 0.05 };

/** Vier Bänder (oben, unten, links, rechts) als Layout Grids; Bänder der Größe 0 entfallen. */
function bands(sizes, color) {
  const g = (pattern, alignment, sectionSize) => ({ pattern, alignment, sectionSize, count: 1, gutterSize: 1, offset: 0, color: { ...color }, visible: true });
  return [g('ROWS', 'MIN', sizes.top), g('ROWS', 'MAX', sizes.bottom), g('COLUMNS', 'MIN', sizes.left), g('COLUMNS', 'MAX', sizes.right)].filter((x) => x.sectionSize > 0);
}
const map4 = (o, f) => ({ top: f(o.top, 'top'), bottom: f(o.bottom, 'bottom'), left: f(o.left, 'left'), right: f(o.right, 'right') });
const zero = { top: 0, bottom: 0, left: 0, right: 0 };

/**
 * @param s Create-Einstellungen:
 *   w, h, unit ('in'|'mm'), pages, presetLabel ({name, custom} | null)
 *   marginsOn, margins {top,bottom,left,right}
 *   bleedOn, bleed {…}, bleedMode ('expand'|'contain'), cropMarks, weight (pt), offset, length
 *   advancedOn, scale
 * @returns {{frames: object[], pluginData: object}}
 */
export function computeCreate(s) {
  const k = s.advancedOn && s.scale ? s.scale : 1;
  const px = (v) => toPx(v, s.unit) * k;
  const W = px(s.w), H = px(s.h);
  const b = s.bleedOn ? map4(s.bleed, px) : { ...zero };
  const off = s.bleedOn && s.cropMarks ? px(s.offset) : 0;
  const m = s.marginsOn ? map4(s.margins, px) : { ...zero };
  const outer = map4(b, (v) => v + off); // Frame-Kante bis Endformat-Kante
  let fw, fh, trim;
  if (s.bleedOn && s.bleedMode === 'contain') {
    fw = W; fh = H;
    trim = { x: outer.left, y: outer.top, width: W - outer.left - outer.right, height: H - outer.top - outer.bottom };
  } else {
    fw = W + outer.left + outer.right; fh = H + outer.top + outer.bottom;
    trim = { x: outer.left, y: outer.top, width: W, height: H };
  }
  if (trim.width <= 0 || trim.height <= 0) throw new Error('Beschnitt und Offset sind größer als die Seite.');
  const grids = [];
  if (s.bleedOn) grids.push(...bands(outer, RED));
  if (s.bleedOn && s.cropMarks && off > 0) grids.push(...bands({ top: off, bottom: off, left: off, right: off }, RED));
  if (s.marginsOn) grids.push(...bands(map4(outer, (v, side) => v + m[side]), BLUE));

  const marks = [];
  if (s.bleedOn && s.cropMarks) {
    const L = px(s.length), O = off;
    const { x, y, width: tw, height: th } = trim;
    const hz = (name, yy, x1, x2) => marks.push({ name: `Mark (${name})`, x1, y1: yy, x2, y2: yy });
    const vt = (name, xx, y1, y2) => marks.push({ name: `Mark (${name})`, x1: xx, y1, x2: xx, y2 });
    hz('TLH', y, x - O - L, x - O); vt('TLV', x, y - O - L, y - O);
    hz('TRH', y, x + tw + O, x + tw + O + L); vt('TRV', x + tw, y - O - L, y - O);
    hz('BLH', y + th, x - O - L, x - O); vt('BLV', x, y + th + O, y + th + O + L);
    hz('BRH', y + th, x + tw + O, x + tw + O + L); vt('BRV', x + tw, y + th + O, y + th + O + L);
  }
  const strokeWeight = (s.weight || 0.5) * k; // gewollte Abweichung: mit Faktor
  const sliceName = s.bleedOn && s.bleedMode === 'contain' ? 'Visible Area (Trimbox)' : 'Trimbox';
  const pages = Math.max(1, Math.floor(s.pages || 1));
  const frames = [];
  for (let i = 0; i < pages; i++) {
    frames.push({
      name: frameName({ presetLabel: s.presetLabel, w: s.w, h: s.h, unit: s.unit, pages, index: i }),
      x: i * (fw + PAGE_GAP), width: fw, height: fh,
      slice: { name: sliceName, ...trim }, grids, marks, strokeWeight,
    });
  }
  const pluginData = {
    created: true, version: 1, scale: k, mode: s.bleedOn ? s.bleedMode : 'none', unit: s.unit, w: s.w, h: s.h,
    // Beschnitt in px (mit Faktor) für die BleedBox beim Export
    bleed: s.bleedOn ? { ...b } : null, offset: off,
  };
  return { frames, pluginData };
}
