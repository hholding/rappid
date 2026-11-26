// Export-Abwicklung: Frames -> ein PDF (zusammengeführt) oder einzelne PDFs als ZIP.
// Basic-Presets (RGB ohne Extras) laufen ohne Umwandlung durch, mehrere Seiten werden nur zusammengeführt.

import { zipSync } from 'fflate';
import { convertPdf } from './convert.js';

/** Dateiname aus Frame-Name: '|' wird '_', dazu für Dateisysteme verbotene Zeichen. */
export function safeName(name) {
  return String(name).replace(/\|/g, '_').replace(/[\\/:*?"<>\u0000-\u001f]/g, '_').trim() || 'Seite';
}

/** ZIP-Name: export_TT_MM_JJJJ_HHMMSS.zip (Ortszeit). */
export function zipName(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `export_${p(d.getDate())}_${p(d.getMonth() + 1)}_${d.getFullYear()}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.zip`;
}

/** Basic: keine Umwandlung nötig? */
export function isBasic(o) {
  return (o.color || 'rgb') === 'rgb' && !o.maxDpi && !o.pdfx4 && !o.trimBoxes && !o.cropToTrim && !(o.markerColors && o.markerColors.length) && !(o.pages || []).some((p) => p && p.rescale && p.scale !== 1);
}

/** Führt einseitige (oder mehrseitige) PDFs zu einem Dokument zusammen. Info und Sprache vom ersten. */
export function mergePdfs(mupdf, pdfs) {
  const out = new mupdf.PDFDocument();
  let first = null;
  for (const bytes of pdfs) {
    const src = mupdf.PDFDocument.openDocument(bytes, 'application/pdf');
    if (!first) first = src;
    const map = out.newGraftMap();
    for (let i = 0; i < src.countPages(); i++) map.graftPage(-1, src, i);
    if (src !== first) src.destroy();
  }
  // Info (Creator, Producer, CreationDate) und Sprache vom ersten Dokument übernehmen
  const fi = first.getTrailer().get('Info');
  if (!fi.isNull()) {
    const info = out.newDictionary();
    fi.resolve().forEach((v, k) => { if (!v.isIndirect()) info.put(k, out.newString(v.isString() ? v.asString() : String(v))); });
    out.getTrailer().put('Info', out.addObject(info));
  }
  const lang = first.getTrailer().get('Root').get('Lang');
  if (!lang.isNull()) out.getTrailer().get('Root').put('Lang', out.newString(lang.asString()));
  first.destroy();
  const buf = out.saveToBuffer('garbage,compress');
  const bytes = buf.asUint8Array().slice();
  buf.destroy();
  out.destroy();
  return bytes;
}

/** Kontrolle abgeben, damit die Freigabe der mupdf-Hüllobjekte laufen kann (sonst wächst der WASM-Speicher bei vielen Seiten). */
const breathe = () => { globalThis.gc?.(); return new Promise((r) => setTimeout(r, 0)); };

/**
 * @param {object} p
 *   mupdf, cms (oder null bei RGB)
 *   frames   [{ name, pdf: Uint8Array, trim?, bleed?, scale?, rescale? }]  in Exportreihenfolge
 *   options  Umwandlungsoptionen (convert.js) plus exportAs: 'single' | 'separate'
 *   onStatus (text) => void   Statuskette (Processing i/n, Merging, Completed …)
 * @returns {{ file: {name, bytes}, reports: object[], ms: number }}
 */
export async function runExport({ mupdf, cms, frames, options = {}, onStatus = () => {}, now = new Date() }) {
  const t0 = Date.now();
  if (!frames.length) throw new Error('Keine Seiten ausgewählt');
  const basic = isBasic(options);
  const reports = [];
  const pageOpt = (f) => ({ trim: f.trim, bleed: f.bleed, scale: f.scale || 1, rescale: !!f.rescale });
  const convert = (pdf, pages, title) => {
    const { bytes, report } = convertPdf({ mupdf, cms, input: pdf, options: { ...options, pages, title, now } });
    reports.push(report);
    return bytes;
  };

  if (options.exportAs === 'separate') {
    const entries = {};
    const used = new Map();
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      onStatus(`Processing ${i + 1}/${frames.length}`);
      let nm = safeName(f.name);
      const c = used.get(nm) || 0;
      used.set(nm, c + 1);
      if (c) nm += ` (${c + 1})`;
      entries[nm + '.pdf'] = [basic ? f.pdf : convert(f.pdf, [pageOpt(f)]), { level: 6 }];
      await breathe();
    }
    onStatus('Downloading');
    const zip = zipSync(entries);
    return { file: { name: zipName(now), bytes: zip }, reports, ms: Date.now() - t0 };
  }

  onStatus(frames.length > 1 ? 'Merging' : 'Preparing');
  const merged = frames.length > 1 ? mergePdfs(mupdf, frames.map((f) => f.pdf)) : frames[0].pdf;
  await breathe();
  const title = frames.length > 1 ? safeName(frames[0].name) : undefined;
  onStatus('Processing');
  const bytes = basic ? merged : convert(merged, frames.map(pageOpt), title);
  onStatus('Completed');
  return { file: { name: safeName(frames[0].name) + '.pdf', bytes }, reports, ms: Date.now() - t0 };
}
