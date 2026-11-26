import { t } from './i18n.js';

// Rechenteil der Oberfläche: Web Worker mit mupdf, LittleCMS und der Umwandlung; ICC-Profile (gebündelt oder aus Datei).
// Der Worker ist ein klassischer Worker aus einer Blob-URL (Modul-Worker aus Blob-URLs verweigert Chrome im
// Plugin-Fenster mit Ursprung "null") und lädt den gebündelten Rechenteil per import() aus einer Blob-URL.

const BOOTSTRAP = `
  let engine;
  self.onmessage = async (e) => {
    const m = e.data;
    try {
      if (m.type === 'init') {
        // locateFile nötig: sonst bildet mupdf new URL('mupdf-wasm.wasm', import.meta.url), was bei Blob-URLs scheitert
        globalThis.$libmupdf_wasm_Module = { wasmBinary: m.mupdfWasm, locateFile: (f) => f };
        engine = await import(URL.createObjectURL(new Blob([m.engineCode], { type: 'text/javascript' })));
        await engine.setup({ lcmsWasm: m.lcmsWasm });
        self.postMessage({ type: 'ready' });
      } else if (m.type === 'run') {
        const t = performance.now();
        const res = await engine.run(m.job, (s) => self.postMessage({ type: 'status', id: m.id, text: s }));
        self.postMessage({ type: 'done', id: m.id, file: res.file, reports: res.reports, ms: Math.round(performance.now() - t) }, [res.file.bytes.buffer]);
      }
    } catch (err) { self.postMessage({ type: 'error', id: m.id, message: String((err && err.message) || err), stack: String(err && err.stack) }); }
  };`;

async function gunzipB64(b64) {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Prüft ICC-Profil-Bytes: Kopf "acsp", Farbraum. Rückgabe {space, desc} oder Fehler. */
export function checkProfile(bytes, wantSpace) {
  const t = new TextDecoder('latin1');
  if (bytes.length < 132 || t.decode(bytes.subarray(36, 40)) !== 'acsp') throw new Error(t('msg.notIcc'));
  const space = t.decode(bytes.subarray(16, 20)).trim();
  if (wantSpace && space !== wantSpace) throw new Error(t('msg.wrongSpace', { space, want: wantSpace }));
  return { space };
}

export function createEngine(payload) {
  let worker = null, ready = null, loadMs = 0;
  const pending = new Map();
  const bundled = payload.profiles || {}; // Dateiname -> gzip+base64
  const session = new Map(); // in dieser Sitzung geladene Profile (Dateiname -> Bytes)

  function start() {
    if (ready) return ready;
    ready = (async () => {
      const t = performance.now();
      const [engineCode, mupdfWasm, lcmsWasm] = await Promise.all([
        gunzipB64(payload.engine).then((b) => new TextDecoder().decode(b)), gunzipB64(payload.mupdf), gunzipB64(payload.lcms),
      ]);
      worker = new Worker(URL.createObjectURL(new Blob([BOOTSTRAP], { type: 'text/javascript' })));
      await new Promise((resolve, reject) => {
        worker.onmessage = (e) => {
          const m = e.data;
          if (m.type === 'ready') return resolve();
          const p = pending.get(m.id);
          if (!p) { if (m.type === 'error') reject(new Error(m.message)); return; }
          if (m.type === 'status') p.onStatus(m.text);
          else if (m.type === 'done') { pending.delete(m.id); p.resolve(m); }
          else if (m.type === 'error') { pending.delete(m.id); p.reject(new Error(m.message)); }
        };
        worker.onerror = (e) => reject(new Error('Worker: ' + (e.message || 'unbekannter Fehler')));
        worker.postMessage({ type: 'init', engineCode, mupdfWasm, lcmsWasm }, [mupdfWasm, lcmsWasm]);
      });
      loadMs = Math.round(performance.now() - t);
    })();
    return ready;
  }

  const hasProfile = (file) => !!bundled[file] || session.has(file);
  const isBundled = (file) => !!bundled[file];

  async function profileBytes(file) {
    if (session.has(file)) return session.get(file);
    if (bundled[file]) { const b = new Uint8Array(await gunzipB64(bundled[file])); session.set(file, b); return b; }
    throw new Error(t('msg.notLoaded', { file }));
  }

  async function loadProfileFile(file, fileObj, wantSpace = 'CMYK') {
    const b = new Uint8Array(await fileObj.arrayBuffer());
    checkProfile(b, wantSpace);
    session.set(file, b);
    return { name: fileObj.name, matches: fileObj.name === file };
  }

  let nextId = 1;
  async function run(job, onStatus = () => {}) {
    await start();
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject, onStatus });
      worker.postMessage({ type: 'run', id, job });
    });
  }

  return { start, run, hasProfile, isBundled, profileBytes, loadProfileFile, get loadMs() { return loadMs; } };
}
