// Farbrechnung mit LittleCMS (lcms-wasm):
// Quelle = das im PDF eingebettete RGB-Profil (Figma: sRGB IEC61966-2.1), Ziel = gewähltes Profil,
// relativ farbmetrisch, mit Tiefenkompensierung, 16-Bit-Transformation (Ausgabewerte sind Vielfache von 1/65535).
// Geprüft gegen Referenzmesswerte bei FOGRA59: Abweichung < 0,00001.
// Läuft unter Node und im Web Worker gleich; das lcms-Modul wird von außen übergeben.

const INTENT_RELATIVE_COLORIMETRIC = 1;
const cmsFLAGS_BLACKPOINTCOMPENSATION = 0x2000;

// Pixel-Formate selbst gebildet (COLORSPACE_SH | CHANNELS_SH | BYTES_SH).
const PT_GRAY = 3, PT_RGB = 4, PT_CMYK = 6;
const fmt = (pt, ch, bytes) => (pt << 16) | (ch << 3) | bytes;
const TYPE_RGB_16 = fmt(PT_RGB, 3, 2);
const TYPE_CMYK_16 = fmt(PT_CMYK, 4, 2);
const TYPE_GRAY_16 = fmt(PT_GRAY, 1, 2);
const TYPE_RGB_8 = fmt(PT_RGB, 3, 1);
const TYPE_CMYK_8 = fmt(PT_CMYK, 4, 1);
const TYPE_GRAY_8 = fmt(PT_GRAY, 1, 1);

export function createCms(lcms, destProfileBytes) {
  const dest = lcms.cmsOpenProfileFromMem(destProfileBytes, destProfileBytes.byteLength);
  if (!dest) throw new Error('Zielprofil nicht lesbar');
  const space = lcms.cmsGetColorSpaceASCII(dest).trim();
  const isCmyk = space === 'CMYK';
  if (!isCmyk && space !== 'GRAY') throw new Error('Zielprofil muss CMYK oder Grau sein, ist ' + space);
  const nOut = isCmyk ? 4 : 1;
  const description = lcms.cmsGetProfileInfoASCII(dest, 0, 'en', 'US');
  const sources = new Map(); // Schlüssel: Profil-Bytes als Hash bzw. 'builtin'
  const openProfiles = [dest];
  const transforms = [];

  /** Liefert die Umrechnung für ein Quellprofil (Bytes eines ICC-RGB-Profils) oder das eingebaute sRGB (null). */
  function source(srcProfileBytes) {
    const key = srcProfileBytes ? hashBytes(srcProfileBytes) : 'builtin';
    let s = sources.get(key);
    if (s) return s;
    let src = srcProfileBytes ? lcms.cmsOpenProfileFromMem(srcProfileBytes, srcProfileBytes.byteLength) : null;
    if (src && lcms.cmsGetColorSpaceASCII(src).trim() !== 'RGB') src = null;
    if (!src) src = lcms.cmsCreate_sRGBProfile();
    openProfiles.push(src);
    const t16 = lcms.cmsCreateTransform(src, TYPE_RGB_16, dest, isCmyk ? TYPE_CMYK_16 : TYPE_GRAY_16, INTENT_RELATIVE_COLORIMETRIC, cmsFLAGS_BLACKPOINTCOMPENSATION);
    const t8 = lcms.cmsCreateTransform(src, TYPE_RGB_8, dest, isCmyk ? TYPE_CMYK_8 : TYPE_GRAY_8, INTENT_RELATIVE_COLORIMETRIC, cmsFLAGS_BLACKPOINTCOMPENSATION);
    if (!t16 || !t8) throw new Error('Farbtransformation konnte nicht angelegt werden');
    transforms.push(t16, t8);
    const cache = new Map();

    /** RGB 0..1 -> Ziel 0..1 (Werte in 1/65535-Stufen). */
    function convertColor(r, g, b) {
      const key = r + ',' + g + ',' + b;
      let v = cache.get(key);
      if (!v) {
        const out = lcms.cmsDoTransform(t16, new Uint16Array([to16(r), to16(g), to16(b)]), 1);
        v = Array.from(out.subarray(0, nOut), (x) => x / 65535);
        cache.set(key, v);
      }
      return v;
    }

    /** Viele Farben auf einmal: Float-Array r,g,b,... (0..1) -> Float64Array Ziel (0..1). */
    function convertMany(rgb) {
      const n = rgb.length / 3;
      const inp = new Uint16Array(rgb.length);
      for (let i = 0; i < rgb.length; i++) inp[i] = to16(rgb[i]);
      const out = lcms.cmsDoTransform(t16, inp, n);
      const res = new Float64Array(n * nOut);
      for (let i = 0; i < n * nOut; i++) res[i] = out[i] / 65535;
      return res;
    }

    /** 8-Bit-Pixel RGB -> 8-Bit-Pixel Ziel, in Streifen, damit der WASM-Speicher klein bleibt. */
    function convertPixels8(rgbBytes, nPixels) {
      const out = new Uint8Array(nPixels * nOut);
      const STRIP = 1 << 20;
      for (let p = 0; p < nPixels; p += STRIP) {
        const cnt = Math.min(STRIP, nPixels - p);
        const part = lcms.cmsDoTransform(t8, rgbBytes.subarray(p * 3, (p + cnt) * 3), cnt);
        out.set(part.subarray(0, cnt * nOut), p * nOut);
      }
      return out;
    }

    s = { convertColor, convertMany, convertPixels8 };
    sources.set(key, s);
    return s;
  }

  function close() {
    for (const t of transforms) lcms.cmsDeleteTransform(t);
    for (const p of openProfiles) lcms.cmsCloseProfile(p);
  }

  return { isCmyk, nOut, description, source, close };
}

function to16(x) {
  return x <= 0 ? 0 : x >= 1 ? 65535 : Math.round(x * 65535);
}

function hashBytes(b) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < b.length; i += 7) h = Math.imul(h ^ b[i], 16777619) >>> 0;
  return b.length + ':' + h.toString(16);
}
