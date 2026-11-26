// Rechenteil im Web Worker: mupdf + LittleCMS + Umwandlung. Wird zu einer ESM-Datei gebündelt; der Worker
// setzt vor dem Laden globalThis.$libmupdf_wasm_Module = { wasmBinary } (WASM eingebettet, kein fetch nötig).
import * as mupdf from 'mupdf';
import { instantiate } from 'lcms-wasm';
import { createCms } from '../convert/cms.js';
import { runExport } from '../convert/job.js';
import { pageFromFrame } from '../convert/boxes.js';

let lcms = null;

export async function setup({ lcmsWasm }) {
  lcms = await instantiate({ wasmBinary: lcmsWasm, locateFile: (f) => f }); // locateFile: siehe ui.html
  return { mupdf: mupdf.PDFDocument ? 'ok' : 'fehlt' };
}

/**
 * @param job { frames:[{name,pdf,width,height,slice,bleed,scale,marker}], options, profileBytes, rescale }
 */
export async function run(job, onStatus) {
  const { options } = job;
  const cms = options.color === 'rgb' ? null : createCms(lcms, job.profileBytes);
  try {
    const frames = job.frames.map((f) => ({ name: f.name, pdf: f.pdf, ...pageFromFrame(f, { rescale: job.rescale !== false }) }));
    const markerColors = job.frames.map((f) => f.marker).filter(Boolean);
    return await runExport({ mupdf, cms, frames, options: { ...options, profileBytes: job.profileBytes, markerColors }, onStatus });
  } finally {
    cms?.close();
  }
}
