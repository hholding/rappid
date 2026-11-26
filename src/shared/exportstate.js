// Zustand des Export-Tabs: Preset -> Einstellungen -> Umwandlungsoptionen.
// Abschnitte: Ausgabe, Farbumwandlung (an/aus), PDF-Standard (an/aus), Bilder verkleinern (an/aus).

import { EXPORT_PRESETS, GRAY_PROFILE } from '../convert/presets.js';

export const DEFAULT_EXPORT_STATE = {
  presetId: 'basic', exportAs: 'single', order: 'name',
  colorConversion: false, color: 'cmyk', profile: 'eciCMYK_v2.icc', collection: null, black: 'textAndLines',
  conformance: false, pdfx4: true, trimBoxes: true, cropToTrim: false, illustrator: false, rescale: true,
  downsampling: false, maxDpi: 300,
};

/** Einstellungen aus einem eingebauten oder eigenen Preset. */
export function stateFromPreset(preset, base = DEFAULT_EXPORT_STATE) {
  if (preset.state) return { ...base, ...preset.state, presetId: preset.id }; // eigene Vorlage: gespeicherter Zustand
  const cmykOrGray = preset.color === 'cmyk' || preset.color === 'gray';
  return {
    ...base,
    presetId: preset.id,
    exportAs: preset.exportAs || 'single',
    colorConversion: cmykOrGray,
    color: cmykOrGray ? preset.color : base.color,
    profile: preset.color === 'cmyk' ? preset.profile : base.profile,
    collection: null,
    black: preset.black || base.black,
    conformance: !!(preset.pdfx4 || preset.trimBoxes),
    pdfx4: preset.pdfx4 ?? base.pdfx4,
    trimBoxes: preset.trimBoxes ?? base.trimBoxes,
    cropToTrim: false,
    illustrator: false,
    downsampling: !!preset.maxDpi,
    maxDpi: preset.maxDpi || base.maxDpi,
  };
}

const KEYS = ['exportAs', 'colorConversion', 'color', 'profile', 'collection', 'black', 'conformance', 'pdfx4', 'trimBoxes', 'cropToTrim', 'illustrator', 'downsampling', 'maxDpi'];

/** Weicht der Zustand von der gewählten Vorlage ab? Dann zeigt die Oberfläche "angepasst". */
export function isModified(state, preset) {
  if (!preset) return true;
  const ref = stateFromPreset(preset, state);
  const relevant = (s, k) => {
    if (!s.colorConversion && ['color', 'profile', 'collection', 'black'].includes(k)) return null;
    if (s.color !== 'cmyk' && ['profile', 'collection', 'black'].includes(k)) return null;
    if (!s.conformance && ['pdfx4', 'trimBoxes', 'cropToTrim', 'illustrator'].includes(k)) return null;
    if (!s.downsampling && k === 'maxDpi') return null;
    return s[k];
  };
  return KEYS.some((k) => relevant(state, k) !== relevant(ref, k));
}

/** Umwandlungsoptionen für convert.js / job.js. collections: [{name, maps}] */
export function optionsFromState(s, collections = []) {
  const color = s.colorConversion ? s.color : 'rgb';
  const coll = color === 'cmyk' && s.collection ? collections.find((c) => c.name === s.collection) : null;
  return {
    exportAs: s.exportAs,
    color,
    profileName: color === 'cmyk' ? s.profile : color === 'gray' ? GRAY_PROFILE.file : undefined,
    pdfx4: s.conformance && s.pdfx4,
    trimBoxes: s.conformance && s.trimBoxes,
    cropToTrim: s.conformance && s.cropToTrim,
    illustrator: s.conformance && s.illustrator,
    maxDpi: s.downsampling ? s.maxDpi : null,
    customColors: coll ? coll.maps : [],
    black: color === 'cmyk' || color === 'gray' ? s.black : 'original',
    rescale: s.rescale,
  };
}

