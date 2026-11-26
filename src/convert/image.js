// Bildhilfen: Pixel lesen (mupdf), herunterrechnen (Flächenmittel), nie hochrechnen.

/** Liest ein Bild-XObject als dichte 8-Bit-Pixel. Rückgabe {w,h,n,pixels,isRGB,isGray,isCMYK}. */
export function readPixels(mupdf, doc, ref) {
  const image = doc.loadImage(ref);
  const pix = image.toPixmap();
  const cs = pix.getColorSpace();
  const w = pix.getWidth(), h = pix.getHeight();
  const nc = pix.getNumberOfComponents();
  const n = nc + (pix.getAlpha() ? 1 : 0);
  const stride = pix.getStride();
  const src = pix.getPixels();
  const pixels = new Uint8Array(w * h * nc);
  for (let y = 0; y < h; y++) {
    if (n === nc && stride === w * nc) { pixels.set(src.subarray(y * stride, (y + 1) * stride), y * w * nc); continue; }
    for (let x = 0; x < w; x++) for (let k = 0; k < nc; k++) pixels[(y * w + x) * nc + k] = src[y * stride + x * n + k];
  }
  const res = { w, h, n: nc, pixels, isRGB: !!cs && cs.isRGB(), isGray: !!cs && cs.isGray(), isCMYK: !!cs && cs.isCMYK() };
  pix.destroy();
  image.destroy();
  return res;
}

/** Flächenmittel-Verkleinerung (Box-Filter mit Bruchteilen), getrennt nach Zeilen und Spalten. */
export function resample(src, w, h, n, tw, th) {
  if (tw >= w && th >= h) return src;
  tw = Math.max(1, Math.min(w, tw));
  th = Math.max(1, Math.min(h, th));
  const tmp = new Float32Array(tw * h * n);
  const sx = w / tw;
  for (let x = 0; x < tw; x++) {
    const x0 = x * sx, x1 = x0 + sx;
    const i0 = Math.floor(x0), i1 = Math.min(w, Math.ceil(x1));
    for (let i = i0; i < i1; i++) {
      const wgt = (Math.min(x1, i + 1) - Math.max(x0, i)) / sx;
      if (wgt <= 0) continue;
      for (let y = 0; y < h; y++) {
        const s = (y * w + i) * n, d = (y * tw + x) * n;
        for (let k = 0; k < n; k++) tmp[d + k] += src[s + k] * wgt;
      }
    }
  }
  const out = new Float32Array(tw * th * n);
  const sy = h / th;
  for (let y = 0; y < th; y++) {
    const y0 = y * sy, y1 = y0 + sy;
    const j0 = Math.floor(y0), j1 = Math.min(h, Math.ceil(y1));
    for (let j = j0; j < j1; j++) {
      const wgt = (Math.min(y1, j + 1) - Math.max(y0, j)) / sy;
      if (wgt <= 0) continue;
      const s = j * tw * n, d = y * tw * n;
      for (let k = 0; k < tw * n; k++) out[d + k] += tmp[s + k] * wgt;
    }
  }
  const res = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) res[i] = Math.min(255, Math.max(0, Math.round(out[i])));
  return res;
}
