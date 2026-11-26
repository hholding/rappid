// Farbzuordnung für Vektoren und Text: eigene Farben, Schwarz-Stufen, Markerfarbe.
//
// Reihenfolge je Farbbefehl (nur exakte 8-Bit-Treffer):
//   1. eigene Farbe aus der Sammlung (gilt für Flächen, Konturen, Text; nicht für Verläufe und Bilder)
//   2. Markerfarbe (Stufe "Text und feine Linien"): wird reines Schwarz, bzw. die eigene Zuordnung für 000000
//   3. Stufe "Alles rein schwarz": exaktes 000000 wird reines Schwarz, bzw. die eigene Zuordnung für 000000
//   4. sonst über das Profil
// Die eigene Zuordnung für 000000 hat damit in jeder Stufe Vorrang.

export const BLACK_MODES = ['textAndLines', 'all', 'original'];

const hex2 = (v) => v.toString(16).padStart(2, '0').toUpperCase();
export const toHex = (rgb8) => rgb8.map(hex2).join('');

/** 0..1-Komponenten -> 8-Bit-Werte, nur wenn exakt auf dem 8-Bit-Raster (Figma schreibt immer k/255). */
export function exact8(r, g, b) {
  const out = [];
  for (const v of [r, g, b]) {
    const k = Math.round(v * 255);
    if (Math.abs(v * 255 - k) > 0.02) return null;
    out.push(k);
  }
  return out;
}

/** Farbsammlung lesen: eigenes Format oder das ältere Sammlungsformat (Werte in Prozent). */
export const COLORS_TYPE = 'rappid-colors';
const LEGACY_COLORS_TYPES = ['haas-print-colors'];
/** Kennung des älteren Sammlungsformats. Steht nur hier im Import; Oberfläche, Website und Listing nennen sie nicht. */
export const LEGACY_IMPORT_TYPE = 'print-for-figma-color-collection';

export function parseCollection(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  if (o && (o.type === COLORS_TYPE || LEGACY_COLORS_TYPES.includes(o.type))) return parseOwnColors(o);
  if (!o || o.type !== LEGACY_IMPORT_TYPE || !o.collection || !Array.isArray(o.collection.colorMaps)) {
    throw new Error('Keine gültige Farbsammlung (erwartet type "rappid-colors")');
  }
  const maps = o.collection.colorMaps.map((m, i) => {
    const s = m.srcColor, d = m.dstColor;
    const ok = (v) => typeof v === 'number' && v >= 0 && v <= 100;
    if (!s || !d || ![s.r, s.g, s.b, d.c, d.m, d.y, d.k].every(ok)) throw new Error('Farbzuordnung ' + (i + 1) + ' ist ungültig');
    return { rgb: [s.r, s.g, s.b].map((v) => Math.round((v / 100) * 255)), cmyk: [d.c, d.m, d.y, d.k].map((v) => v / 100) };
  });
  return { name: String(o.collection.name || 'Unbenannt'), maps };
}

/**
 * Eigenes Dateiformat von rappid:
 *   { "type": "rappid-colors", "version": 1, "name": "…", "savedAt": "ISO-Zeit",
 *     "colors": [{ "rgb": "#640F29", "cmyk": [0, 85, 60, 55] }] }   (CMYK in Prozent)
 */
function parseOwnColors(o) {
  if (!Array.isArray(o.colors)) throw new Error('Keine gültige Farbsammlung ("colors" fehlt)');
  const maps = o.colors.map((c, i) => {
    const hex = String(c.rgb || '').replace('#', '');
    const ok = Array.isArray(c.cmyk) && c.cmyk.length === 4 && c.cmyk.every((v) => typeof v === 'number' && v >= 0 && v <= 100);
    if (!/^[0-9a-fA-F]{6}$/.test(hex) || !ok) throw new Error('Farbzuordnung ' + (i + 1) + ' ist ungültig');
    return { rgb: [0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16)), cmyk: c.cmyk.map((v) => v / 100) };
  });
  return { name: String(o.name || 'Unbenannt'), maps };
}

/** Farbsammlung im eigenen Format schreiben. */
export function serializeColors({ name, maps }, now = new Date()) {
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  return JSON.stringify({
    type: COLORS_TYPE, version: 1, name, savedAt: now.toISOString(),
    colors: maps.map((m) => ({ rgb: '#' + toHex(m.rgb), cmyk: m.cmyk.map((v) => r4(v * 100)) })),
  }, null, 2);
}

/**
 * @param {object} p
 *   target       'cmyk' | 'gray' | 'rgb'
 *   cms          Farbrechnung (bei cmyk/gray)
 *   customColors [{rgb:[r,g,b] 0..255, cmyk:[c,m,y,k] 0..1}]  (nur bei cmyk)
 *   black        'textAndLines' | 'all' | 'original'
 *   markerColors [[r,g,b] 0..255]  Markerfarben, die für reines Schwarz stehen (setzt das Plugin)
 */
export function createColorMapper({ target, cms, customColors = [], black = 'original', markerColors = [] }) {
  const custom = new Map(target === 'cmyk' ? customColors.map((m) => [toHex(m.rgb), m.cmyk]) : []);
  const markers = new Set(markerColors.map(toHex));
  const pure = target === 'cmyk' ? custom.get('000000') || [0, 0, 0, 1] : [0];
  const stats = { custom: 0, marker: 0 };

  /**
   * Vektor-/Textfarbe umrechnen. Rückgabe {v, black}: v = Komponenten im Zielraum oder null (unverändert, nur bei rgb);
   * black = 'pure' (reines Schwarz gesetzt), 'rich' (#000000 vierfarbig über das Profil) oder null.
   */
  function vector(profile, r, g, b) {
    const e = exact8(r, g, b);
    const h = e ? toHex(e) : null;
    if (target === 'rgb') {
      if (h && markers.has(h)) { stats.marker++; return { v: [0, 0, 0], black: 'pure' }; }
      return { v: null, black: h === '000000' ? 'pure' : null };
    }
    if (h && custom.has(h)) { stats.custom++; return { v: custom.get(h), black: h === '000000' || (h && markers.has(h)) ? 'pure' : null }; }
    if (h && markers.has(h)) { stats.marker++; return { v: pure, black: 'pure' }; }
    if (h === '000000' && black === 'all') return { v: pure, black: 'pure' };
    return { v: cms.source(profile).convertColor(r, g, b), black: h === '000000' ? 'rich' : null };
  }

  /** Verlaufs- und Bildfarben: immer über das Profil (eigene Farben wirken dort nicht, gemessen). */
  function plain(profile, r, g, b) {
    return cms.source(profile).convertColor(r, g, b);
  }

  return { vector, plain, stats, hasMarkers: markers.size > 0 };
}
