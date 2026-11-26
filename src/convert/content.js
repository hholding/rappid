// Tokenizer und Umschreiber für PDF-Inhaltsströme.
// Jeder Befehl behält seine Byte-Position; beim Umschreiben werden nur die ersetzten Befehle neu geschrieben,
// alles andere (Geometrie, Text, Marked Content, Inline-Bilder) bleibt byte-genau erhalten.

const WS = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32]) WS[c] = 1;
const DELIM = new Uint8Array(256);
for (const c of '()<>[]{}/%') DELIM[c.charCodeAt(0)] = 1;

/**
 * Zerlegt einen Inhaltsstrom in Befehle.
 * @returns {{op:string, operands:any[], start:number, end:number}[]}
 * Operanden: number | {name} | {str: Uint8Array} | array | {dict} | boolean | null
 */
export function parseContent(bytes) {
  const ops = [];
  let i = 0;
  const n = bytes.length;
  let operands = [];
  let opStart = -1;

  const skipWs = () => {
    while (i < n) {
      const c = bytes[i];
      if (WS[c]) i++;
      else if (c === 37 /* % */) { while (i < n && bytes[i] !== 10 && bytes[i] !== 13) i++; }
      else break;
    }
  };

  function readToken() {
    skipWs();
    if (i >= n) return undefined;
    const c = bytes[i];
    if (c === 47 /* / */) {
      let j = ++i;
      while (j < n && !WS[bytes[j]] && !DELIM[bytes[j]]) j++;
      const raw = latin1(bytes, i, j);
      i = j;
      return { name: raw.replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) };
    }
    if (c === 40 /* ( */) {
      i++;
      let depth = 1;
      const out = [];
      while (i < n && depth > 0) {
        let ch = bytes[i++];
        if (ch === 92 /* \ */) {
          const e = bytes[i++];
          if (e === 110) out.push(10); else if (e === 114) out.push(13); else if (e === 116) out.push(9);
          else if (e === 98) out.push(8); else if (e === 102) out.push(12);
          else if (e >= 48 && e <= 55) {
            let v = e - 48;
            for (let k = 0; k < 2 && bytes[i] >= 48 && bytes[i] <= 55; k++) v = v * 8 + bytes[i++] - 48;
            out.push(v & 255);
          } else if (e === 13) { if (bytes[i] === 10) i++; } else if (e === 10) { /* Zeilenfortsetzung */ } else out.push(e);
          continue;
        }
        if (ch === 40) depth++;
        else if (ch === 41 && --depth === 0) break;
        out.push(ch);
      }
      return { str: Uint8Array.from(out) };
    }
    if (c === 60 /* < */) {
      if (bytes[i + 1] === 60) { i += 2; return { dict: readDict() }; }
      let j = ++i;
      while (j < n && bytes[j] !== 62) j++;
      const hex = latin1(bytes, i, j).replace(/[^0-9a-fA-F]/g, '');
      i = j + 1;
      const h = hex.length % 2 ? hex + '0' : hex;
      const out = new Uint8Array(h.length / 2);
      for (let k = 0; k < out.length; k++) out[k] = parseInt(h.substr(k * 2, 2), 16);
      return { str: out, hex: true };
    }
    if (c === 91 /* [ */) {
      i++;
      const arr = [];
      for (;;) {
        skipWs();
        if (i >= n) break;
        if (bytes[i] === 93) { i++; break; }
        const t = readToken();
        if (t === undefined) break;
        arr.push(t);
      }
      return arr;
    }
    if (c === 93 || c === 62 || c === 41 || c === 123 || c === 125) { i++; return { op: String.fromCharCode(c) }; }
    let j = i;
    while (j < n && !WS[bytes[j]] && !DELIM[bytes[j]]) j++;
    if (j === i) j++;
    const raw = latin1(bytes, i, j);
    i = j;
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(raw)) return +raw;
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    if (raw === 'null') return null;
    return { op: raw };
  }

  function readDict() {
    const d = {};
    for (;;) {
      skipWs();
      if (i >= n) break;
      if (bytes[i] === 62 && bytes[i + 1] === 62) { i += 2; break; }
      const k = readToken();
      if (!k || !k.name) { if (k === undefined) break; continue; }
      d[k.name] = readToken();
    }
    return d;
  }

  for (;;) {
    skipWs();
    if (i >= n) break;
    const tokStart = i;
    const t = readToken();
    if (t === undefined) break;
    if (opStart < 0) opStart = tokStart;
    if (t && typeof t === 'object' && 'op' in t) {
      if (t.op === 'BI') {
        // Inline-Bild: Schlüssel/Werte bis ID, dann Binärdaten bis EI
        const dict = {};
        for (;;) {
          const k = readToken();
          if (k === undefined || (k.op === 'ID')) break;
          if (k.name) dict[k.name] = readToken();
        }
        if (WS[bytes[i]]) i++;
        const dataStart = i;
        let e = i;
        while (e < n - 1) {
          if (bytes[e] === 69 && bytes[e + 1] === 73 && WS[bytes[e - 1]] && (e + 2 >= n || WS[bytes[e + 2]] || DELIM[bytes[e + 2]])) break;
          e++;
        }
        i = Math.min(n, e + 2);
        ops.push({ op: 'BI', operands: [], inline: { dict, dataStart, dataEnd: e - 1 }, start: opStart, end: i });
      } else {
        ops.push({ op: t.op, operands, start: opStart, end: i });
      }
      operands = [];
      opStart = -1;
    } else {
      operands.push(t);
    }
  }
  return ops;
}

/** Setzt den Strom neu zusammen: replacements = Map(opIndex -> String). */
export function rewriteContent(bytes, ops, replacements) {
  if (replacements.size === 0) return bytes;
  const parts = [];
  let pos = 0;
  let total = 0;
  const idx = [...replacements.keys()].sort((a, b) => a - b);
  for (const k of idx) {
    const o = ops[k];
    if (o.start > pos) { parts.push(bytes.subarray(pos, o.start)); total += o.start - pos; }
    const enc = latin1Encode(replacements.get(k));
    parts.push(enc);
    total += enc.length;
    pos = o.end;
  }
  if (pos < bytes.length) { parts.push(bytes.subarray(pos)); total += bytes.length - pos; }
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

/** Zahl für den Inhaltsstrom: höchstens 6 signifikante Stellen, ohne überflüssige Nullen. */
export function fmtNum(v) {
  if (!isFinite(v)) return '0';
  if (Math.abs(v) < 1e-7) return '0';
  let s = Math.abs(v) >= 1 ? v.toFixed(Math.max(0, 6 - Math.floor(Math.log10(Math.abs(v))) - 1)) : v.toPrecision(6);
  if (s.includes('e')) s = v.toFixed(8);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

export function latin1(bytes, a, b) {
  let s = '';
  for (let k = a; k < b; k += 8192) s += String.fromCharCode.apply(null, bytes.subarray(k, Math.min(b, k + 8192)));
  return s;
}

export function latin1Encode(s) {
  const out = new Uint8Array(s.length);
  for (let k = 0; k < s.length; k++) out[k] = s.charCodeAt(k) & 255;
  return out;
}
