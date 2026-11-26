// Schwarz-Stufe "Text und feine Linien": In einer temporären Kopie des Frames bekommen
// exakt schwarze Füllungen von Textebenen, schwarze Konturen bis 2 pt, Linien-Ebenen und Schnittmarken eine
// Markerfarbe, die im Frame sonst nicht vorkommt. Die Umwandlung setzt die Markerfarbe auf 0/0/0/100.
// Läuft im Hauptprogramm des Plugins (Figma-API); die Kopie wird danach gelöscht, der Frame im Dokument bleibt unberührt.

import { KnownError } from './main/errors.js';

const isBlack = (p) => p && p.type === 'SOLID' && p.color.r === 0 && p.color.g === 0 && p.color.b === 0;
const hex = (c) => [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');

function paintsOf(n) {
  const out = [];
  for (const key of ['fills', 'strokes']) {
    const v = n[key];
    if (Array.isArray(v)) out.push(...v);
  }
  return out;
}

/**
 * Markerfarbe wählen, die im Teilbaum nicht vorkommt, so nah an Schwarz wie möglich: Gerät sie in gerasterte
 * Effekte (Unschärfe auf schwarzem Text), sieht sie dort aus wie Schwarz. Reihenfolge nach gemessener Abweichung
 * zu #000000 über FOGRA59/GRACoL/ISO Coated v2 (#010101: höchstens 0,6 % je Kanal), danach weiter in Stufen von 1/255.
 */
export const MARKER_CANDIDATES = [[1, 1, 1], [1, 0, 0], [0, 1, 1], [1, 0, 1], [0, 0, 1], [0, 1, 0], [1, 1, 0]];
export function chooseMarker(nodes) {
  const used = new Set();
  for (const n of nodes) {
    for (const p of paintsOf(n)) if (p.type === 'SOLID') used.add(hex(p.color));
    if (n.type === 'TEXT' && n.fills === figma.mixed) for (const s of n.getStyledTextSegments(['fills'])) for (const p of s.fills) if (p.type === 'SOLID') used.add(hex(p.color));
  }
  const more = [];
  for (let i = 2; i < 64; i++) more.push([i, i, i], [i, i - 1, i - 1], [i - 1, i, i]);
  for (const c of [...MARKER_CANDIDATES, ...more]) {
    const h = c.map((v) => v.toString(16).padStart(2, '0')).join('');
    if (!used.has(h)) return c;
  }
  throw new KnownError('Im Frame sind alle Farben nahe Schwarz belegt; die Schwarz-Stufe „Text und feine Linien“ ist hier nicht möglich. Bitte eine andere Schwarz-Stufe wählen.', 'markerFull');
}

const recolor = (paints, m) => paints.map((p) => (isBlack(p) ? { type: 'SOLID', color: { r: m[0] / 255, g: m[1] / 255, b: m[2] / 255 }, opacity: p.opacity ?? 1, visible: p.visible ?? true, blendMode: p.blendMode ?? 'NORMAL' } : p));

function strokeWeightMax(n) {
  if (n.strokeWeight !== figma.mixed) return n.strokeWeight;
  return Math.max(n.strokeTopWeight || 0, n.strokeRightWeight || 0, n.strokeBottomWeight || 0, n.strokeLeftWeight || 0);
}

/**
 * Setzt die Markerfarbe in der Kopie. Rückgabe { marker:[r,g,b], texts, strokes, lines, skipped:[...] }.
 * Figma-Pixel = Punkte im PDF, daher "bis 2 pt" = strokeWeight <= 2.
 */
export async function applyMarkers(copy) {
  const nodes = [copy, ...copy.findAll(() => true)];
  const marker = chooseMarker(nodes);
  const res = { marker, texts: 0, strokes: 0, lines: 0, skipped: [] };
  for (const n of nodes) {
    try {
      if (n.type === 'TEXT') {
        if (n.fills === figma.mixed) {
          const segs = n.getStyledTextSegments(['fills']);
          if (segs.some((s) => s.fills.some(isBlack))) {
            await Promise.all(n.getRangeAllFontNames(0, n.characters.length).map((f) => figma.loadFontAsync(f)));
            for (const s of segs) if (s.fills.some(isBlack)) n.setRangeFills(s.start, s.end, recolor(s.fills, marker));
            res.texts++;
          }
        } else if (Array.isArray(n.fills) && n.fills.some(isBlack)) { n.fills = recolor(n.fills, marker); res.texts++; }
      }
      if ('strokes' in n && Array.isArray(n.strokes) && n.strokes.some(isBlack)) {
        const isLine = n.type === 'LINE';
        if (isLine || strokeWeightMax(n) <= 2) {
          n.strokes = recolor(n.strokes, marker);
          if (isLine) res.lines++; else res.strokes++;
        }
      }
    } catch (e) {
      res.skipped.push(`${n.name}: ${e.message || e}`);
    }
  }
  return res;
}
