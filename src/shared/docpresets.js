// Eingebaute Formate (Maße in der jeweiligen Einheit), Vorbelegungen je Einheit und Skalierungsstufen.
// label ist der Name auf der Arbeitsfläche (Frame-Name, bleibt stabil); die Anzeige steht in src/plugin/ui/i18n.js.

export const DOC_PRESETS = [
  { id: 'letter', label: 'Letter', w: 8.5, h: 11, unit: 'in', group: 'ansi' },
  { id: 'half-letter', label: 'Half Letter', w: 5.5, h: 8.5, unit: 'in', group: 'ansi' },
  { id: 'govt-letter', label: 'Govt. Letter', w: 8, h: 10, unit: 'in', group: 'ansi' },
  { id: 'legal', label: 'Legal', w: 8.5, h: 14, unit: 'in', group: 'ansi' },
  { id: 'junior-legal', label: 'Junior Legal', w: 5, h: 8, unit: 'in', group: 'ansi' },
  { id: 'govt-legal', label: 'Govt. Legal', w: 8.5, h: 13, unit: 'in', group: 'ansi' },
  { id: 'ledger', label: 'Ledger', w: 11, h: 17, unit: 'in', group: 'ansi' },
  { id: 'a1', label: 'A1', w: 594, h: 841, unit: 'mm', group: 'iso' },
  { id: 'a2', label: 'A2', w: 420, h: 594, unit: 'mm', group: 'iso' },
  { id: 'a3', label: 'A3', w: 297, h: 420, unit: 'mm', group: 'iso' },
  { id: 'a4', label: 'A4', w: 210, h: 297, unit: 'mm', group: 'iso' },
  { id: 'a5', label: 'A5', w: 148, h: 210, unit: 'mm', group: 'iso' },
  { id: 'a6', label: 'A6', w: 105, h: 148, unit: 'mm', group: 'iso' },
  { id: 'business-card', label: 'Business Card', w: 3.5, h: 2, unit: 'in', group: 'misc' },
  { id: 'post-card', label: 'Post Card', w: 7, h: 5, unit: 'in', group: 'misc' },
  { id: 'poster', label: 'Poster', w: 24, h: 36, unit: 'in', group: 'misc' },
];

/** Vorbelegungen je Einheit: Ränder, Beschnitt, Schnittmarken. */
export const DEFAULTS = {
  in: { margin: 0.5, bleed: 0.125, weight: 0.5, offset: 0.125, length: 0.125 },
  mm: { margin: 6, bleed: 3, weight: 0.5, offset: 3, length: 3 },
};

/** Skalierungsstufen: 1× sowie 144, 150, 288 und 300 ppi. */
export const SCALE_FACTORS = [{ value: 1 }, { value: 2 }, { value: 150 / 72 }, { value: 4 }, { value: 300 / 72 }];

export const presetById = (id) => DOC_PRESETS.find((p) => p.id === id);
