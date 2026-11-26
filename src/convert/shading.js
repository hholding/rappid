// Verläufe (Shadings) umrechnen und PostScript-Funktionen ersetzen.
//  Typ 2/3 (linear/radial): Farbkurve abtasten, in CMYK/Grau in lineare Teilstücke zerlegen (Typ 3 aus Typ 2)
//  Typ 1 (Funktion über x,y): als abgetastete Funktion (Typ 0, 16 Bit) im Zielraum neu schreiben
//  Typ 4–7 (Netze): mit /Function wie Typ 2/3; sonst Eckfarben im Datenstrom umrechnen
//  Illustrator-Kompatibilität: jede PostScript-Funktion (Typ 4) durch Typ 3 aus Typ 2 (bzw. Typ 0) ersetzen

import { streamBytes, rawStreamBytes } from './mu.js';
import { compileFunction, numArray } from './functions.js';

/**
 * Teilt c(t) in lineare Stücke, bis die lineare Interpolation höchstens tol abweicht (fortgesetzte Halbierung),
 * mit erzwungenen Grenzen dort, wo die Quelle selbst Stücke hat.
 */
export function fitLinearPieces(c, a, b, forced = [], tol = 0.002, maxDepth = 9) {
  const cuts = [a, ...forced.filter((x) => x > a && x < b), b];
  const out = [];
  const cache = new Map();
  const C = (t) => { let v = cache.get(t); if (!v) { v = c(t); cache.set(t, v); } return v; };
  function rec(lo, hi, depth) {
    const c0 = C(lo), c1 = C(hi);
    let err = 0;
    for (let k = 1; k < 8; k++) {
      const v = C(lo + ((hi - lo) * k) / 8);
      for (let j = 0; j < v.length; j++) err = Math.max(err, Math.abs(v[j] - (c0[j] + ((c1[j] - c0[j]) * k) / 8)));
    }
    if (err > tol && depth < maxDepth) { const m = (lo + hi) / 2; rec(lo, m, depth + 1); rec(m, hi, depth + 1); }
    else out.push({ a: lo, b: hi, c0, c1 });
  }
  for (let i = 0; i + 1 < cuts.length; i++) rec(cuts[i], cuts[i + 1], 0);
  return out;
}

const MAX_PIECES = 256;

export function createShadingTools(doc) {
  const real = (v) => (Number.isInteger(v) ? v : doc.newReal(+v.toFixed(6)));
  const arr = (a) => { const x = doc.newArray(); for (const v of a) x.push(real(v)); return x; };
  const range = (n) => arr(Array.from({ length: 2 * n }, (_, i) => i % 2));

  /** Stückweise lineare Funktion (Typ 3 aus Typ 2) über [d0,d1] als indirektes Objekt. */
  function stitched(pieces, d0, d1, nOut) {
    const fns = doc.newArray(), bounds = doc.newArray(), enc = doc.newArray();
    pieces.forEach((pc, i) => {
      const f = doc.newDictionary();
      f.put('FunctionType', 2); f.put('Domain', arr([0, 1])); f.put('C0', arr(pc.c0)); f.put('C1', arr(pc.c1)); f.put('N', 1); f.put('Range', range(nOut));
      fns.push(doc.addObject(f));
      if (i > 0) bounds.push(real(pc.a));
      enc.push(0); enc.push(1);
    });
    const st = doc.newDictionary();
    st.put('FunctionType', 3); st.put('Domain', arr([d0, d1])); st.put('Functions', fns); st.put('Bounds', bounds); st.put('Encode', enc); st.put('Range', range(nOut));
    return doc.addObject(st);
  }

  /** Abgetastete Funktion mit 1 Eingang (Typ 0, 16 Bit), Ausweg bei sehr vielen Teilstücken. */
  function sampled1D(fn, d0, d1, nOut, N = 1024) {
    const data = new Uint8Array(N * nOut * 2);
    let p = 0;
    for (let i = 0; i < N; i++) {
      const v = fn(d0 + ((d1 - d0) * i) / (N - 1));
      for (let k = 0; k < nOut; k++) { const s = Math.round(Math.min(1, Math.max(0, v[k])) * 65535); data[p++] = s >> 8; data[p++] = s & 255; }
    }
    const d = doc.newDictionary();
    d.put('FunctionType', 0); d.put('Domain', arr([d0, d1])); d.put('Range', range(nOut)); d.put('Size', arr([N])); d.put('BitsPerSample', 16);
    return doc.addStream(data, d);
  }

  /** Abgetastete Funktion mit 2 Eingängen (Typ 0, 16 Bit). */
  function sampled2D(fn, dom, nOut, N = 33) {
    const data = new Uint8Array(N * N * nOut * 2);
    let p = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const v = fn(dom[0] + ((dom[1] - dom[0]) * i) / (N - 1), dom[2] + ((dom[3] - dom[2]) * j) / (N - 1));
      for (let k = 0; k < nOut; k++) { const s = Math.round(Math.min(1, Math.max(0, v[k])) * 65535); data[p++] = s >> 8; data[p++] = s & 255; }
    }
    const d = doc.newDictionary();
    d.put('FunctionType', 0); d.put('Domain', arr(dom)); d.put('Range', range(nOut)); d.put('Size', arr([N, N])); d.put('BitsPerSample', 16);
    return doc.addStream(data, d);
  }

  /** Enthält der Funktionsbaum eine PostScript-Funktion? */
  function hasType4(fnObj) {
    const f = fnObj.resolve();
    if (f.isArray()) { let r = false; f.forEach((x) => { r = r || hasType4(x); }); return r; }
    if (!f.isDictionary() && !fnObj.isStream()) return false;
    const t = f.get('FunctionType').asNumber();
    if (t === 4) return true;
    if (t === 3) return hasType4(f.get('Functions'));
    return false;
  }

  /** Bruchstellen einer Typ-3-Funktion (für erzwungene Stückgrenzen). */
  function stitchBounds(fnObj) {
    const f = fnObj.resolve();
    if (f.isArray() || f.get('FunctionType').asNumber() !== 3) return [];
    return numArray(f.get('Bounds'));
  }

  /**
   * Verlauf umrechnen.
   * @param shRef       Shading (Referenz oder direktes Wörterbuch)
   * @param mapColor    (comps:number[]) => number[] im Zielraum
   * @param outCS       Name des Zielfarbraums (z. B. 'DeviceCMYK') oder null = Farbraum behalten
   * @param nOut        Komponenten im Zielraum
   * @returns {{pieces:number}|{warning:string}}
   */
  function convert(shRef, mapColor, outCS, nOut, tol = 0.002) {
    const sh = shRef.resolve();
    const type = sh.get('ShadingType').asNumber();
    if (!sh.get('Background').isNull()) sh.put('Background', arr(mapColor(numArray(sh.get('Background')))));
    const fnObj = sh.get('Function');
    let pieces = 0;
    if (type === 1) {
      const fn = compileFunction(fnObj);
      const dom = sh.get('Domain').isNull() ? [0, 1, 0, 1] : numArray(sh.get('Domain'));
      sh.put('Function', sampled2D((x, y) => mapColor(fn(x, y)), dom, nOut));
      pieces = 1;
    } else if (type === 2 || type === 3 || (type >= 4 && !fnObj.isNull())) {
      const fn = compileFunction(fnObj);
      let d0, d1;
      if (type <= 3) { const dom = sh.get('Domain').isNull() ? [0, 1] : numArray(sh.get('Domain')); [d0, d1] = dom; }
      else { const dec = numArray(sh.get('Decode')); [d0, d1] = dec.slice(4, 6); }
      const ps = fitLinearPieces((t) => mapColor(fn(t)), d0, d1, stitchBounds(fnObj), tol);
      // Sehr viele Teilstücke zeichnen manche Programme nicht (mupdf lässt solche Verläufe weg): dann abtasten
      if (ps.length > MAX_PIECES) { sh.put('Function', sampled1D((t) => mapColor(fn(t)), d0, d1, nOut)); pieces = 1; }
      else { sh.put('Function', stitched(ps, d0, d1, nOut)); pieces = ps.length; }
    } else if (type >= 4 && type <= 7) {
      pieces = rewriteMesh(shRef, mapColor, nOut);
    } else return { warning: 'Unbekannter Verlaufstyp ' + type };
    if (outCS) sh.put('ColorSpace', doc.newName(outCS));
    return { pieces };
  }

  /**
   * Netz-Verlauf ohne Funktion: Eckfarben im Datenstrom umrechnen.
   * Typ 4 (Dreiecksnetz, so schreibt Figma Winkel- und Rautenverläufe): Ein Betrachter interpoliert innerhalb eines
   * Dreiecks linear im Farbraum des Verlaufs. Nach der Umwandlung also in CMYK statt wie in Figma in RGB. Bei großen
   * Dreiecken mit schnellem Farbwechsel sieht das anders aus. Solche Dreiecke werden daher fein unterteilt (Mittelpunkt-
   * Teilung, bis die CMYK-Interpolation höchstens refineTol von der exakten Umrechnung abweicht) und als eigene
   * Dreiecke über die ursprünglichen gelegt; das Netz selbst bleibt unverändert.
   * Rückgabe: Anzahl umgerechneter Ecken plus zusätzlicher Dreiecke.
   */
  function rewriteMesh(shRef, mapColor, nOut, refineTol = 0.01) {
    const sh = shRef.resolve();
    const type = sh.get('ShadingType').asNumber();
    const bc = sh.get('BitsPerCoordinate').asNumber(), bp = sh.get('BitsPerComponent').asNumber();
    const bf = type === 5 ? 0 : sh.get('BitsPerFlag').asNumber();
    const dec = numArray(sh.get('Decode'));
    const nIn = (dec.length - 4) / 2;
    const data = streamBytes(shRef);
    const rd = bitReader(data);
    const outBp = 16;
    const wr = bitWriter();
    const maxIn = 2 ** bp - 1;
    let count = 0;
    const writeColor = (o) => { for (let k = 0; k < nOut; k++) wr.write(Math.round(Math.min(1, Math.max(0, o[k])) * 65535), outBp); };
    const readColor = () => { const c = []; for (let k = 0; k < nIn; k++) c.push(dec[4 + 2 * k] + (rd.read(bp) * (dec[5 + 2 * k] - dec[4 + 2 * k])) / maxIn); return c; };
    const copyCoord = () => { const x = rd.read(bc), y = rd.read(bc); wr.write(x, bc); wr.write(y, bc); return [x, y]; };
    const color = () => { const c = readColor(); const o = mapColor(c); writeColor(o); count++; return { c, o }; };
    const recBits = (nPts, nCol) => (bf + 2 * bc * nPts + bp * nIn * nCol);
    const tris = [];
    let need = 0, cur = [], va = null, vb = null, vc = null;
    while (rd.left() >= recBits(1, 1)) {
      if (type === 4 || type === 5) {
        const flag = type === 4 ? rd.read(bf) : 0;
        if (type === 4) wr.write(flag, bf);
        const [x, y] = copyCoord();
        const v = { x, y, ...color() };
        if (type === 4) {
          if (need > 0) { cur.push(v); if (--need === 0) { tris.push(cur); [va, vb, vc] = cur; } }
          else if (flag === 0 || !vc) { cur = [v]; need = 2; }
          else if (flag === 1) { tris.push([vb, vc, v]); va = vb; vb = vc; vc = v; }
          else { tris.push([va, vc, v]); vb = vc; vc = v; }
        }
      } else {
        const flag = rd.read(bf);
        wr.write(flag, bf);
        const nPts = type === 6 ? (flag === 0 ? 12 : 8) : (flag === 0 ? 16 : 12);
        const nCol = flag === 0 ? 4 : 2;
        if (rd.left() < recBits(nPts, nCol) - bf) break;
        for (let i = 0; i < nPts; i++) copyCoord();
        for (let i = 0; i < nCol; i++) color();
      }
      rd.align(); wr.align();
    }
    // Feine Unterteilung großer Dreiecke mit stark gekrümmter Farbumrechnung
    let extra = 0;
    const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const mid = (p, q) => ({ x: Math.round((p.x + q.x) / 2), y: Math.round((p.y + q.y) / 2), c: lerp(p.c, q.c, 0.5) });
    const withOut = (v) => (v.o ? v : { ...v, o: mapColor(v.c) });
    const err = (p, q, r) => {
      let e = 0;
      for (const [u, v, w] of [[0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]]) {
        const ci = p.c.map((_, k) => u * p.c[k] + v * q.c[k] + w * r.c[k]);
        const exact = mapColor(ci);
        for (let k = 0; k < nOut; k++) e = Math.max(e, Math.abs(exact[k] - (u * p.o[k] + v * q.o[k] + w * r.o[k])));
      }
      return e;
    };
    const emit = (p, q, r) => { for (const v of [p, q, r]) { wr.write(0, bf); wr.write(v.x, bc); wr.write(v.y, bc); writeColor(v.o); wr.align(); } extra++; };
    const refine = (p, q, r, depth) => {
      if (depth >= 5 || err(p, q, r) <= refineTol) { if (depth > 0) emit(p, q, r); return depth > 0; }
      const pq = withOut(mid(p, q)), qr = withOut(mid(q, r)), rp = withOut(mid(r, p));
      refine(p, pq, rp, depth + 1); refine(pq, q, qr, depth + 1); refine(rp, qr, r, depth + 1); refine(pq, qr, rp, depth + 1);
      return true;
    };
    if (type === 4 && refineTol > 0) {
      for (const [p, q, r] of tris) {
        // fast gleiche Ecken: nichts zu tun
        let spread = 0;
        for (let k = 0; k < nIn; k++) spread = Math.max(spread, Math.abs(p.c[k] - q.c[k]), Math.abs(q.c[k] - r.c[k]), Math.abs(p.c[k] - r.c[k]));
        if (spread < 2 / 255) continue;
        refine(p, q, r, 0);
      }
    }
    sh.put('BitsPerComponent', outBp);
    sh.put('Decode', arr([...dec.slice(0, 4), ...Array.from({ length: 2 * nOut }, (_, i) => i % 2)]));
    shRef.writeStream(wr.result());
    return count + extra;
  }

  /** PostScript-Funktion durch Typ 3 aus Typ 2 (1 Eingang) bzw. Typ 0 (2 Eingänge) ersetzen. Rückgabe: neues Objekt. */
  function replaceType4(fnObj, tol = 0.002) {
    const f = fnObj.resolve();
    const dom = numArray(f.get('Domain'));
    const rng = numArray(f.get('Range'));
    const nOut = rng.length / 2;
    const fn = compileFunction(fnObj);
    if (dom.length === 2) {
      const ps = fitLinearPieces((t) => fn(t), dom[0], dom[1], [], tol);
      return stitched(ps, dom[0], dom[1], nOut);
    }
    if (dom.length === 4) return sampled2D((x, y) => fn(x, y), dom, nOut);
    throw new Error('PostScript-Funktion mit ' + dom.length / 2 + ' Eingängen wird nicht unterstützt');
  }

  return { convert, hasType4, replaceType4, rewriteMesh };
}

function bitReader(d) {
  let pos = 0; // in Bits
  return {
    read(n) { let v = 0; for (let i = 0; i < n; i++, pos++) v = v * 2 + ((d[pos >> 3] >> (7 - (pos & 7))) & 1); return v; },
    align() { pos = (pos + 7) & ~7; },
    left() { return d.length * 8 - pos; },
  };
}

function bitWriter() {
  const bytes = [];
  let acc = 0, n = 0;
  return {
    write(v, bits) { for (let i = bits - 1; i >= 0; i--) { acc = (acc << 1) | (Math.floor(v / 2 ** i) & 1); if (++n === 8) { bytes.push(acc); acc = 0; n = 0; } } },
    align() { if (n) { bytes.push(acc << (8 - n)); acc = 0; n = 0; } },
    result() { this.align(); return Uint8Array.from(bytes); },
  };
}
