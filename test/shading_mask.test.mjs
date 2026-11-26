// Offene Punkte aus Schritt 0:
//  - alle Verlaufsarten (Typ 1–7), damit auch Winkel- und Rautenverläufe sicher umgerechnet werden, egal welche
//    Form Figma dafür schreibt (wie Figma sie exportiert, ist ohne nativen Export nicht belegt -> Bericht)
//  - Objekte, die zugleich Maske und Inhalt sind: Inhalt wird umgerechnet, Maske bleibt unverändert
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from './lib/env.mjs';
import * as I from './lib/inspect.mjs';
import { compileFunction, numArray } from '../src/convert/functions.js';
import { encodeJpeg } from '../src/convert/jpeg.js';
import { streamBytes } from '../src/convert/mu.js';

const { mupdf } = E;
const enc = (s) => new TextEncoder().encode(s);

/** Baut ein einseitiges PDF; build(doc, res, cs) füllt Ressourcen, liefert den Inhaltsstrom. cs = [/ICCBased sRGB] */
function synth(build, size = 200) {
  const doc = new mupdf.PDFDocument();
  const icc = doc.addStream(E.figmaSrgb, doc.newDictionary());
  icc.resolve().put('N', 3);
  const cs = doc.newArray(); cs.push(doc.newName('ICCBased')); cs.push(icc);
  const csRef = doc.addObject(cs);
  const res = doc.newDictionary();
  const csd = doc.newDictionary(); csd.put('C0', csRef); res.put('ColorSpace', csd);
  const content = build(doc, res, csRef);
  const page = doc.addPage([0, 0, size, size], 0, res, enc(content));
  doc.insertPage(-1, page);
  const b = doc.saveToBuffer('compress').asUint8Array().slice();
  doc.destroy();
  return b;
}
const arr = (doc, a) => { const x = doc.newArray(); for (const v of a) x.push(Number.isInteger(v) ? v : doc.newReal(v)); return x; };
const dict = (doc, o) => { const d = doc.newDictionary(); for (const [k, v] of Object.entries(o)) d.put(k, typeof v === 'string' ? doc.newName(v) : Array.isArray(v) ? arr(doc, v) : v); return d; };
const ps = (doc, code, dom, range) => doc.addStream(enc(code), dict(doc, { FunctionType: 4, Domain: dom, Range: range }));

/** Mesh-Daten schreiben: 8-Bit-Flag, 16-Bit-Koordinaten, 8-Bit-Farben (byteweise ausgerichtet). */
function meshBytes(records) {
  const out = [];
  for (const r of records) {
    if (r.flag !== undefined) out.push(r.flag);
    for (const [x, y] of r.pts) { const X = Math.round((x / 200) * 65535), Y = Math.round((y / 200) * 65535); out.push(X >> 8, X & 255, Y >> 8, Y & 255); }
    for (const c of r.cols) out.push(...c.map((v) => Math.round(v * 255)));
  }
  return Uint8Array.from(out);
}
/** Mesh lesen (für die Prüfung): Farben aller Ecken. */
function meshColors(sh, data) {
  const bc = sh.get('BitsPerCoordinate').asNumber(), bp = sh.get('BitsPerComponent').asNumber(), type = sh.get('ShadingType').asNumber();
  const bf = type === 5 ? 0 : sh.get('BitsPerFlag').asNumber();
  const dec = numArray(sh.get('Decode')); const n = (dec.length - 4) / 2;
  let pos = 0; const rd = (k) => { let v = 0; for (let i = 0; i < k; i++, pos++) v = v * 2 + ((data[pos >> 3] >> (7 - (pos & 7))) & 1); return v; };
  const cols = [];
  while (data.length * 8 - pos >= bf + 2 * bc + bp * n) {
    let nP = 1, nC = 1;
    if (type >= 6) { const f = rd(bf); nP = type === 6 ? (f ? 8 : 12) : (f ? 12 : 16); nC = f ? 2 : 4; } else if (type === 4) rd(bf);
    for (let i = 0; i < nP; i++) { rd(bc); rd(bc); }
    for (let i = 0; i < nC; i++) { const c = []; for (let k = 0; k < n; k++) c.push(dec[4 + 2 * k] + (rd(bp) * (dec[5 + 2 * k] - dec[4 + 2 * k])) / (2 ** bp - 1)); cols.push(c); }
    pos = (pos + 7) & ~7;
  }
  return cols;
}
const firstShading = (bytes) => {
  const doc = mupdf.PDFDocument.openDocument(bytes, 'application/pdf');
  const r = doc.findPage(0).get('Resources').get('Shading').get('S');
  return { doc, ref: r, sh: r.resolve() };
};

const RED = [1, 0, 0], GREEN = [0, 1, 0], BLUE = [0, 0, 1], CREAM = [0.968627, 0.956863, 0.937255];
const cases = [
  ['Typ 2 linear, Funktion als Array von drei Typ-2-Funktionen', (doc) => {
    const f = doc.newArray();
    for (let k = 0; k < 3; k++) f.push(doc.addObject(dict(doc, { FunctionType: 2, Domain: [0, 1], C0: [RED[k]], C1: [BLUE[k]], N: 1 })));
    return dict(doc, { ShadingType: 2, Coords: [0, 0, 200, 0], Function: f, Extend: doc.newArray() });
  }, 'curve'],
  ['Typ 3 radial, abgetastete Funktion (Typ 0)', (doc) => {
    const data = Uint8Array.from([255, 0, 0, 0, 255, 0, 0, 0, 255]);
    const fn = doc.addStream(data, dict(doc, { FunctionType: 0, Domain: [0, 1], Range: [0, 1, 0, 1, 0, 1], Size: [3], BitsPerSample: 8 }));
    return dict(doc, { ShadingType: 3, Coords: [100, 100, 0, 100, 100, 90], Function: fn });
  }, 'curve'],
  ['Typ 1 Funktion über x,y (z. B. Winkelverlauf), PostScript', (doc) => {
    const fn = ps(doc, '{ 2 copy atan 360 div 3 1 roll pop pop dup 1 exch sub 0.5 }', [-1, 1, -1, 1], [0, 1, 0, 1, 0, 1]);
    return dict(doc, { ShadingType: 1, Domain: [-1, 1, -1, 1], Matrix: [100, 0, 0, 100, 100, 100], Function: fn });
  }, 'grid'],
  ['Typ 4 Dreiecksnetz ohne Funktion', (doc) => {
    const s = doc.addStream(meshBytes([{ flag: 0, pts: [[10, 10]], cols: [RED] }, { flag: 0, pts: [[190, 10]], cols: [GREEN] }, { flag: 0, pts: [[100, 190]], cols: [BLUE] }, { flag: 1, pts: [[190, 190]], cols: [CREAM] }]),
      dict(doc, { ShadingType: 4, BitsPerCoordinate: 16, BitsPerComponent: 8, BitsPerFlag: 8, Decode: [0, 200, 0, 200, 0, 1, 0, 1, 0, 1] }));
    return s;
  }, 'mesh'],
  ['Typ 5 Gitternetz ohne Funktion', (doc) => {
    const s = doc.addStream(meshBytes([[10, 10, RED], [190, 10, GREEN], [10, 190, BLUE], [190, 190, CREAM]].map(([x, y, c]) => ({ pts: [[x, y]], cols: [c] }))),
      dict(doc, { ShadingType: 5, BitsPerCoordinate: 16, BitsPerComponent: 8, VerticesPerRow: 2, Decode: [0, 200, 0, 200, 0, 1, 0, 1, 0, 1] }));
    return s;
  }, 'mesh'],
  ['Typ 6 Coons-Fläche ohne Funktion (z. B. Rautenverlauf)', (doc) => {
    const pts = [[10, 10], [10, 70], [10, 130], [10, 190], [70, 190], [130, 190], [190, 190], [190, 130], [190, 70], [190, 10], [130, 10], [70, 10]];
    return doc.addStream(meshBytes([{ flag: 0, pts, cols: [RED, GREEN, BLUE, CREAM] }]), dict(doc, { ShadingType: 6, BitsPerCoordinate: 16, BitsPerComponent: 8, BitsPerFlag: 8, Decode: [0, 200, 0, 200, 0, 1, 0, 1, 0, 1] }));
  }, 'mesh'],
  ['Typ 7 Tensor-Fläche ohne Funktion', (doc) => {
    const pts = [[10, 10], [10, 70], [10, 130], [10, 190], [70, 190], [130, 190], [190, 190], [190, 130], [190, 70], [190, 10], [130, 10], [70, 10], [70, 70], [70, 130], [130, 130], [130, 70]];
    return doc.addStream(meshBytes([{ flag: 0, pts, cols: [RED, GREEN, BLUE, CREAM] }]), dict(doc, { ShadingType: 7, BitsPerCoordinate: 16, BitsPerComponent: 8, BitsPerFlag: 8, Decode: [0, 200, 0, 200, 0, 1, 0, 1, 0, 1] }));
  }, 'mesh'],
  ['Typ 4 Dreiecksnetz mit Funktion', (doc) => {
    const f = doc.addObject(dict(doc, { FunctionType: 2, Domain: [0, 1], C0: RED, C1: BLUE, N: 1 }));
    const data = []; for (const [x, y, t] of [[10, 10, 0], [190, 10, 0.5], [100, 190, 1]]) { const X = Math.round((x / 200) * 65535), Y = Math.round((y / 200) * 65535); data.push(0, X >> 8, X & 255, Y >> 8, Y & 255, Math.round(t * 255)); }
    return doc.addStream(Uint8Array.from(data), dict(doc, { ShadingType: 4, BitsPerCoordinate: 16, BitsPerComponent: 8, BitsPerFlag: 8, Decode: [0, 200, 0, 200, 0, 1], Function: f }));
  }, 'meshfn'],
];

for (const [title, make, kind] of cases) {
  test('Verlauf ' + title + ' -> CMYK, Farben wie direkt umgerechnet', async () => {
    const input = synth((doc, res, cs) => {
      const s = make(doc);
      (s.isStream() ? s.resolve() : s).put('ColorSpace', cs);
      const shd = doc.newDictionary(); shd.put('S', s.isStream() ? s : doc.addObject(s)); res.put('Shading', shd);
      return '/S sh';
    });
    const { bytes, report } = await E.convert(input, { profileFile: 'eciCMYK_v2.icc', color: 'cmyk' });
    assert.deepEqual(report.warnings, []);
    assert.equal(report.shadings, 1);
    assert.deepEqual(I.findRgb(bytes), [], 'kein RGB mehr');
    assert.equal(I.paintEvents(bytes).filter((e) => e.kind === 'fillShade').length, 1, 'Verlauf wird gezeichnet');
    const src = (await E.cms('eciCMYK_v2.icc')).source(E.figmaSrgb);
    const conv = (c) => src.convertColor(c[0], c[1], c[2]);
    const a = firstShading(input), b = firstShading(bytes);
    assert.equal(b.sh.get('ColorSpace').asName(), 'DeviceCMYK');
    let worst = 0;
    if (kind === 'curve' || kind === 'meshfn') {
      const fa = compileFunction(a.sh.get('Function')), fb = compileFunction(b.sh.get('Function'));
      for (let i = 0; i <= 100; i++) worst = Math.max(worst, I.maxDiff(fb(i / 100), conv(fa(i / 100))));
    } else if (kind === 'grid') {
      const fa = compileFunction(a.sh.get('Function')), fb = compileFunction(b.sh.get('Function'));
      for (let i = 0; i <= 32; i++) for (let j = 0; j <= 32; j++) { const x = -1 + i / 16, y = -1 + j / 16; worst = Math.max(worst, I.maxDiff(fb(x, y), conv(fa(x, y)))); }
    } else {
      const ca = meshColors(a.sh, streamBytes(a.ref)), cb = meshColors(b.sh, streamBytes(b.ref));
      assert.ok(cb.length >= ca.length, 'ursprüngliche Ecken bleiben');
      ca.forEach((c, i) => { worst = Math.max(worst, I.maxDiff(cb[i], conv(c))); });
    }
    E.record({ test: 'Verlauf ' + title, abweichung: +worst.toFixed(5), stuecke: report.shadingPieces });
    assert.ok(worst <= 0.005, 'Abweichung ' + worst);
    a.doc.destroy(); b.doc.destroy();
  });
}

test('Bild, das zugleich in einer Luminanz-Maske und als Inhalt steht: Inhalt CMYK, Maske bleibt RGB', async () => {
  const px = new Uint8Array(16 * 16 * 3); for (let i = 0; i < px.length; i += 3) { px[i] = (i * 7) & 255; px[i + 1] = 128; px[i + 2] = 255 - ((i * 3) & 255); }
  const input = synth((doc, res, cs) => {
    const img = doc.addRawStream(encodeJpeg({ width: 16, height: 16, channels: 3, data: px }), dict(doc, { Type: 'XObject', Subtype: 'Image', Width: 16, Height: 16, BitsPerComponent: 8, Filter: 'DCTDecode' }));
    img.resolve().put('ColorSpace', cs);
    const mres = doc.newDictionary(); const mx = doc.newDictionary(); mx.put('Im', img); mres.put('XObject', mx);
    const g = doc.addStream(enc('q 100 0 0 100 0 0 cm /Im Do Q'), dict(doc, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 200] }));
    g.resolve().put('Resources', mres);
    const grp = dict(doc, { S: 'Transparency', CS: 'DeviceGray' }); g.resolve().put('Group', grp);
    const sm = dict(doc, { S: 'Luminosity' }); sm.put('G', g);
    const gs = doc.newDictionary(); gs.put('SMask', sm);
    const gsd = doc.newDictionary(); gsd.put('GS', doc.addObject(gs)); res.put('ExtGState', gsd);
    const x = doc.newDictionary(); x.put('Im', img); res.put('XObject', x);
    return 'q /GS gs /C0 cs 0 0 1 scn 0 0 100 100 re f Q q 100 0 0 100 100 100 cm /Im Do Q';
  });
  const { bytes, report } = await E.convert(input, { profileFile: 'eciCMYK_v2.icc', color: 'cmyk' });
  const ev = I.paintEvents(bytes).filter((e) => e.kind === 'fillImage');
  const inMask = ev.find((e) => e.inMask), content = ev.find((e) => !e.inMask);
  assert.ok(inMask && content);
  assert.match(inMask.imgCs, /ICCBased\(RGB/, 'Maskenbild bleibt RGB');
  assert.equal(content.imgCs, 'DeviceCMYK', 'Inhaltsbild wird CMYK');
  assert.ok(report.clones >= 1, 'geklont');
  assert.deepEqual(I.findRgb(bytes), [], 'außerhalb der Maske kein RGB');
  E.record({ test: 'Maske und Inhalt teilen ein Bild', klone: report.clones });
});

test('Formular, das zugleich Maske und Inhalt ist: Inhalt CMYK, Maske rechnet weiter in RGB', async () => {
  const input = synth((doc, res, cs) => {
    const fres = doc.newDictionary(); const fcs = doc.newDictionary(); fcs.put('C0', cs); fres.put('ColorSpace', fcs);
    const f = doc.addStream(enc('/C0 cs 1 0 0 scn 0 0 80 80 re f'), dict(doc, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 200] }));
    f.resolve().put('Resources', fres);
    const sm = dict(doc, { S: 'Luminosity' }); sm.put('G', f);
    const gs = doc.newDictionary(); gs.put('SMask', sm);
    const gsd = doc.newDictionary(); gsd.put('GS', doc.addObject(gs)); res.put('ExtGState', gsd);
    const x = doc.newDictionary(); x.put('Fx', f); res.put('XObject', x);
    return 'q /GS gs /C0 cs 0 0 1 scn 0 0 200 200 re f Q q 1 0 0 1 100 100 cm /Fx Do Q';
  });
  const { bytes, report } = await E.convert(input, { profileFile: 'eciCMYK_v2.icc', color: 'cmyk' });
  const ev = I.paintEvents(bytes).filter((e) => e.kind === 'fillPath');
  const red = ev.filter((e) => e.inMask);
  const content = ev.filter((e) => !e.inMask);
  assert.ok(red.length === 1 && /ICCBased\(RGB/.test(red[0].cs) && I.maxDiff(red[0].color, [1, 0, 0]) < 1e-6, 'Maske unverändert RGB-Rot');
  assert.ok(content.every((e) => e.cs === 'DeviceCMYK'), 'Inhalte CMYK');
  assert.ok(report.clones >= 1);
  assert.deepEqual(I.findRgb(bytes), []);
});

test('Maske ohne eigenes cs erbt den Farbraum: bekommt ihr RGB-cs vorangestellt (Luminanz bleibt richtig)', async () => {
  const input = synth((doc, res, cs) => {
    const g = doc.addStream(enc('0.5 0.5 0.5 scn 0 0 200 200 re f'), dict(doc, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 200] }));
    g.resolve().put('Resources', doc.newDictionary());
    g.resolve().put('Group', dict(doc, { S: 'Transparency' }));
    const sm = dict(doc, { S: 'Luminosity' }); sm.put('G', g);
    const gs = doc.newDictionary(); gs.put('SMask', sm);
    const gsd = doc.newDictionary(); gsd.put('GS', doc.addObject(gs)); res.put('ExtGState', gsd);
    return '/C0 cs 0 0 1 scn /GS gs 0 0 200 200 re f';
  });
  const { bytes } = await E.convert(input, { profileFile: 'eciCMYK_v2.icc', color: 'cmyk' });
  const m = I.paintEvents(bytes).find((e) => e.inMask);
  assert.match(m.cs, /ICCBased\(RGB/);
  assert.ok(I.maxDiff(m.color, [0.5, 0.5, 0.5]) < 1e-6, 'Maskenfarbe ' + m.color);
});
