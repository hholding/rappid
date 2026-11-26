// Namen auf der Arbeitsfläche und Reihenfolge beim Export. Die Frame-Namen bleiben stabil, damit vorhandene Dateien
// weiter erkannt werden; die Texte der Oberfläche stehen in src/plugin/ui/i18n.js.

import { fmt } from './units.js';

/** Größe für Namen: "210x297 mm", "8.5x11 in" (mit x). */
export const sizeText = (w, h, unit, sep = 'x') => `${fmt(w, unit)}${sep}${fmt(h, unit)} ${unit}`;

/**
 * Frame-Name:
 *   Format, 1 Seite:         "A4 | 210x297 mm"
 *   eigene Werte:            "Custom | 148x210 mm"
 *   mehrere Seiten:          "1 | Custom | 210x297 mm" (ein Format mit geänderter Seitenzahl heißt Custom)
 *   eigene Vorlage:          "<Name der Vorlage> | 148x210 mm"
 */
export function frameName({ presetLabel, w, h, unit, pages, index }) {
  const size = sizeText(w, h, unit);
  const label = pages > 1 && presetLabel && !presetLabel.custom ? 'Custom' : presetLabel ? presetLabel.name : 'Custom';
  return pages > 1 ? `${index + 1} | ${label} | ${size}` : `${label} | ${size}`;
}

/** Namensvorschlag beim Speichern einer Format-Vorlage: "Custom 148x210 mm" (die Oberfläche ersetzt "Custom"). */
export const docPresetSuggestion = (w, h, unit) => `Custom ${sizeText(w, h, unit)}`;

/** Natürliche Sortierung: "Page 2" vor "Page 10". */
export const naturalCompare = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });

/**
 * Exportreihenfolge:
 *   name: natürlich nach Name; ltr: nach x, bei gleichem x nach y; ttb: nach y, bei gleicher Höhe nach x
 * frames: [{ name, x, y }]
 */
export function orderFrames(frames, order = 'name') {
  const f = [...frames];
  if (order === 'ltr') return f.sort((a, b) => a.x - b.x || a.y - b.y);
  if (order === 'ttb') return f.sort((a, b) => a.y - b.y || a.x - b.x);
  return f.sort((a, b) => naturalCompare(a.name, b.name));
}
