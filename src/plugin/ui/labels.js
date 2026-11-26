// Bezeichnungen für die Oberfläche in der gewählten Sprache (Vorlagen, Profile, Zeiten, Zusammenfassungen).
// Die Namen auf der Arbeitsfläche (Frames, Slice, Grids, Marken) kommen weiter aus src/shared und bleiben gleich.
import { t, num } from './i18n.js';
import { EXPORT_PRESETS, PROFILES } from '../../convert/presets.js';
import { DOC_PRESETS, SCALE_FACTORS } from '../../shared/docpresets.js';
import { fmt } from '../../shared/units.js';

const PROFILE_GROUP = { 'North America': 'na', 'Europe / International': 'eu', Japan: 'jp' };
const DOC_GROUP = (p) => p.group;

export const profileName = (file) => (PROFILES.find((p) => p.file === file) || { label: file }).label;
export const exportPresetName = (p) => (EXPORT_PRESETS.includes(p) ? t('preset.' + p.id) : p.label);

/** Einträge der Vorlagen-Auswahl im Export: eingebaute nach Zweck gruppiert, eigene zuletzt. */
export function exportPresetItems(custom) {
  const sub = (p) => (p.color === 'cmyk' ? `PDF/X-4 · ${profileName(p.profile)}` : p.color === 'gray' ? 'PDF/X-4 · sGray' : p.maxDpi ? `RGB · ≤ ${p.maxDpi} dpi` : p.exportAs === 'separate' ? 'RGB · ZIP' : 'RGB');
  return [
    ...EXPORT_PRESETS.map((p) => ({ value: p.id, label: exportPresetName(p), sub: sub(p), group: t('pgroup.' + p.category) })),
    ...custom.map((p) => ({ value: p.id, label: p.label, group: t('pgroup.custom') })),
  ];
}

/** Profile für das Auswahlfeld; nicht gebündelte mit Hinweis, nicht beschaffbare gesperrt. */
export function profileItems(engine, unavailable) {
  return PROFILES.map((p) => {
    const off = unavailable.includes(p.file);
    const suffix = off ? t('profile.unavailable') : engine.isBundled(p.file) ? '' : engine.hasProfile(p.file) ? t('profile.loaded') : t('profile.fromFile');
    return { group: t('profile.group.' + PROFILE_GROUP[p.group]), value: p.file, label: p.label + suffix, disabled: off, title: off ? t('profile.unavailableWhy.' + p.file) : p.file };
  });
}

export const docPresetName = (p) => t('doc.' + p.id, null, p.label);
export const sizeLabel = (w, h, unit) => num(`${fmt(w, unit)} × ${fmt(h, unit)} ${unit}`);

/** Einträge der Format-Auswahl in Anlegen. */
export function docPresetItems(custom) {
  return [
    ...DOC_PRESETS.map((p) => ({ value: p.id, label: docPresetName(p), sub: sizeLabel(p.w, p.h, p.unit), group: t('dgroup.' + DOC_GROUP(p)) })),
    ...custom.map((p) => ({ value: p.id, label: p.label, sub: sizeLabel(p.settings.w, p.settings.h, p.settings.unit), group: t('pgroup.custom') })),
  ];
}

/** Skalierungsstufen (Werte wie bisher, eigene Bezeichnungen). */
export const scaleItems = () => SCALE_FACTORS.map((f) => ({
  value: f.value, label: f.value === 1 ? t('scale.native') : t('scale.factor', { f: num(String(Math.round(f.value * 1000) / 1000)), ppi: Math.round(f.value * 72) }),
}));

export const frameCount = (n) => (n === 1 ? t('common.frame1') : t('common.frames', { n }));

export function statusText(e) {
  const base = t('status.' + e.status, null, e.status);
  return e.progress && !['Completed', 'Failed'].includes(e.status) ? `${base} ${e.progress}` : base;
}

export function relTime(then, now = Date.now()) {
  const s = Math.max(0, Math.round((now - then) / 1000));
  if (s < 60) return t('time.now');
  if (s < 3600) return t('time.min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('time.hour', { n: Math.floor(s / 3600) });
  return t('time.day', { n: Math.floor(s / 86400) });
}

/** Zusammenfassung einer Anlage im Verlauf, z. B. "210 × 297 mm · Ränder · Beschnitt außen · 3 Seiten". */
export function creationText(s) {
  const parts = [sizeLabel(s.w, s.h, s.unit)];
  if (s.marginsOn) parts.push(t('sum.margins'));
  if (s.bleedOn) parts.push(s.bleedMode === 'contain' ? t('sum.bleedIn') : t('sum.bleedOut'));
  if (s.bleedOn && s.cropMarks) parts.push(t('sum.marks'));
  if (s.advancedOn && s.scale !== 1) parts.push(num(String(Math.round(s.scale * 1000) / 1000)) + '×');
  if (s.pages > 1) parts.push(t('sum.pages', { n: s.pages }));
  return parts.join(' · ');
}

/** Art einer vierfarbig gebliebenen Ebene (vom Hauptprogramm auf Deutsch geliefert). */
export function kindText(k) {
  const m = /^Kontur (.+) pt$/.exec(k);
  if (m) return t('kind.strokeW', { w: num(m[1]) });
  return t({ Text: 'kind.text', Linie: 'kind.line', Fläche: 'kind.fill', Kontur: 'kind.stroke' }[k] || 'kind.other', null, k);
}
