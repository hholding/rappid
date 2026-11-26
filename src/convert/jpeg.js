// Baseline-JPEG-Encoder (sequentiell, Huffman-Standardtabellen) für 1, 3 und 4 Kanäle, ohne Abhängigkeiten.
// Schreibt Baseline-JPEG:
//   4 Kanäle (CMYK): Adobe-APP14 mit Transform 2 (YCCK), Abtastung Y 2x2, Cb 1x1, Cr 1x1, K 2x2,
//                    Werte nicht invertiert (0 = keine Farbe), kein /Decode im PDF nötig
//   3 Kanäle (RGB):  JFIF, YCbCr 4:2:0
//   1 Kanal (Grau):  JFIF
// Quantisierung nach IJG (libjpeg) mit Qualität 1..100 (Standard 95).

const ZIGZAG = new Uint8Array([
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28,
  35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
]);
const STD_LUM_Q = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
];
const STD_CHR_Q = [
  17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99,
  99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99,
];
// Huffman-Standardtabellen (ITU T.81, Anhang K.3): Anzahl Codes je Länge 1..16, dann Werte
const DC_LUM = [[0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]];
const DC_CHR = [[0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]];
const AC_LUM = [[0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d], [
  0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08,
  0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
  0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59,
  0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
  0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6,
  0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2,
  0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa]];
const AC_CHR = [[0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77], [
  0x00, 0x01, 0x02, 0x03, 0x11, 0x04, 0x05, 0x21, 0x31, 0x06, 0x12, 0x41, 0x51, 0x07, 0x61, 0x71, 0x13, 0x22, 0x32, 0x81, 0x08, 0x14, 0x42, 0x91,
  0xa1, 0xb1, 0xc1, 0x09, 0x23, 0x33, 0x52, 0xf0, 0x15, 0x62, 0x72, 0xd1, 0x0a, 0x16, 0x24, 0x34, 0xe1, 0x25, 0xf1, 0x17, 0x18, 0x19, 0x1a, 0x26,
  0x27, 0x28, 0x29, 0x2a, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58,
  0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87,
  0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4,
  0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda,
  0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa]];
const AASF = [1.0, 1.387039845, 1.306562965, 1.175875602, 1.0, 0.785694958, 0.5411961, 0.275899379];

function qtable(base, quality) {
  const q = Math.min(100, Math.max(1, quality | 0));
  const scale = q < 50 ? Math.floor(5000 / q) : 200 - q * 2;
  return base.map((b) => Math.min(255, Math.max(1, Math.floor((b * scale + 50) / 100))));
}

function huffCodes([bits, vals]) {
  const codes = new Uint16Array(256), lens = new Uint8Array(256);
  let code = 0, k = 0;
  for (let l = 1; l <= 16; l++) {
    for (let i = 0; i < bits[l - 1]; i++) { codes[vals[k]] = code++; lens[vals[k]] = l; k++; }
    code <<= 1;
  }
  return { codes, lens };
}

/** Vorwärts-DCT (AAN, Gleitkomma) mit Quantisierung; Ergebnis in Zickzack-Reihenfolge. */
function fdctQuant(d, fdtbl, out) {
  for (let i = 0; i < 64; i += 8) {
    const t0 = d[i] + d[i + 7], t7 = d[i] - d[i + 7], t1 = d[i + 1] + d[i + 6], t6 = d[i + 1] - d[i + 6];
    const t2 = d[i + 2] + d[i + 5], t5 = d[i + 2] - d[i + 5], t3 = d[i + 3] + d[i + 4], t4 = d[i + 3] - d[i + 4];
    let t10 = t0 + t3, t13 = t0 - t3, t11 = t1 + t2, t12 = t1 - t2;
    d[i] = t10 + t11; d[i + 4] = t10 - t11;
    const z1 = (t12 + t13) * 0.707106781;
    d[i + 2] = t13 + z1; d[i + 6] = t13 - z1;
    t10 = t4 + t5; t11 = t5 + t6; t12 = t6 + t7;
    const z5 = (t10 - t12) * 0.382683433, z2 = 0.5411961 * t10 + z5, z4 = 1.306562965 * t12 + z5, z3 = t11 * 0.707106781;
    const z11 = t7 + z3, z13 = t7 - z3;
    d[i + 5] = z13 + z2; d[i + 3] = z13 - z2; d[i + 1] = z11 + z4; d[i + 7] = z11 - z4;
  }
  for (let i = 0; i < 8; i++) {
    const t0 = d[i] + d[i + 56], t7 = d[i] - d[i + 56], t1 = d[i + 8] + d[i + 48], t6 = d[i + 8] - d[i + 48];
    const t2 = d[i + 16] + d[i + 40], t5 = d[i + 16] - d[i + 40], t3 = d[i + 24] + d[i + 32], t4 = d[i + 24] - d[i + 32];
    let t10 = t0 + t3, t13 = t0 - t3, t11 = t1 + t2, t12 = t1 - t2;
    d[i] = t10 + t11; d[i + 32] = t10 - t11;
    const z1 = (t12 + t13) * 0.707106781;
    d[i + 16] = t13 + z1; d[i + 48] = t13 - z1;
    t10 = t4 + t5; t11 = t5 + t6; t12 = t6 + t7;
    const z5 = (t10 - t12) * 0.382683433, z2 = 0.5411961 * t10 + z5, z4 = 1.306562965 * t12 + z5, z3 = t11 * 0.707106781;
    const z11 = t7 + z3, z13 = t7 - z3;
    d[i + 40] = z13 + z2; d[i + 24] = z13 - z2; d[i + 8] = z11 + z4; d[i + 56] = z11 - z4;
  }
  for (let k = 0; k < 64; k++) {
    const n = ZIGZAG[k];
    const v = d[n] * fdtbl[n];
    out[k] = v > 0 ? (v + 0.5) | 0 : (v - 0.5) | 0;
  }
}

class BitWriter {
  constructor(size) { this.buf = new Uint8Array(Math.max(1024, size)); this.pos = 0; this.acc = 0; this.n = 0; }
  ensure(k) { if (this.pos + k > this.buf.length) { const b = new Uint8Array(Math.max(this.buf.length * 2, this.pos + k)); b.set(this.buf.subarray(0, this.pos)); this.buf = b; } }
  bytes(arr) { this.ensure(arr.length); this.buf.set(arr, this.pos); this.pos += arr.length; }
  bits(code, len) {
    this.acc = (this.acc << len) | code; this.n += len;
    while (this.n >= 8) {
      const b = (this.acc >>> (this.n - 8)) & 255;
      this.ensure(2);
      this.buf[this.pos++] = b;
      if (b === 255) this.buf[this.pos++] = 0;
      this.n -= 8;
      this.acc &= (1 << this.n) - 1;
    }
  }
  flush() { if (this.n > 0) this.bits((1 << (8 - this.n)) - 1, 8 - this.n); }
  result() { return this.buf.slice(0, this.pos); }
}

/**
 * @param {{width:number,height:number,channels:1|3|4,data:Uint8Array,quality?:number,subsample?:boolean}} p
 *   data: dicht gepackt, je Pixel channels Bytes (Grau, RGB oder CMYK mit 0 = keine Farbe)
 */
export function encodeJpeg({ width: W, height: H, channels: nc, data, quality = 95, subsample = true }) {
  if (![1, 3, 4].includes(nc)) throw new Error('JPEG: 1, 3 oder 4 Kanäle');
  const lumQ = qtable(STD_LUM_Q, quality), chrQ = qtable(STD_CHR_Q, quality);
  const fdLum = new Float32Array(64), fdChr = new Float32Array(64);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    fdLum[r * 8 + c] = 1 / (lumQ[r * 8 + c] * AASF[r] * AASF[c] * 8);
    fdChr[r * 8 + c] = 1 / (chrQ[r * 8 + c] * AASF[r] * AASF[c] * 8);
  }
  const hDcL = huffCodes(DC_LUM), hAcL = huffCodes(AC_LUM), hDcC = huffCodes(DC_CHR), hAcC = huffCodes(AC_CHR);
  const sub = nc > 1 && subsample;
  // Komponenten: [Abtastfaktor, Tabelle 0=lum/1=chr]
  const comps = nc === 1 ? [[1, 0]] : nc === 3 ? [[sub ? 2 : 1, 0], [1, 1], [1, 1]] : [[sub ? 2 : 1, 0], [1, 1], [1, 1], [sub ? 2 : 1, 0]];
  const mcu = sub ? 16 : 8;

  const w = new BitWriter((W * H * nc) / 6 + 4096);
  const seg = (marker, payload) => { w.bytes([0xff, marker, ((payload.length + 2) >> 8) & 255, (payload.length + 2) & 255]); w.bytes(payload); };
  w.bytes([0xff, 0xd8]);
  if (nc === 4) seg(0xee, [0x41, 0x64, 0x6f, 0x62, 0x65, 0x00, 0x64, 0, 0, 0, 0, 2]); // 'Adobe', Version 100, Transform 2 = YCCK
  else seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  seg(0xdb, [0, ...Array.from(ZIGZAG, (n) => lumQ[n])]);
  if (nc > 1) seg(0xdb, [1, ...Array.from(ZIGZAG, (n) => chrQ[n])]);
  const sof = [8, (H >> 8) & 255, H & 255, (W >> 8) & 255, W & 255, nc];
  comps.forEach(([s, t], i) => sof.push(i + 1, (s << 4) | s, t));
  seg(0xc0, sof);
  const dht = (cls, id, [bits, vals]) => seg(0xc4, [(cls << 4) | id, ...bits, ...vals]);
  dht(0, 0, DC_LUM); dht(1, 0, AC_LUM);
  if (nc > 1) { dht(0, 1, DC_CHR); dht(1, 1, AC_CHR); }
  const sos = [nc];
  comps.forEach(([, t], i) => sos.push(i + 1, (t << 4) | t));
  sos.push(0, 63, 0);
  seg(0xda, sos);

  const block = new Float32Array(64), coef = new Int32Array(64);
  const prevDC = new Int32Array(nc);
  const bitlen = (v) => { v = v < 0 ? -v : v; let n = 0; while (v) { n++; v >>= 1; } return n; };
  function encodeBlock(ci, fd, dc, ac) {
    fdctQuant(block, fd, coef);
    const diff = coef[0] - prevDC[ci];
    prevDC[ci] = coef[0];
    let cat = bitlen(diff);
    w.bits(dc.codes[cat], dc.lens[cat]);
    if (cat) w.bits((diff < 0 ? diff - 1 : diff) & ((1 << cat) - 1), cat);
    let run = 0;
    for (let k = 1; k < 64; k++) {
      const v = coef[k];
      if (v === 0) { run++; continue; }
      while (run > 15) { w.bits(ac.codes[0xf0], ac.lens[0xf0]); run -= 16; }
      cat = bitlen(v);
      const sym = (run << 4) | cat;
      w.bits(ac.codes[sym], ac.lens[sym]);
      w.bits((v < 0 ? v - 1 : v) & ((1 << cat) - 1), cat);
      run = 0;
    }
    if (run) w.bits(ac.codes[0], ac.lens[0]);
  }

  // Farbumrechnung je MCU in Ebenen (Y/Cb/Cr bzw. Y/Cb/Cr/K), Pegel um 128 verschoben
  const planes = Array.from({ length: nc }, () => new Float32Array(mcu * mcu));
  for (let my = 0; my < H; my += mcu) {
    for (let mx = 0; mx < W; mx += mcu) {
      for (let y = 0; y < mcu; y++) {
        const sy = Math.min(H - 1, my + y);
        for (let x = 0; x < mcu; x++) {
          const sx = Math.min(W - 1, mx + x);
          const p = (sy * W + sx) * nc, o = y * mcu + x;
          if (nc === 1) { planes[0][o] = data[p] - 128; continue; }
          let r, g, b;
          if (nc === 3) { r = data[p]; g = data[p + 1]; b = data[p + 2]; }
          else { r = 255 - data[p]; g = 255 - data[p + 1]; b = 255 - data[p + 2]; planes[3][o] = data[p + 3] - 128; }
          planes[0][o] = 0.299 * r + 0.587 * g + 0.114 * b - 128;
          planes[1][o] = -0.168735892 * r - 0.331264108 * g + 0.5 * b;
          planes[2][o] = 0.5 * r - 0.418687589 * g - 0.081312411 * b;
        }
      }
      for (let ci = 0; ci < nc; ci++) {
        const [s, t] = comps[ci];
        const fd = t ? fdChr : fdLum, dc = t ? hDcC : hDcL, ac = t ? hAcC : hAcL;
        const pl = planes[ci];
        if (s === 2 || !sub) {
          const nb = sub ? 2 : 1;
          for (let by = 0; by < nb; by++) for (let bx = 0; bx < nb; bx++) {
            for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) block[y * 8 + x] = pl[(by * 8 + y) * mcu + bx * 8 + x];
            encodeBlock(ci, fd, dc, ac);
          }
        } else {
          for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
            const o = 2 * y * mcu + 2 * x;
            block[y * 8 + x] = (pl[o] + pl[o + 1] + pl[o + mcu] + pl[o + mcu + 1]) * 0.25;
          }
          encodeBlock(ci, fd, dc, ac);
        }
      }
    }
  }
  w.flush();
  w.bytes([0xff, 0xd9]);
  return w.result();
}
