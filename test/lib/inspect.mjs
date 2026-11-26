// Prüfwerkzeuge für die Abnahmetests: liest PDFs mit mupdf unabhängig vom Umwandler aus.
import { streamBytes, rawStreamBytes } from '../../src/convert/mu.js';
import * as mupdf from 'mupdf';
import { compileFunction, numArray } from '../../src/convert/functions.js';
import { parseContent } from '../../src/convert/content.js';

export const open = (bytes) => mupdf.PDFDocument.openDocument(bytes, 'application/pdf');

// mupdf.js 1.28.6 verpackt in den Device-Rückrufen fill_image/fill_shade/fill_image_mask geliehene Zeiger ohne keep;
// der Wrapper würde sie bei der Speicherbereinigung freigeben (Doppel-Free, 'memory access out of bounds').
// Daher die Wrapper aus der Freigabe-Registry abmelden: sie bleiben geliehen.
const borrow = (x) => { x?.constructor?._finalizer?.unregister(x); return x; };

/** Malbefehle in Reihenfolge mit wirksamer Farbe (mupdf spielt die Seiten ab). Bilder mit Pixeldaten. */
export function paintEvents(bytes, { withPixels = false } = {}) {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf');
  const ev = [];
  const maskStack = []; // true = Luminanz, false = Alpha
  let mask = 0;
  const cs = (c) => (c ? c.getName() : '-');
  const push = (kind, c, col, alpha, extra = {}) => ev.push({ kind, cs: cs(c), color: col ? [...col] : [], alpha, inMask: mask > 0, maskType: mask > 0 ? (maskStack.includes(true) ? 'luminosity' : 'alpha') : null, ...extra });
  const dev = new mupdf.Device({
    fillPath(p, eo, ctm, c, col, a) { push('fillPath', c, col, a); },
    strokePath(p, s, ctm, c, col, a) { push('strokePath', c, col, a); },
    fillText(t, ctm, c, col, a) { push('fillText', c, col, a); },
    strokeText(t, s, ctm, c, col, a) { push('strokeText', c, col, a); },
    clipText() {}, clipStrokeText() {}, ignoreText() {}, clipImageMask(img) { borrow(img); },
    fillShade(sh, ctm, a) { borrow(sh); push('fillShade', null, null, a); },
    fillImage(img, ctm, a) {
      borrow(img);
      const extra = { w: img.getWidth(), h: img.getHeight(), imgCs: cs(img.getColorSpace()) };
      if (withPixels) {
        const pix = img.toPixmap();
        extra.n = pix.getNumberOfComponents();
        extra.pixels = Uint8Array.from(pix.getPixels());
        extra.stride = pix.getStride();
      }
      push('fillImage', img.getColorSpace(), null, a, extra);
    },
    fillImageMask(img, ctm, c, col, a) { borrow(img); push('fillImageMask', c, col, a); },
    beginMask(area, luminosity) { mask++; maskStack.push(!!luminosity); },
    endMask() { mask--; maskStack.pop(); },
  });
  for (let i = 0; i < doc.countPages(); i++) { const pg = doc.loadPage(i); pg.run(dev, mupdf.Matrix.identity); pg.destroy(); }
  dev.close();
  dev.destroy();
  doc.destroy();
  return ev;
}

/** Alle vom Trailer erreichbaren Objekte; Teilbäume unter ExtGState /SMask (Luminanz-Masken) werden als Maske markiert. */
export function reachable(doc) {
  const normal = new Set(), maskOnly = new Set();
  const seen = new Set();
  const walk = (obj, inMask) => {
    if (obj.isIndirect()) {
      const n = obj.asIndirect();
      const key = n + (inMask ? 'm' : 'n');
      if (seen.has(key)) return;
      seen.add(key);
      (inMask ? maskOnly : normal).add(n);
    }
    const r = obj.resolve();
    if (r.isArray()) r.forEach((v) => walk(v, inMask));
    else if (r.isDictionary() || obj.isStream()) r.forEach((v, k) => walk(v, inMask || k === 'SMask' && v.resolve().isDictionary() && !v.resolve().get('G').isNull()));
  };
  walk(doc.getTrailer(), false);
  for (const n of normal) maskOnly.delete(n);
  return { normal, maskOnly };
}

/** Findet RGB-Farbräume und RGB-Farboperatoren in Objekten außerhalb von Masken. */
export function findRgb(bytes) {
  const doc = open(bytes);
  const { normal } = reachable(doc);
  const hits = [];
  for (const n of normal) {
    const o = doc.newIndirect(n);
    const r = o.resolve();
    const txt = r.toString();
    if (/\/DeviceRGB|\/CalRGB/.test(txt)) hits.push(n + ': ' + txt.slice(0, 120));
    if (r.isArray() && r.length === 2 && r.get(0).isName() && r.get(0).asName() === 'ICCBased' && r.get(1).resolve().get('N').asNumber() === 3) hits.push(n + ': ICCBased RGB');
    if (/\/ICCBased\s*\d+ 0 R/.test(txt)) {
      for (const m of txt.matchAll(/\/ICCBased\s*(\d+) 0 R/g)) if (doc.newIndirect(+m[1]).resolve().get('N').asNumber() === 3) hits.push(n + ': ICCBased RGB in ' + txt.slice(0, 80));
    }
    if (o.isStream() && !/\/Subtype\s*\/Image|\/Length1|\/N \d|\/FunctionType|\/Type\s*\/(Metadata|XRef)/.test(txt)) {
      const d = streamBytes(o);
      if (d.length && d.length < 20e6) {
        for (const op of parseContent(d)) if (op.op === 'rg' || op.op === 'RG') { hits.push(n + ': Operator ' + op.op); break; }
      }
    }
  }
  return hits;
}

/** Textoperatoren und Schriften. */
export function textInfo(bytes) {
  const doc = open(bytes);
  const { normal } = reachable(doc);
  let bt = 0, show = 0;
  const fonts = [];
  for (const n of normal) {
    const o = doc.newIndirect(n);
    const r = o.resolve();
    if (r.isDictionary() && r.get('Type').isName() && r.get('Type').asName() === 'Font') {
      const sub = r.get('Subtype').asName();
      let embedded = sub === 'Type3';
      const fd = sub === 'Type0' ? r.get('DescendantFonts').get(0).resolve().get('FontDescriptor') : r.get('FontDescriptor');
      if (!fd.isNull()) embedded = embedded || ['FontFile', 'FontFile2', 'FontFile3'].some((k) => !fd.resolve().get(k).isNull());
      fonts.push({ n, sub, embedded });
    }
  }
  // alle Inhaltsströme außerhalb von Masken: Seiteninhalte und Formulare (manche Werkzeuge verpacken Seiten in Formulare)
  const streams = new Set();
  for (let i = 0; i < doc.countPages(); i++) {
    const c = doc.findPage(i).get('Contents');
    if (c.resolve().isArray()) c.resolve().forEach((x) => streams.add(x.asIndirect())); else streams.add(c.asIndirect());
  }
  for (const n of normal) { const r = doc.newIndirect(n).resolve(); if (r.isDictionary() && r.get('Subtype').isName() && r.get('Subtype').asName() === 'Form') streams.add(n); }
  for (const n of streams) for (const op of parseContent(streamBytes(doc.newIndirect(n)))) {
    if (op.op === 'BT') bt++;
    if (["Tj", "TJ", "'", '"'].includes(op.op)) show++;
  }
  return { bt, show, fonts };
}

/** Seitenboxen. */
export function pageBoxes(bytes) {
  const doc = open(bytes);
  const out = [];
  for (let i = 0; i < doc.countPages(); i++) {
    const p = doc.findPage(i);
    const b = {};
    for (const k of ['MediaBox', 'CropBox', 'BleedBox', 'TrimBox']) { const v = p.getInheritable(k); b[k] = v.isNull() ? null : numArray(v); }
    out.push(b);
  }
  return out;
}

/** OutputIntent, Info, XMP, Version. */
export function pdfxInfo(bytes) {
  const doc = open(bytes);
  const tr = doc.getTrailer();
  const cat = tr.get('Root').resolve();
  const info = tr.get('Info').resolve();
  const s = (o) => (o.isNull() ? null : o.isName() ? o.asName() : o.asString());
  const ois = cat.get('OutputIntents');
  let oi = null;
  if (!ois.isNull() && ois.resolve().length) {
    const o = ois.resolve().get(0).resolve();
    const prof = o.get('DestOutputProfile');
    const pb = prof.isNull() ? null : streamBytes(prof);
    let desc = null;
    if (pb) { const t = new TextDecoder('latin1').decode(pb.subarray(0, Math.min(pb.length, 400000))); const m = /desc.{8}(.{1,80}?)\0/s.exec(t.slice(128 + 12 * new DataView(pb.buffer, pb.byteOffset).getUint32(128))); desc = m ? m[1] : null; }
    oi = { S: s(o.get('S')), id: s(o.get('OutputConditionIdentifier')), cond: s(o.get('OutputCondition')), info: s(o.get('Info')), N: prof.isNull() ? null : prof.resolve().get('N').asNumber(), profileBytes: pb ? pb.length : 0, profileSpace: pb ? new TextDecoder().decode(pb.subarray(16, 20)) : null };
  }
  const md = cat.get('Metadata');
  const xmp = md.isNull() ? '' : new TextDecoder().decode(streamBytes(md));
  return {
    version: new TextDecoder().decode(bytes.subarray(0, 8)),
    outputIntent: oi,
    pdfxVersion: s(info.get('GTS_PDFXVersion')),
    trapped: s(info.get('Trapped')),
    title: s(info.get('Title')),
    xmp,
  };
}

/** Alle Verläufe (Shading-Muster und sh-Ressourcen) mit Farbraum und abgetasteter Farbkurve. */
export function shadings(bytes, samples = 201) {
  const doc = open(bytes);
  const out = [];
  const seen = new Set();
  const visitRes = (res) => {
    if (!res || res.isNull()) return;
    const pats = res.resolve().get('Pattern');
    if (!pats.isNull()) pats.resolve().forEach((p) => {
      const pr = p.resolve();
      if (pr.get('PatternType').asNumber() !== 2) return;
      add(pr.get('Shading'), numArray(pr.get('Matrix')));
    });
    const shs = res.resolve().get('Shading');
    if (!shs.isNull()) shs.resolve().forEach((s) => add(s, []));
    const xo = res.resolve().get('XObject');
    if (!xo.isNull()) xo.resolve().forEach((x) => { if (x.resolve().get('Subtype').asName() === 'Form') visitRes(x.resolve().get('Resources')); });
    const gs = res.resolve().get('ExtGState');
    if (!gs.isNull()) gs.resolve().forEach((g) => { const sm = g.resolve().get('SMask'); if (!sm.isNull() && sm.resolve().isDictionary()) visitRes(sm.resolve().get('G').resolve().get('Resources')); });
  };
  const add = (shObj, matrix) => {
    const sh = shObj.resolve();
    const coords = numArray(sh.get('Coords'));
    const key = sh.get('ShadingType').asNumber() + '|' + coords.map((v) => v.toFixed(3)).join(',') + '|' + matrix.map((v) => v.toFixed(2)).join(',');
    if (seen.has(key)) return;
    seen.add(key);
    const csObj = sh.get('ColorSpace').resolve();
    const cs = csObj.isName() ? csObj.asName() : csObj.get(0).asName();
    const fn = compileFunction(sh.get('Function'));
    const dom = sh.get('Domain').isNull() ? [0, 1] : numArray(sh.get('Domain'));
    const curve = [];
    for (let i = 0; i < samples; i++) curve.push(fn(dom[0] + ((dom[1] - dom[0]) * i) / (samples - 1)));
    let pieces = 1;
    const f = sh.get('Function').resolve();
    if (!f.isArray() && f.get('FunctionType').asNumber() === 3) pieces = f.get('Functions').resolve().length;
    const fnTypes = [];
    const collect = (o) => { const r = o.resolve(); if (r.isArray()) r.forEach(collect); else { fnTypes.push(r.get('FunctionType').asNumber()); if (!r.get('Functions').isNull()) r.get('Functions').resolve().forEach(collect); } };
    collect(sh.get('Function'));
    out.push({ key, cs, curve, pieces, fnTypes });
  };
  for (let i = 0; i < doc.countPages(); i++) visitRes(doc.findPage(i).getInheritable('Resources'));
  return out;
}

/** Alle Funktionstypen im Dokument (für den Illustrator-Test). */
export function functionTypes(bytes) {
  const doc = open(bytes);
  const { normal, maskOnly } = reachable(doc);
  const types = [];
  for (const n of [...normal, ...maskOnly]) {
    const r = doc.newIndirect(n).resolve();
    if (r.isDictionary() && r.get('FunctionType').isNumber()) types.push(r.get('FunctionType').asNumber());
  }
  return types;
}

export function maxDiff(a, b) {
  let m = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) m = Math.max(m, Math.abs((a[i] ?? NaN) - (b[i] ?? NaN)) || (a.length !== b.length ? Infinity : 0));
  return m;
}

/** Pixelvergleich zweier Bilder gleicher Größe und Kanalzahl: mittlere und 99%-Abweichung in 0..255. */
export function pixelDiff(e1, e2) {
  const { w, h, n } = e1;
  const hist = new Uint32Array(256);
  let sum = 0, cnt = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < n; c++) {
    const d = Math.abs(e1.pixels[y * e1.stride + x * n + c] - e2.pixels[y * e2.stride + x * n + c]);
    hist[d]++; sum += d; cnt++;
  }
  let acc = 0, p99 = 0;
  for (let d = 0; d < 256; d++) { acc += hist[d]; if (acc >= cnt * 0.99) { p99 = d; break; } }
  return { mean: sum / cnt, p99 };
}

/** Erstes eingebettetes RGB-ICC-Profil (Figma: sRGB IEC61966-2.1) als Quelle für die exakte Vergleichsrechnung. */
export function embeddedRgbProfile(bytes) {
  const doc = open(bytes);
  for (let n = 1; n < doc.countObjects(); n++) {
    const o = doc.newIndirect(n);
    const r = o.resolve();
    if (r.isArray() && r.length === 2 && r.get(0).isName() && r.get(0).asName() === 'ICCBased' && r.get(1).resolve().get('N').asNumber() === 3) return streamBytes(r.get(1));
  }
  return null;
}

/** Bildpixel einer Ereignisliste als dichtes RGB (ohne Zeilenauffüllung). */
export function denseRgb(e) {
  const rgb = new Uint8Array(e.w * e.h * 3);
  for (let y = 0; y < e.h; y++) rgb.set(e.pixels.subarray(y * e.stride, y * e.stride + e.w * 3), y * e.w * 3);
  return rgb;
}
