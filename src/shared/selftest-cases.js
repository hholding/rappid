// Varianten für den Selbsttest und die Tests von Anlegen, mit unabhängig nachgerechneten Sollwerten.
// Genutzt vom Node-Test (nachgestellte Figma-API) und vom Selbsttest im echten Figma.

const mm = (v) => (v * 72) / 25.4;
const bleedAll = (v) => ({ top: v, bottom: v, left: v, right: v });
const base = { unit: 'mm', pages: 1, marginsOn: false, margins: bleedAll(6), bleedOn: false, bleed: bleedAll(3), bleedMode: 'expand', cropMarks: false, weight: 0.5, offset: 3, length: 3, advancedOn: false, scale: 1, presetLabel: null };

/** Erwartete Lage der 8 Marken (relativ zum Frame) aus Endformat, Offset, Länge. */
function markBoxes(t, O, L) {
  const r = t.x + t.width, b = t.y + t.height;
  return {
    'Mark (TLH)': { x: t.x - O - L, y: t.y, w: L, h: 0 }, 'Mark (TLV)': { x: t.x, y: t.y - O - L, w: 0, h: L },
    'Mark (TRH)': { x: r + O, y: t.y, w: L, h: 0 }, 'Mark (TRV)': { x: r, y: t.y - O - L, w: 0, h: L },
    'Mark (BLH)': { x: t.x - O - L, y: b, w: L, h: 0 }, 'Mark (BLV)': { x: t.x, y: b + O, w: 0, h: L },
    'Mark (BRH)': { x: r + O, y: b, w: L, h: 0 }, 'Mark (BRV)': { x: r, y: b + O, w: 0, h: L },
  };
}
const MARK_NAMES = ['Mark (BLH)', 'Mark (BLV)', 'Mark (BRH)', 'Mark (BRV)', 'Mark (TLH)', 'Mark (TLV)', 'Mark (TRH)', 'Mark (TRV)'];

export const SELFTEST_CASES = [
  {
    title: 'A: Preset A4',
    settings: { ...base, w: 210, h: 297, presetLabel: { name: 'A4' } },
    expect: { pages: 1, names: ['A4 | 210x297 mm'], width: 595.276, height: 841.89, scale: 1, grids: 0, gridKey: null, marks: null,
      slice: { name: 'Trimbox', x: 0, y: 0, width: 595.276, height: 841.89 } },
  },
  {
    title: 'B: A4, 3 Seiten, Rand 10 mm, Beschnitt 3 mm',
    settings: { ...base, w: 210, h: 297, pages: 3, presetLabel: { name: 'A4' }, marginsOn: true, margins: bleedAll(10), bleedOn: true, bleed: bleedAll(3) },
    expect: { pages: 3, names: ['1 | Custom | 210x297 mm', '2 | Custom | 210x297 mm', '3 | Custom | 210x297 mm'], width: mm(216), height: mm(303), scale: 1, grids: 8, gridKey: 'B', marks: null,
      slice: { name: 'Trimbox', x: mm(3), y: mm(3), width: mm(210), height: mm(297) } },
  },
  {
    title: 'C: A5, ungleicher Beschnitt 3/5/2/4 mm, Schnittmarken Offset 3, Länge 7',
    settings: { ...base, w: 148, h: 210, bleedOn: true, bleed: { top: 3, bottom: 5, left: 2, right: 4 }, cropMarks: true, offset: 3, length: 7 },
    expect: { pages: 1, names: ['Custom | 148x210 mm'], width: mm(160), height: mm(224), scale: 1, grids: 8, gridKey: 'C',
      slice: { name: 'Trimbox', x: mm(5), y: mm(6), width: mm(148), height: mm(210) },
      marks: { names: MARK_NAMES, weight: 0.5, boxes: markBoxes({ x: mm(5), y: mm(6), width: mm(148), height: mm(210) }, mm(3), mm(7)) } },
  },
  {
    title: 'D: A5 Contain, Beschnitt 2/4/6/8 mm, Offset 5 -> Endformat 124 x 194 mm',
    settings: { ...base, w: 148, h: 210, bleedOn: true, bleed: { top: 2, bottom: 4, left: 6, right: 8 }, bleedMode: 'contain', cropMarks: true, offset: 5, length: 3 },
    expect: { pages: 1, names: ['Custom | 148x210 mm'], width: mm(148), height: mm(210), scale: 1, grids: 8, gridKey: 'D',
      slice: { name: 'Visible Area (Trimbox)', x: mm(11), y: mm(7), width: mm(124), height: mm(194) },
      marks: { names: MARK_NAMES, weight: 0.5, boxes: markBoxes({ x: mm(11), y: mm(7), width: mm(124), height: mm(194) }, mm(5), mm(3)) } },
  },
  {
    title: 'E: 148 x 210 mm, Scale Factor 2.0x, Beschnitt 3 mm, Schnittmarken',
    settings: { ...base, w: 148, h: 210, bleedOn: true, bleed: bleedAll(3), cropMarks: true, offset: 3, length: 3, advancedOn: true, scale: 2 },
    expect: { pages: 1, names: ['Custom | 148x210 mm'], width: mm(320), height: mm(444), scale: 2, grids: 8, gridKey: 'E',
      slice: { name: 'Trimbox', x: mm(12), y: mm(12), width: mm(296), height: mm(420) },
      // Strichstärke mal Faktor (0,5 pt bei 1×)
      marks: { names: MARK_NAMES, weight: 1, boxes: markBoxes({ x: mm(12), y: mm(12), width: mm(296), height: mm(420) }, mm(6), mm(6)) } },
  },
];
