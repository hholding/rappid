// Misst den WASM-Heap von mupdf über viele Umwandlungen. Aufruf: node --expose-gc tools/heap_probe.mjs [gc|nogc] [n]
import fs from 'node:fs';
globalThis.$libmupdf_wasm_Module = {};
const M = globalThis.$libmupdf_wasm_Module;
const mupdf = await import('mupdf');
const { instantiate } = await import('lcms-wasm');
const { createCms } = await import('../src/convert/cms.js');
const { convertPdf } = await import('../src/convert/convert.js');
const mode = process.argv[2] || 'nogc', N = +(process.argv[3] || 52);
const heap = () => ((M.HEAPU8 || M.wasmMemory?.buffer || { byteLength: NaN }).byteLength ?? M.HEAPU8.length) / 1e6;
const cms = createCms(await instantiate(), new Uint8Array(fs.readFileSync('profiles/eciCMYK_v2.icc')));
const prof = new Uint8Array(fs.readFileSync('profiles/eciCMYK_v2.icc'));
const input = new Uint8Array(fs.readFileSync(fs.existsSync('out/reconstructed/r13_1.pdf') ? 'out/reconstructed/r13_1.pdf' : 'private/fixtures/00_native_figma_export.pdf'));
console.log('Start: WASM-Heap', heap().toFixed(0), 'MB', 'Felder:', Object.keys(M).filter((k) => /HEAP|wasmMemory/.test(k)).join(','));
for (let i = 1; i <= N; i++) {
  convertPdf({ mupdf, cms, input, options: { color: 'cmyk', pdfx4: true, trimBoxes: true, profileName: 'eciCMYK_v2.icc', profileBytes: prof } });
  if (mode === 'gc') global.gc();
  if (mode === 'gc' || mode === 'yield') await new Promise((r) => setTimeout(r, 0));
  if (i % 13 === 0 || i === N) console.log(`nach ${i}: WASM-Heap ${heap().toFixed(0)} MB`);
}
