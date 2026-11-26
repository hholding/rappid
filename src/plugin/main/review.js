// Review im Hauptprogramm: liest die Auswahl (Figma-API) und rechnet mit src/shared/review.js.
import { LAYOUT_TYPES, detectLayout, matchPreset, imageDpi, evaluatePreflight } from '../../shared/review.js';
import { findTrim, createdInfo } from './export.js';

const selection = () => figma.currentPage.selection;

/** Zeilen der Layout-Ansicht (px-Werte; die Oberfläche rechnet in die gewählte Einheit um). */
export function layoutRows() {
  return selection().filter((n) => LAYOUT_TYPES.includes(n.type)).map((n) => {
    const slice = 'findOne' in n ? findTrim(n) : null;
    const grids = 'layoutGrids' in n ? n.layoutGrids : [];
    const d = detectLayout({ width: n.width, height: n.height, created: 'getPluginData' in n ? createdInfo(n) : null, slice, grids });
    return { id: n.id, name: n.name, type: n.type, ...d, match: matchPreset(d.trim.w, d.trim.h) };
  });
}

/** Alle Ebenen mit Bildfüllungen in der Auswahl (verschachtelte zählen mit). */
function imageNodes() {
  const out = [];
  const seen = new Set();
  const visit = (n) => {
    if (seen.has(n.id)) return;
    seen.add(n.id);
    if ('fills' in n && Array.isArray(n.fills) && n.fills.some((f) => f.type === 'IMAGE')) out.push(n);
    if ('children' in n) for (const c of n.children) visit(c);
  };
  selection().forEach(visit);
  return out;
}

export function selectionCount() {
  return { layers: selection().length, images: imageNodes().length };
}

/** Bildfüllungen einer Ebene mit DPI, oberste zuerst. */
async function fillsOf(n) {
  const fills = n.fills.filter((f) => f.type === 'IMAGE');
  const visibleCount = fills.filter((f) => f.visible !== false).length;
  const out = [];
  for (const f of [...fills].reverse()) { // Figma malt von unten nach oben: oberste ist die letzte
    const base = { nodeId: n.id, nodeName: n.name, visibleImageFills: visibleCount, hidden: f.visible === false };
    try {
      const img = f.imageHash ? figma.getImageByHash(f.imageHash) : null;
      if (!img) throw new Error('Bild nicht lesbar');
      const size = await img.getSizeAsync();
      const r = imageDpi(f, { w: n.width, h: n.height }, { w: size.width, h: size.height });
      out.push({ ...base, dpi: r.dpi, visible: r.visible, px: `${size.width}×${size.height}` });
    } catch (e) {
      out.push({ ...base, error: String(e.message || e) });
    }
  }
  return out;
}

/** DPI-Ansicht: je Ebene ein Wert, "Mixed" bei mehreren Füllungen, "Error" bei nicht lesbaren. */
export async function dpiRows() {
  const rows = [];
  for (const n of imageNodes()) {
    const fills = await fillsOf(n);
    const shown = fills.filter((f) => !f.hidden);
    const list = shown.length ? shown : fills;
    rows.push({ id: n.id, name: n.name, fills: list, mixed: list.length > 1, error: list.length === 1 && !!list[0].error, dpi: list.length === 1 && !list[0].error ? Math.round(list[0].dpi) : null });
  }
  return rows;
}

/** Preflight-Bericht über die aktuelle Auswahl; ändert sich danach nicht mehr mit der Auswahl. */
export async function preflightReport() {
  const all = [];
  for (const n of imageNodes()) for (const f of await fillsOf(n)) if (!f.hidden) all.push(f);
  const r = evaluatePreflight(all);
  return { id: Date.now(), at: Date.now(), layers: selection().length, ...r };
}
