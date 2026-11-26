// mupdf.js gibt Strom-Inhalte als Ansicht in den WASM-Speicher zurück (HEAPU8.subarray). Diese Ansicht wird ungültig,
// sobald der WASM-Speicher wächst oder der Puffer freigegeben wird. Deshalb immer sofort kopieren und freigeben.

/** Dekodierter Inhalt eines Stroms als eigene Kopie. */
export function streamBytes(obj) {
  const buf = obj.readStream();
  const b = buf.asUint8Array().slice();
  buf.destroy();
  return b;
}

/** Roher (kodierter) Inhalt eines Stroms als eigene Kopie. */
export function rawStreamBytes(obj) {
  const buf = obj.readRawStream();
  const b = buf.asUint8Array().slice();
  buf.destroy();
  return b;
}
