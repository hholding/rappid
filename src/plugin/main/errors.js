// Fehler der Figma-API in verständliche Meldungen übersetzen (Deutsch und Englisch). Die rohe Meldung landet in der
// Konsole (Plugins → Development → Show/Hide Console), damit sie für die Fehlersuche erhalten bleibt.
// Die Oberfläche bekommt zusätzlich einen Code und formuliert die Meldung selbst in der gewählten Sprache.

/** Eigene Fehler mit fertiger Meldung und Code (werden nicht umformuliert). */
export class KnownError extends Error {
  constructor(message, code = 'own') { super(message); this.code = code; }
}

const RULES = [
  ['plan', /starter plan|upgrade to|professional|\bplan\b.*(only|limit)|paid plan/i,
    'Der Figma-Tarif dieser Datei erlaubt diesen Schritt nicht (im Starter-Tarif z. B. mehr als 3 Seiten).',
    'This file’s Figma plan does not allow this step (Starter allows at most 3 pages).'],
  ['readonly', /read[- ]?only|view[- ]?only|cannot (be )?edit|no edit access|permission/i,
    'Die Datei ist schreibgeschützt oder es fehlen Bearbeitungsrechte. Bitte eine Datei öffnen, die du bearbeiten darfst.',
    'The file is read-only or you lack edit access. Please open a file you can edit.'],
  ['locked', /locked/i, 'Eine gesperrte Ebene verhindert den Schritt. Bitte die Sperre lösen und erneut versuchen.',
    'A locked layer is in the way. Unlock it and try again.'],
  ['memory', /out of memory|memory/i, 'Figma hat nicht genug Speicher. Bitte weniger Seiten auf einmal bearbeiten oder Figma neu starten.',
    'Figma ran out of memory. Try fewer pages at once or restart Figma.'],
  ['gone', /does not exist|has been removed|node.*(deleted|removed)|not found/i, 'Eine Ebene wurde inzwischen gelöscht oder verschoben. Bitte die Auswahl neu treffen.',
    'A layer was deleted or moved meanwhile. Please select again.'],
  ['font', /font/i, 'Eine Schrift ist nicht verfügbar. Bitte fehlende Schriften in Figma ersetzen und erneut versuchen.',
    'A font is missing. Replace it in Figma and try again.'],
];
const UNKNOWN = {
  de: 'Figma hat einen unerwarteten Fehler gemeldet. Einzelheiten stehen in der Konsole (Plugins → Development → Show/Hide Console).',
  en: 'Figma reported an unexpected error. Details are in the console (Plugins → Development → Show/Hide Console).',
};

/**
 * Meldung für die Oberfläche. action: was gerade versucht wurde, z. B. "Anlegen der Seiten" (in der Sprache lang).
 * Eigene Fehler (KnownError) gehen unverändert durch; Figma-Fehler werden übersetzt.
 */
export function friendlyError(e, action, lang = 'de') {
  const raw = String((e && e.message) || e || 'unknown error');
  if (e instanceof KnownError) return raw;
  try { console.error(`rappid: ${action} failed:`, raw); } catch (_) { /* Konsole fehlt */ }
  const rule = RULES.find(([, re]) => re.test(raw));
  const en = lang === 'en';
  const why = rule ? rule[en ? 3 : 2] : UNKNOWN[en ? 'en' : 'de'];
  return en ? `${action} not possible. ${why}` : `${action} nicht möglich. ${why}`;
}

/** Kennung des Fehlers für die Oberfläche (übersetzt dort in die gewählte Sprache). */
export function errorCode(e) {
  if (e instanceof KnownError) return e.code;
  const raw = String((e && e.message) || e || '');
  const rule = RULES.find(([, re]) => re.test(raw));
  return rule ? rule[0] : 'unknown';
}

/** Was eine Nachricht der Oberfläche gerade tut (für die Meldung). */
export const ACTIONS = {
  init: 'Laden der Einstellungen', store: 'Speichern der Einstellungen', export: 'Export', create: 'Anlegen der Seiten',
  'review-dpi': 'DPI-Prüfung', 'review-preflight': 'Preflight', zoom: 'Springen zur Ebene', selftest: 'Selbsttest Create',
};
export const ACTIONS_EN = {
  init: 'Loading settings', store: 'Saving settings', export: 'Export', create: 'Creating pages',
  'review-dpi': 'Resolution check', 'review-preflight': 'Print check', zoom: 'Jumping to layer', selftest: 'Self-test',
};
