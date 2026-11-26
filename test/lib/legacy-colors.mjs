// Testhilfe: schreibt eine Farbsammlung im älteren Sammlungsformat, um den Import zu prüfen.
import { LEGACY_IMPORT_TYPE } from '../../src/convert/colors.js';

export function serializeCollection({ name, maps }, now = new Date()) {
  return JSON.stringify({
    type: LEGACY_IMPORT_TYPE,
    version: '1.0',
    exportedAt: now.toISOString(),
    collection: {
      name,
      colorMaps: maps.map((m) => ({
        srcColor: { r: (m.rgb[0] / 255) * 100, g: (m.rgb[1] / 255) * 100, b: (m.rgb[2] / 255) * 100 },
        dstColor: { c: m.cmyk[0] * 100, m: m.cmyk[1] * 100, y: m.cmyk[2] * 100, k: m.cmyk[3] * 100 },
      })),
    },
  }, null, 2);
}
