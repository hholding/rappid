// Export-Vorlagen und ICC-Profile. file = Dateiname des Profils (wird auch als OutputCondition geschrieben).

/** 25 Profile in drei Gruppen. file = Dateiname (wird auch als OutputCondition geschrieben). */
export const PROFILES = [
  { group: 'North America', label: 'GRACoL 2013', file: 'GRACoL2013_CRPC6.icc' },
  { group: 'North America', label: 'GRACoL 2013 Uncoated', file: 'GRACoL2013UNC_CRPC3.icc' },
  { group: 'North America', label: 'SWOP 2013C3', file: 'SWOP2013C3_CRPC5.icc' },
  { group: 'North America', label: 'SWOP 2013C5', file: 'SWOP2013C5.icc' },
  { group: 'North America', label: 'GRACoL 2006', file: 'GRACoL2006_Coated1v2.icc' },
  { group: 'North America', label: 'SWOP 2006 Grade #3', file: 'SWOP2006_Coated3v2.icc' },
  { group: 'North America', label: 'SWOP 2006 Grade #5', file: 'SWOP2006_Coated5v2.icc' },
  { group: 'North America', label: 'Generic CMYK', file: 'generic_cmyk.icc' },
  { group: 'Europe / International', label: 'FOGRA59 (eciCMYK_v2)', file: 'eciCMYK_v2.icc', default: true },
  { group: 'Europe / International', label: 'PSO Coated v3 [FOGRA 51]', file: 'PSOcoated_v3.icc' },
  { group: 'Europe / International', label: 'PSO Uncoated v3 [FOGRA 52]', file: 'PSOuncoated_v3_FOGRA52.icc' },
  { group: 'Europe / International', label: 'PSO Uncoated [FOGRA47]', file: 'PSO_Uncoated_ISO12647_eci.icc' },
  { group: 'Europe / International', label: 'FOGRA47 300%', file: 'Uncoated_Fogra47L_VIGC_300.icc' },
  { group: 'Europe / International', label: 'FOGRA47 260%', file: 'Uncoated_Fogra47L_VIGC_260.icc' },
  { group: 'Europe / International', label: 'ISO Coated v2 300% [FOGRA39]', file: 'ISOcoated_v2_300_eci.icc' },
  { group: 'Europe / International', label: 'ISO Coated v2 [FOGRA39]', file: 'ISOcoated_v2_eci.icc' },
  { group: 'Europe / International', label: 'FOGRA39 300%', file: 'Coated_Fogra39L_VIGC_300.icc' },
  { group: 'Europe / International', label: 'FOGRA39 260%', file: 'Coated_Fogra39L_VIGC_260.icc' },
  { group: 'Europe / International', label: 'Coated FOGRA39', file: 'CoatedFOGRA39.icc' },
  { group: 'Japan', label: 'Japan Color 2011', file: 'JapanColor2011Coated.icc' },
  // Adobe-Profile (Dateinamen wie in Adobes Profilpaket)
  { group: 'Japan', label: 'Japan Color 2001 Coated', file: 'JapanColor2001Coated.icc' },
  { group: 'Japan', label: 'Japan Color 2001 Uncoated', file: 'JapanColor2001Uncoated.icc' },
  { group: 'Japan', label: 'Japan Color 2002 Newspaper', file: 'JapanColor2002Newspaper.icc' },
  { group: 'Japan', label: 'Japan Color 2003 Web Coated', file: 'JapanColor2003WebCoated.icc' },
  { group: 'Japan', label: 'Japan Web Coated (Ad)', file: 'JapanWebCoated.icc' },
];

/** Fest ins Plugin gebündelte Profile (Build, Website, Lizenzen). */
export const BUNDLED_PROFILES = ['eciCMYK_v2.icc', 'GRACoL2013_CRPC6.icc', 'JapanColor2011Coated.icc', 'default_gray.icc'];

/** Graustufen-Profil: Artifex sGray aus Ghostscript (AGPL-3.0, frei weitergebbar), Grauwerte ohne Tonwertzuwachs-Ausgleich. */
export const GRAY_PROFILE = { label: 'sGray', file: 'default_gray.icc' };

const printReady = { exportAs: 'single', pdfx4: true, trimBoxes: true, cropToTrim: false, illustrator: false, maxDpi: null };
const web = { exportAs: 'single', color: 'rgb', pdfx4: false, trimBoxes: false, cropToTrim: false, illustrator: false };

/** 11 Export-Vorlagen. label: englischer Name (die Oberfläche übersetzt über i18n.js). Druck-Vorlagen setzen Text und Linien rein schwarz. */
export const EXPORT_PRESETS = [
  { id: 'cmyk-us', category: 'print', label: 'CMYK USA (GRACoL 2013)', ...printReady, color: 'cmyk', profile: 'GRACoL2013_CRPC6.icc', black: 'textAndLines' },
  { id: 'cmyk-eu', category: 'print', label: 'CMYK Europe (FOGRA59)', ...printReady, color: 'cmyk', profile: 'eciCMYK_v2.icc', black: 'textAndLines' },
  { id: 'cmyk-jp', category: 'print', label: 'CMYK Japan (Japan Color 2011)', ...printReady, color: 'cmyk', profile: 'JapanColor2011Coated.icc', black: 'textAndLines' },
  { id: 'gray', category: 'print', label: 'Grayscale for print', ...printReady, color: 'gray', profile: 'default_gray.icc', black: 'original' },
  { id: 'web-original', category: 'screen', label: 'Screen, full resolution', ...web, maxDpi: null },
  { id: 'web-veryhigh', category: 'screen', label: 'Screen, up to 600 dpi', ...web, maxDpi: 600 },
  { id: 'web-high', category: 'screen', label: 'Screen, up to 300 dpi', ...web, maxDpi: 300 },
  { id: 'web-medium', category: 'screen', label: 'Screen, up to 150 dpi', ...web, maxDpi: 150 },
  { id: 'web-low', category: 'screen', label: 'Screen, up to 72 dpi (small)', ...web, maxDpi: 72 },
  { id: 'basic', category: 'basic', label: 'Plain PDF (RGB)', ...web, maxDpi: null },
  { id: 'basic-bulk', category: 'basic', label: 'One PDF per frame (ZIP)', ...web, maxDpi: null, exportAs: 'separate' },
];

export const DOWNSAMPLING = [600, 300, 150, 72];
