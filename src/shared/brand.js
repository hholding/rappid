// Speicherschlüssel. Sie sind technische Kennungen und bleiben bei einer Umbenennung gleich (der angezeigte Name steht
// nur in src/config.js). Die Schlüssel der Vorgängerversion werden weiter gelesen, damit Dateien und Einstellungen bleiben.
import { CONFIG } from '../config.js';

export const PRODUCT = CONFIG.NAME;
export const PLUGIN_DATA_KEY = 'rappid';
export const LEGACY_PLUGIN_DATA_KEYS = ['haas'];
export const STORE_PREFIX = 'rappid:';
export const LEGACY_STORE_PREFIXES = ['haas:'];

/** Plugin-Daten eines Frames lesen (neuer Schlüssel zuerst, dann die alten). */
export function readPluginData(node) {
  for (const k of [PLUGIN_DATA_KEY, ...LEGACY_PLUGIN_DATA_KEYS]) {
    const v = node.getPluginData(k);
    if (v) return v;
  }
  return '';
}
