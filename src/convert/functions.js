// Auswertung von PDF-Funktionen (Typ 0, 2, 3, 4) aus mupdf-PDFObjects.
// Gebraucht, um RGB-Verläufe abzutasten und als CMYK-Verläufe neu zu schreiben.

import { streamBytes, rawStreamBytes } from './mu.js';
import { latin1 } from './content.js';

/** Baut aus einem Funktionsobjekt (oder Array von 1-Ausgabe-Funktionen) eine JS-Funktion t -> number[]. */
export function compileFunction(fnObj) {
  const f = fnObj.resolve();
  if (f.isArray()) {
    const parts = [];
    f.forEach((x) => parts.push(compileFunction(x)));
    return (x) => parts.map((p) => p(x)[0]);
  }
  const type = f.get('FunctionType').asNumber();
  const domain = numArray(f.get('Domain'));
  const range = f.get('Range').isNull() ? null : numArray(f.get('Range'));
  const clipIn = (x, k = 0) => Math.min(Math.max(x, domain[2 * k]), domain[2 * k + 1]);
  const clipOut = (out) => {
    if (!range) return out;
    for (let k = 0; k < out.length && 2 * k + 1 < range.length; k++) out[k] = Math.min(Math.max(out[k], range[2 * k]), range[2 * k + 1]);
    return out;
  };

  if (type === 2) {
    const c0 = f.get('C0').isNull() ? [0] : numArray(f.get('C0'));
    const c1 = f.get('C1').isNull() ? [1] : numArray(f.get('C1'));
    const N = f.get('N').asNumber();
    return (x) => {
      const t = clipIn(x);
      const p = Math.pow(t, N);
      return clipOut(c0.map((a, k) => a + p * (c1[k] - a)));
    };
  }
  if (type === 3) {
    const fns = [];
    f.get('Functions').forEach((x) => fns.push(compileFunction(x)));
    const bounds = numArray(f.get('Bounds'));
    const encode = numArray(f.get('Encode'));
    return (x) => {
      const t = clipIn(x);
      let k = 0;
      while (k < bounds.length && t >= bounds[k]) k++;
      const lo = k === 0 ? domain[0] : bounds[k - 1];
      const hi = k === bounds.length ? domain[1] : bounds[k];
      const e0 = encode[2 * k], e1 = encode[2 * k + 1];
      const u = hi === lo ? e0 : e0 + ((t - lo) * (e1 - e0)) / (hi - lo);
      return clipOut(fns[k](u));
    };
  }
  if (type === 4) {
    const psBytes = streamBytes(fnObj);
    const code = parsePostScript(latin1(psBytes, 0, psBytes.length));
    const nOut = range ? range.length / 2 : 1;
    return (...xs) => {
      const stack = (Array.isArray(xs[0]) ? xs[0] : xs).map((v, k) => clipIn(v, k));
      runPostScript(code, stack);
      return clipOut(stack.slice(stack.length - nOut));
    };
  }
  if (type === 0) {
    const size = numArray(f.get('Size'));
    const m = size.length;
    if (m > 2) throw new Error('Funktion Typ 0 mit mehr als zwei Eingängen wird nicht unterstützt');
    const bps = f.get('BitsPerSample').asNumber();
    const nOut = range.length / 2;
    const encode = f.get('Encode').isNull() ? size.flatMap((s) => [0, s - 1]) : numArray(f.get('Encode'));
    const decode = f.get('Decode').isNull() ? range : numArray(f.get('Decode'));
    const data = streamBytes(fnObj);
    const max = Math.pow(2, bps) - 1;
    const sample = (idx, k) => {
      const bit = (idx * nOut + k) * bps;
      let v = 0;
      for (let q = 0; q < bps; q++) { const pos = bit + q; v = v * 2 + ((data[pos >> 3] >> (7 - (pos & 7))) & 1); }
      return v;
    };
    const coord = (x, j) => {
      const t = Math.min(Math.max(x, domain[2 * j]), domain[2 * j + 1]);
      const e = encode[2 * j] + ((t - domain[2 * j]) * (encode[2 * j + 1] - encode[2 * j])) / (domain[2 * j + 1] - domain[2 * j]);
      const c = Math.min(Math.max(e, 0), size[j] - 1);
      const i0 = Math.floor(c);
      return [i0, Math.min(i0 + 1, size[j] - 1), c - i0];
    };
    return (...xs) => {
      const inp = Array.isArray(xs[0]) ? xs[0] : xs;
      const [x0, x1, wx] = coord(inp[0], 0);
      const [y0, y1, wy] = m === 2 ? coord(inp[1], 1) : [0, 0, 0];
      const idx = (i, j) => i + j * size[0];
      const out = [];
      for (let k = 0; k < nOut; k++) {
        const s = (sample(idx(x0, y0), k) * (1 - wx) + sample(idx(x1, y0), k) * wx) * (1 - wy) + (sample(idx(x0, y1), k) * (1 - wx) + sample(idx(x1, y1), k) * wx) * wy;
        out.push(decode[2 * k] + (s * (decode[2 * k + 1] - decode[2 * k])) / max);
      }
      return clipOut(out);
    };
  }
  throw new Error('Unbekannter FunctionType ' + type);
}

export function numArray(obj) {
  const a = [];
  const o = obj.resolve();
  if (!o.isArray()) return a;
  o.forEach((v) => a.push(v.resolve().asNumber()));
  return a;
}

// ---------- PostScript-Rechenfunktionen (FunctionType 4) ----------

function parsePostScript(src) {
  const toks = src.match(/\{|\}|[^\s{}]+/g) || [];
  let i = 0;
  function block() {
    const out = [];
    while (i < toks.length) {
      const t = toks[i++];
      if (t === '{') out.push({ block: block() });
      else if (t === '}') return out;
      else if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) out.push(+t);
      else out.push(t);
    }
    return out;
  }
  if (toks[i] === '{') i++;
  return block();
}

function runPostScript(code, st) {
  for (let pc = 0; pc < code.length; pc++) {
    const t = code[pc];
    if (typeof t === 'number') { st.push(t); continue; }
    if (typeof t === 'object') { st.push(t); continue; }
    let a, b;
    switch (t) {
      case 'true': st.push(true); break;
      case 'false': st.push(false); break;
      case 'add': b = st.pop(); a = st.pop(); st.push(a + b); break;
      case 'sub': b = st.pop(); a = st.pop(); st.push(a - b); break;
      case 'mul': b = st.pop(); a = st.pop(); st.push(a * b); break;
      case 'div': b = st.pop(); a = st.pop(); st.push(b === 0 ? 0 : a / b); break;
      case 'idiv': b = st.pop(); a = st.pop(); st.push(b === 0 ? 0 : Math.trunc(a / b)); break;
      case 'mod': b = st.pop(); a = st.pop(); st.push(b === 0 ? 0 : a % b); break;
      case 'neg': st.push(-st.pop()); break;
      case 'abs': st.push(Math.abs(st.pop())); break;
      case 'ceiling': st.push(Math.ceil(st.pop())); break;
      case 'floor': st.push(Math.floor(st.pop())); break;
      case 'round': st.push(Math.round(st.pop())); break;
      case 'truncate': st.push(Math.trunc(st.pop())); break;
      case 'cvi': st.push(Math.trunc(st.pop())); break;
      case 'cvr': break;
      case 'sqrt': st.push(Math.sqrt(st.pop())); break;
      case 'sin': st.push(Math.sin((st.pop() * Math.PI) / 180)); break;
      case 'cos': st.push(Math.cos((st.pop() * Math.PI) / 180)); break;
      case 'atan': { b = st.pop(); a = st.pop(); let d = (Math.atan2(a, b) * 180) / Math.PI; if (d < 0) d += 360; st.push(d); break; }
      case 'exp': b = st.pop(); a = st.pop(); st.push(Math.pow(a, b)); break;
      case 'ln': st.push(Math.log(st.pop())); break;
      case 'log': st.push(Math.log10(st.pop())); break;
      case 'eq': b = st.pop(); a = st.pop(); st.push(a === b); break;
      case 'ne': b = st.pop(); a = st.pop(); st.push(a !== b); break;
      case 'gt': b = st.pop(); a = st.pop(); st.push(a > b); break;
      case 'ge': b = st.pop(); a = st.pop(); st.push(a >= b); break;
      case 'lt': b = st.pop(); a = st.pop(); st.push(a < b); break;
      case 'le': b = st.pop(); a = st.pop(); st.push(a <= b); break;
      case 'and': b = st.pop(); a = st.pop(); st.push(typeof a === 'boolean' ? a && b : a & b); break;
      case 'or': b = st.pop(); a = st.pop(); st.push(typeof a === 'boolean' ? a || b : a | b); break;
      case 'xor': b = st.pop(); a = st.pop(); st.push(typeof a === 'boolean' ? a !== b : a ^ b); break;
      case 'not': a = st.pop(); st.push(typeof a === 'boolean' ? !a : ~a); break;
      case 'bitshift': b = st.pop(); a = st.pop(); st.push(b >= 0 ? a << b : a >> -b); break;
      case 'pop': st.pop(); break;
      case 'exch': b = st.pop(); a = st.pop(); st.push(b, a); break;
      case 'dup': st.push(st[st.length - 1]); break;
      case 'copy': { const k = st.pop(); st.push(...st.slice(st.length - k)); break; }
      case 'index': { const k = st.pop(); st.push(st[st.length - 1 - k]); break; }
      case 'roll': {
        const j = st.pop(), k = st.pop();
        if (k > 0) {
          const part = st.splice(st.length - k, k);
          const s = ((j % k) + k) % k;
          st.push(...part.slice(k - s), ...part.slice(0, k - s));
        }
        break;
      }
      case 'if': { const blk = st.pop(); const c = st.pop(); if (c) runPostScript(blk.block, st); break; }
      case 'ifelse': { const b2 = st.pop(); const b1 = st.pop(); const c = st.pop(); runPostScript(c ? b1.block : b2.block, st); break; }
      default: throw new Error('PostScript-Operator nicht unterstützt: ' + t);
    }
  }
}
