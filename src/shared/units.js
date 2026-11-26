// Einheiten: Figma rechnet mit 72 px je Zoll (1 px = 1 pt im PDF).

export const PX_PER_IN = 72;
export const MM_PER_IN = 25.4;

export function toPx(v, unit) {
  if (unit === 'px') return v;
  if (unit === 'in') return v * PX_PER_IN;
  if (unit === 'mm') return (v / MM_PER_IN) * PX_PER_IN;
  throw new Error('Unbekannte Einheit ' + unit);
}

export function fromPx(px, unit) {
  if (unit === 'px') return px;
  if (unit === 'in') return px / PX_PER_IN;
  if (unit === 'mm') return (px / PX_PER_IN) * MM_PER_IN;
  throw new Error('Unbekannte Einheit ' + unit);
}

/** Wert von einer Einheit in die andere, ungerundet (für den inneren Zustand; gerundet wird nur in der Anzeige). */
export const convertExact = (v, from, to) => fromPx(toPx(v, from), to);

/** Wert von einer Einheit in die andere, gerundet wie in der Oberfläche (in: 3 Stellen, mm: 2, px: 1). */
export function convert(v, from, to) {
  return round(fromPx(toPx(v, from), to), to);
}

export function round(v, unit) {
  const d = unit === 'in' ? 3 : unit === 'mm' ? 2 : 1;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

/** Zahl ohne überflüssige Nullen, für Namen und Anzeige ("210", "8.5", "0.125"). */
export function fmt(v, unit = 'mm') {
  const r = round(v, unit);
  return String(r);
}
