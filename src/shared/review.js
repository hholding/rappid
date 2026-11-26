// Prüfen: Endformat erkennen, DPI berechnen, Druckcheck bewerten (ohne Figma-API).

import { DOC_PRESETS } from './docpresets.js';
import { toPx, fromPx } from './units.js';
import { CONFIG } from '../config.js';

export const LAYOUT_TYPES = ['FRAME', 'GROUP', 'SECTION', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE', 'RECTANGLE', 'ELLIPSE'];
export const DETECTED = { plugin: `Von ${CONFIG.NAME} angelegt`, slice: 'Slice „Trimbox“', guides: 'Beschnitt-Hilfslinien', size: 'Ebenengröße' };

const isRed = (c) => c && c.r === 1 && c.g === 0 && c.b === 0;

/**
 * Endformat und Beschnitt einer Ebene. Reihenfolge: vom Plugin angelegt, Slice mit "Trimbox" im
 * Namen, Beschnitt-Grids, eigene Größe.
 * @param n { width, height, created: {bleed?, offset?} | null, slice: {x,y,width,height} | null, grids: LayoutGrid[] }
 * @returns { trim:{w,h}, layer:{w,h}, bleed:{top,bottom,left,right}|null, detected, hasTrim }
 */
export function detectLayout(n) {
  const layer = { w: n.width, h: n.height };
  const fromRect = (r, detected) => ({
    trim: { w: r.width, h: r.height }, layer, detected, hasTrim: true,
    bleed: insetBleed({ top: r.y, left: r.x, bottom: n.height - r.y - r.height, right: n.width - r.x - r.width }),
  });
  if (n.created && n.slice) {
    const r = fromRect(n.slice, DETECTED.plugin);
    if (n.created.bleed) r.bleed = insetBleed(n.created.bleed); // ohne Offset der Schnittmarken
    else if (n.created.mode === 'none' || !n.created.mode) r.bleed = null;
    return r;
  }
  if (n.slice) return fromRect(n.slice, DETECTED.slice);
  // Beschnitt-Hilfslinien: die ersten roten Bänder (Rows MIN/MAX, Columns MIN/MAX) reichen bis zum Endformat
  const red = (n.grids || []).filter((g) => (g.pattern === 'ROWS' || g.pattern === 'COLUMNS') && g.count === 1 && isRed(g.color));
  if (red.length) {
    const band = (pattern, alignment) => { const g = red.find((x) => x.pattern === pattern && x.alignment === alignment); return g ? g.sectionSize : 0; };
    const b = { top: band('ROWS', 'MIN'), bottom: band('ROWS', 'MAX'), left: band('COLUMNS', 'MIN'), right: band('COLUMNS', 'MAX') };
    return { trim: { w: n.width - b.left - b.right, h: n.height - b.top - b.bottom }, layer, bleed: insetBleed(b), detected: DETECTED.guides, hasTrim: true };
  }
  return { trim: { ...layer }, layer, bleed: null, detected: DETECTED.size, hasTrim: false };
}
const insetBleed = (b) => (Object.values(b).some((v) => v > 0.001) ? b : null);

/** Passendes eingebautes Format (beide Ausrichtungen, Toleranz 0,5 px). */
export function matchPreset(w, h) {
  for (const p of DOC_PRESETS) {
    const pw = toPx(p.w, p.unit), ph = toPx(p.h, p.unit);
    if (Math.abs(pw - w) < 0.5 && Math.abs(ph - h) < 0.5) return p.label;
    if (Math.abs(ph - w) < 0.5 && Math.abs(pw - h) < 0.5) return p.label + ' (quer)';
  }
  return null;
}

/** Größe formatieren: in 3 Stellen, mm 1 Stelle, px 1 Stelle. */
export function fmtSize(w, h, unit) {
  const d = unit === 'in' ? 3 : 1;
  const r = (v) => String(Math.round(fromPx(v, unit) * 10 ** d) / 10 ** d);
  return `${r(w)} × ${r(h)} ${unit}`;
}
export function fmtBleed(b, unit) {
  if (!b) return 'Kein';
  const d = unit === 'in' ? 3 : 1;
  const r = (v) => String(Math.round(fromPx(v, unit) * 10 ** d) / 10 ** d);
  const v = [b.top, b.bottom, b.left, b.right].map(r);
  if (v.every((x) => x === v[0])) return `${v[0]} ${unit} (alle Seiten)`;
  return `oben ${v[0]}, unten ${v[1]}, links ${v[2]}, rechts ${v[3]} ${unit}`;
}

/**
 * Wirksame Auflösung einer Bildfüllung: Quellpixel / dargestellte Pixel x 72.
 * fill: { scaleMode, imageTransform?, scalingFactor? }, node {w,h}, img {w,h}
 * Rückgabe { dpi, visible } (visible = sichtbarer Anteil des Bildes, für "stark beschnitten").
 */
export function imageDpi(fill, node, img) {
  const mode = fill.scaleMode || 'FILL';
  if (mode === 'FILL') {
    const s = Math.max(node.w / img.w, node.h / img.h);
    return { dpi: 72 / s, visible: Math.min(1, (node.w * node.h) / (img.w * s * img.h * s)) };
  }
  if (mode === 'FIT') return { dpi: 72 / Math.min(node.w / img.w, node.h / img.h), visible: 1 };
  if (mode === 'TILE') return { dpi: 72 / (fill.scalingFactor || 1), visible: 1 };
  if (mode === 'CROP') {
    // imageTransform bildet die Ebene (Einheitsquadrat) auf den sichtbaren Bildausschnitt (UV) ab
    const t = fill.imageTransform || [[1, 0, 0], [0, 1, 0]];
    const sx = Math.hypot(t[0][0], t[1][0]), sy = Math.hypot(t[0][1], t[1][1]);
    const dpi = Math.min((img.w * sx) / node.w, (img.h * sy) / node.h) * 72;
    return { dpi, visible: Math.min(1, Math.abs(t[0][0] * t[1][1] - t[0][1] * t[1][0])) };
  }
  throw new Error('Unbekannter scaleMode ' + mode);
}

export const SEVERITY_ORDER = ['issue', 'warning', 'alert', 'passed'];

/** Die vier Prüfungen des Druckchecks. */
export const CHECKS = [
  { id: 'lowres', failTitle: 'Bilder mit zu geringer Auflösung', passTitle: 'Keine Bilder mit zu geringer Auflösung',
    explain: 'Unter 150 dpi wirkt ein Bild im Druck unscharf, unter 72 dpi deutlich pixelig. Ziel sind 300 dpi.' },
  { id: 'highres', failTitle: 'Bilder mit sehr hoher Auflösung', passTitle: 'Keine Bilder mit sehr hoher Auflösung',
    explain: 'Über 600 dpi bringt im Druck nichts mehr, macht die Datei aber groß. Beim Export lässt sich herunterrechnen (Downsampling).' },
  { id: 'stacked', failTitle: 'Gestapelte Bildfüllungen', passTitle: 'Keine gestapelten Bildfüllungen',
    explain: 'Mehrere sichtbare Bildfüllungen auf einer Ebene: oft ein vergessenes Bild darunter, das die Datei unnötig vergrößert.' },
  { id: 'cropped', failTitle: 'Stark beschnittene Bilder', passTitle: 'Keine stark beschnittenen Bilder',
    explain: 'Weniger als die Hälfte des Bildes ist sichtbar. Der unsichtbare Teil wird trotzdem mit exportiert.' },
];

/**
 * Preflight bewerten. fills: [{ nodeId, nodeName, visibleImageFills, dpi?, visible?, error? }] je Bildfüllung.
 * Schwellen: < 72 dpi issue, 72 bis < 150 warning, > 600 alert, >= 2 sichtbare Bildfüllungen warning, < 50 % sichtbar alert.
 */
export function evaluatePreflight(fills) {
  const res = Object.fromEntries(CHECKS.map((c) => [c.id, { ...c, items: [], severity: 'passed' }]));
  const add = (id, sev, f, value) => {
    const r = res[id];
    if (!r.items.some((x) => x.nodeId === f.nodeId && x.value === value)) r.items.push({ nodeId: f.nodeId, name: f.nodeName, value, severity: sev });
    if (SEVERITY_ORDER.indexOf(sev) < SEVERITY_ORDER.indexOf(r.severity)) r.severity = sev;
  };
  let unchecked = 0;
  const stackedSeen = new Set();
  for (const f of fills) {
    if (f.visibleImageFills >= 2 && !stackedSeen.has(f.nodeId)) { stackedSeen.add(f.nodeId); add('stacked', 'warning', f, `${f.visibleImageFills} Bildfüllungen`); }
    if (f.error) { unchecked++; continue; }
    const d = Math.round(f.dpi);
    if (f.dpi < 72) add('lowres', 'issue', f, `${d} dpi`);
    else if (f.dpi < 150) add('lowres', 'warning', f, `${d} dpi`);
    if (f.dpi > 600) add('highres', 'alert', f, `${d} dpi`);
    if (f.visible < 0.5) add('cropped', 'alert', f, `${Math.round(f.visible * 100)} % sichtbar`);
  }
  const checks = Object.values(res).sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
  const count = (sev) => checks.reduce((n, c) => n + c.items.filter((i) => i.severity === sev).length, 0);
  const parts = [];
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  if (count('issue')) parts.push(plural(count('issue'), 'Problem', 'Probleme'));
  if (count('warning')) parts.push(plural(count('warning'), 'Warnung', 'Warnungen'));
  if (count('alert')) parts.push(plural(count('alert'), 'Hinweis', 'Hinweise'));
  const worst = checks[0].severity;
  const summary = parts.length ? parts.join(', ') : unchecked ? 'Bestanden, einige Bilder nicht geprüft' : 'Bestanden';
  return { checks, summary, severity: worst, unchecked, images: fills.length };
}
