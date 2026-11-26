// Export im Hauptprogramm: ausgewählte Frames lesen und als PDF holen (Figma-API).
import { applyMarkers } from '../black.js';
import { orderFrames } from '../../shared/naming.js';
import { readPluginData } from '../../shared/brand.js';

export const PAGE_TYPES = ['FRAME', 'COMPONENT', 'INSTANCE'];

/** Slice mit "Trimbox" im Namen (auch "Visible Area (Trimbox)"), Lage relativ zum Frame. */
export function findTrim(frame) {
  const s = frame.findOne((n) => n.type === 'SLICE' && /trimbox/i.test(n.name));
  if (!s) return null;
  const ft = frame.absoluteTransform, st = s.absoluteTransform;
  return { x: st[0][2] - ft[0][2], y: st[1][2] - ft[1][2], width: s.width, height: s.height };
}

/** Angaben, die rappid beim Anlegen am Frame speichert (Scale Factor, Beschnitt in px). Fremde Seiten: null. */
export function createdInfo(frame) {
  try {
    const d = JSON.parse(readPluginData(frame) || 'null');
    return d && d.created ? d : null;
  } catch { return null; }
}

export function exportSelection() {
  return figma.currentPage.selection.filter((n) => PAGE_TYPES.includes(n.type)).map((n) => {
    const c = createdInfo(n);
    return { id: n.id, name: n.name, x: n.absoluteTransform[0][2], y: n.absoluteTransform[1][2], w: n.width, h: n.height, hasTrim: !!findTrim(n), scale: c ? c.scale || 1 : 1, created: !!c };
  });
}

const isBlack = (p) => p && p.type === 'SOLID' && p.visible !== false && p.color.r === 0 && p.color.g === 0 && p.color.b === 0;
const kindLabel = { TEXT: 'Text', LINE: 'Linie' };

/**
 * Ebenen, deren #000000 vierfarbig bleibt (für den Bericht):
 *   textAndLines: schwarze Flächen (außer Text) und Konturen über 2 pt (außer Linien)
 *   original:     alle schwarzen Flächen, Konturen und Texte
 *   all, oder eigene Zuordnung für 000000: keine
 */
export function richBlackLayers(frame, mode, custom000) {
  if (mode === 'all' || custom000) return [];
  const out = [];
  const visible = (n) => { for (let x = n; x && x !== frame.parent; x = x.parent) if (x.visible === false) return false; return true; };
  for (const n of [frame, ...frame.findAll(() => true)]) {
    if (!visible(n) || n.type === 'SLICE') continue;
    const fills = Array.isArray(n.fills) ? n.fills : [];
    const strokes = Array.isArray(n.strokes) ? n.strokes : [];
    const sw = 'strokeWeight' in n ? (n.strokeWeight === figma.mixed ? Math.max(n.strokeTopWeight || 0, n.strokeRightWeight || 0, n.strokeBottomWeight || 0, n.strokeLeftWeight || 0) : n.strokeWeight) : 0;
    const blackFill = fills.some(isBlack) || (n.type === 'TEXT' && n.fills === figma.mixed && n.getStyledTextSegments(['fills']).some((s) => s.fills.some(isBlack)));
    const blackStroke = strokes.some(isBlack);
    if (mode === 'original') {
      if (blackFill || blackStroke) out.push({ name: n.name, kind: kindLabel[n.type] || (blackFill ? 'Fläche' : 'Kontur') });
    } else {
      if (blackFill && n.type !== 'TEXT') out.push({ name: n.name, kind: 'Fläche' });
      else if (blackStroke && n.type !== 'LINE' && sw > 2) out.push({ name: n.name, kind: `Kontur ${sw} pt` });
    }
  }
  return out;
}

/** Holt die PDFs der ausgewählten Frames in Exportreihenfolge. */
export async function exportFrames({ order, black, custom000, onProgress }) {
  const sel = figma.currentPage.selection.filter((n) => PAGE_TYPES.includes(n.type));
  const meta = new Map(sel.map((n) => [n, { name: n.name, x: n.absoluteTransform[0][2], y: n.absoluteTransform[1][2] }]));
  const ordered = orderFrames([...meta.values()], order).map((m) => [...meta.entries()].find(([, v]) => v === m)[0]);
  const out = [];
  for (let i = 0; i < ordered.length; i++) {
    const frame = ordered[i];
    onProgress && onProgress(i + 1, ordered.length);
    const c = createdInfo(frame);
    const info = {
      name: frame.name, width: frame.width, height: frame.height, slice: findTrim(frame),
      scale: c ? c.scale || 1 : 1, bleed: c && c.bleed ? c.bleed : null, created: !!c,
      richBlack: black === 'textAndLines' || black === 'original' ? richBlackLayers(frame, black, custom000) : [],
    };
    if (black !== 'textAndLines') { out.push({ ...info, pdf: await frame.exportAsync({ format: 'PDF' }), marker: null }); continue; }
    // Temporäre Kopie mit Markerfarbe; der Frame im Dokument bleibt unberührt, die Kopie wird immer gelöscht
    const copy = frame.clone();
    try {
      const m = await applyMarkers(copy);
      const pdf = await copy.exportAsync({ format: 'PDF' });
      out.push({ ...info, pdf, marker: m.marker, markerInfo: { texts: m.texts, strokes: m.strokes, lines: m.lines, skipped: m.skipped } });
    } finally {
      copy.remove();
    }
  }
  return out;
}
