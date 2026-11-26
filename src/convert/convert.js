// Umwandlung eines Figma-PDFs nach CMYK oder Grau (geprüft an Referenzexporten).
//
// Ziel CMYK/Grau:
//  - Farbbefehle für Flächen, Konturen, Text -> DeviceCMYK/DeviceGray über das ICC-Profil (16 Bit, relativ, BPC),
//    mit eigenen Farben und Schwarz-Stufen (colors.js)
//  - Verläufe -> neu geschrieben im Zielraum (shading.js)
//  - RGB-Bilder -> dekodieren, umrechnen, Baseline-JPEG (jpeg.js); SMasks bleiben
// Immer:
//  - Inhalte von Masken (ExtGState /SMask /G) werden nicht umgefärbt; Objekte, die zugleich
//    Maske und Inhalt sind, werden für den Inhalt geklont
//  - Herunterrechnen je Platzierung auf maxDpi, nie hochrechnen (auch bei RGB)
//  - Crop to Trim Box, Zurückrechnen des Scale Factor, Illustrator-Kompatibilität, PDF/X-4, Boxen
// Läuft unter Node und im Web Worker gleich: mupdf, cms und alle Daten werden übergeben.

import { streamBytes, rawStreamBytes } from './mu.js';
import { parseContent, rewriteContent, fmtNum } from './content.js';
import { numArray } from './functions.js';
import { buildXmp, pdfDate } from './pdfx.js';
import { createColorMapper } from './colors.js';
import { createShadingTools } from './shading.js';
import { readPixels, resample } from './image.js';
import { encodeJpeg } from './jpeg.js';

const IDENT = [1, 0, 0, 1, 0, 0];
const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];

/**
 * @param {object} p
 * @param {typeof import('mupdf')} p.mupdf
 * @param {object|null} p.cms   Farbrechnung (createCms) für das Zielprofil; bei color 'rgb' nicht nötig
 * @param {Uint8Array} p.input  PDF aus Figma (eine oder mehrere Seiten)
 * @param {object} p.options
 *   color         'cmyk' | 'gray' | 'rgb'
 *   profileName   Dateiname des Ausgabeprofils (OutputIntent), profileBytes: Profil-Bytes
 *   pdfx4         PDF/X-4 schreiben (Version 1.6, OutputIntent, XMP, Trapped)
 *   trimBoxes     TrimBox (und BleedBox) schreiben
 *   cropToTrim    alle Boxen auf das Endformat, Inhalt verschoben
 *   illustrator   PostScript-Funktionen ersetzen
 *   maxDpi        Herunterrechnen je Platzierung (600, 300, 150, 72) oder null
 *   jpegQuality   Standard 95 (IJG-Tabellen)
 *   customColors  [{rgb:[r,g,b] 0..255, cmyk:[c,m,y,k] 0..1}]
 *   black         'textAndLines' | 'all' | 'original'
 *   markerColors  [[r,g,b]] Markerfarben für reines Schwarz (vom Plugin gesetzt)
 *   pages         [{ trim:[x0,y0,x1,y1], bleed:[...], scale:Faktor, rescale:bool }] je Seite (PDF-Koordinaten)
 *   title         Dokumenttitel überschreiben (zusammengeführte Seiten)
 *   now           Date (Tests)
 */
export function convertPdf({ mupdf, cms, input, options = {} }) {
  const t0 = Date.now();
  const o = { color: 'cmyk', jpegQuality: 95, black: 'original', pages: [], ...options };
  const target = o.color;
  if (target !== 'rgb' && !cms) throw new Error('Für CMYK/Grau wird ein Profil gebraucht');
  if (target !== 'rgb' && (cms.isCmyk ? 'cmyk' : 'gray') !== target) throw new Error('Profil passt nicht zum Farbraum ' + target);
  const doc = mupdf.PDFDocument.openDocument(input, 'application/pdf');
  const report = {
    pages: 0, colorOps: 0, images: 0, imagesDownsampled: 0, shadings: 0, shadingPieces: 0, type3Fonts: 0, forms: 0,
    maskForms: 0, clones: 0, functionsReplaced: 0,
    pureBlack: 0, // Malbefehle (Flächen, Konturen, Text) in reinem Schwarz
    richBlack: 0, // Malbefehle in #000000, die über das Profil vierfarbig geblieben sind
    customColors: 0, markers: 0, warnings: [],
  };
  const warn = (msg) => { if (!report.warnings.includes(msg)) report.warnings.push(msg); };
  const mapper = createColorMapper({ target, cms, customColors: o.customColors, black: o.black, markerColors: o.markerColors });
  const sh = createShadingTools(doc);
  const targetCS = target === 'cmyk' ? 'DeviceCMYK' : 'DeviceGray';
  const nOut = target === 'cmyk' ? 4 : target === 'gray' ? 1 : 3;
  const name = (s) => doc.newName(s);
  const real = (v) => (Number.isInteger(v) ? v : doc.newReal(+v.toFixed(6)));
  const arr = (a) => { const x = doc.newArray(); for (const v of a) x.push(real(v)); return x; };
  const fmtColor = (v) => v.map(fmtNum).join(' ');
  const numOf = (ref) => (ref && ref.isIndirect() ? ref.asIndirect() : null);
  /** Sicherer Zugriff auf resources[cat][nm] (mupdf wirft bei fehlendem Unterwörterbuch). */
  const sub = (resources, cat, nm) => {
    if (!resources || resources.isNull()) return null;
    const d = resources.get(cat);
    if (d.isNull()) return null;
    const v = d.get(nm);
    return v.isNull() ? null : v;
  };

  // ---------- Farbräume ----------
  const profileCache = new Map();
  function iccBytes(s) {
    const k = numOf(s);
    if (k !== null && profileCache.has(k)) return profileCache.get(k);
    const b = streamBytes(s);
    if (k !== null) profileCache.set(k, b);
    return b;
  }
  function classify(csObj) {
    if (!csObj || csObj.isNull()) return { kind: 'gray' };
    const r = csObj.resolve();
    if (r.isName()) {
      const n = r.asName();
      if (n === 'DeviceRGB' || n === 'RGB') return { kind: 'rgb', profile: null };
      if (n === 'DeviceGray' || n === 'G') return { kind: 'gray' };
      if (n === 'DeviceCMYK' || n === 'CMYK') return { kind: 'cmyk' };
      if (n === 'Pattern') return { kind: 'pattern', base: null };
      return { kind: 'other', name: n };
    }
    if (r.isArray()) {
      const fam = r.get(0).resolve().asName();
      if (fam === 'ICCBased') {
        const s = r.get(1);
        const N = s.resolve().get('N').asNumber();
        return N === 3 ? { kind: 'rgb', profile: iccBytes(s) } : N === 1 ? { kind: 'gray' } : N === 4 ? { kind: 'cmyk' } : { kind: 'other' };
      }
      if (fam === 'CalRGB') return { kind: 'rgb', profile: null };
      if (fam === 'CalGray') return { kind: 'gray' };
      if (fam === 'Pattern') return { kind: 'pattern', base: r.length > 1 ? classify(r.get(1)) : null };
      if (fam === 'Indexed' || fam === 'I') return { kind: 'indexed', base: classify(r.get(1)) };
      if (fam === 'Lab') return { kind: 'lab' };
      if (fam === 'Separation' || fam === 'DeviceN') return { kind: 'spot' };
      return { kind: 'other', name: fam };
    }
    return { kind: 'other' };
  }
  const isRgbInfo = (i) => i.kind === 'rgb';
  function lookupCS(nm, resources) {
    if (['DeviceRGB', 'DeviceGray', 'DeviceCMYK', 'Pattern', 'RGB', 'G', 'CMYK'].includes(nm)) return classify(name(nm));
    const cs = sub(resources, 'ColorSpace', nm);
    if (!cs) { warn('Farbraum /' + nm + ' nicht in den Ressourcen'); return { kind: 'other' }; }
    return { ...classify(cs), obj: cs };
  }

  // ---------- Masken: was ist von Masken aus erreichbar? (für das Klonen geteilter Objekte) ----------
  const maskReach = new Set();
  {
    const roots = [];
    for (let n = 1; n < doc.countObjects(); n++) {
      let r;
      try { r = doc.newIndirect(n).resolve(); } catch { continue; }
      const scan = (d, depth) => {
        if (depth > 4 || !d || !(d.isDictionary() || d.isArray())) return;
        d.forEach((v, k) => {
          if (k === 'SMask' && v.resolve().isDictionary()) { const G = v.resolve().get('G'); if (numOf(G) !== null) roots.push(numOf(G)); }
          if (!v.isIndirect()) scan(v, depth + 1);
        });
      };
      if (r.isDictionary() || r.isArray()) scan(r, 0);
    }
    const stack = [...roots];
    while (stack.length) {
      const n = stack.pop();
      if (maskReach.has(n)) continue;
      maskReach.add(n);
      const walk = (v) => { if (v.isIndirect()) { stack.push(v.asIndirect()); return; } if (v.isDictionary() || v.isArray()) v.forEach(walk); };
      const r = doc.newIndirect(n).resolve();
      if (r.isDictionary() || r.isArray()) r.forEach(walk);
    }
  }
  const sharedWithMask = (ref) => numOf(ref) !== null && maskReach.has(numOf(ref));

  function deepCopy(v) {
    if (v.isIndirect()) return v;
    if (v.isArray()) { const a = doc.newArray(); v.forEach((x) => a.push(deepCopy(x))); return a; }
    if (v.isDictionary()) { const d = doc.newDictionary(); v.forEach((x, k) => d.put(k, deepCopy(x))); return d; }
    return v;
  }
  function cloneObject(ref) {
    report.clones++;
    const r = ref.resolve();
    const d = doc.newDictionary();
    r.forEach((x, k) => { if (k !== 'Length') d.put(k, deepCopy(x)); });
    if (ref.isStream()) return doc.addRawStream(rawStreamBytes(ref), d);
    return doc.addObject(d);
  }

  // ---------- Seitengeometrie ----------
  const nPages = doc.countPages();
  report.pages = nPages;
  const geo = [];
  for (let i = 0; i < nPages; i++) {
    const page = doc.findPage(i);
    const media = numArray(page.getInheritable('MediaBox'));
    const pg = o.pages[i] || {};
    let trim = media;
    if (pg.trim) {
      // Abstände zur Seitenkante auf 0,001 pt gerundet
      const r3 = (v) => Math.round(v * 1000) / 1000;
      const L = r3(pg.trim[0] - media[0]), B = r3(pg.trim[1] - media[1]), R = r3(media[2] - pg.trim[2]), T = r3(media[3] - pg.trim[3]);
      trim = [media[0] + L, media[1] + B, media[2] - R, media[3] - T];
    }
    const s = pg.rescale && pg.scale && pg.scale !== 1 ? pg.scale : 1;
    const origin = o.cropToTrim ? [trim[0], trim[1]] : [0, 0];
    const T = [1 / s, 0, 0, 1 / s, -origin[0] / s, -origin[1] / s];
    geo.push({ media, trim, bleed: pg.bleed || media, s, T, wrap: s !== 1 || origin[0] !== 0 || origin[1] !== 0 });
  }

  // ---------- Durchlauf über alle Inhaltsströme ----------
  // pass 'analyze': nur Bildplatzierungen messen (für maxDpi); pass 'rewrite': umschreiben
  const visitedResources = new Set(); // Ressourcen von Inhalten (nicht Masken), zum Aufräumen
  const xoUse = new Map(); // Ressourcen-Wörterbuch -> {renamed:Set, kept:Set} für XObject-Namen
  const placements = new Map(); // "strom:op" -> {w,h} größte Darstellung in pt
  let pass = 'rewrite';
  let done = new Set();

  function processStream(ref, resources, st0, mode) {
    const key = numOf(ref);
    if (key !== null) {
      const memo = pass === 'analyze' ? `${key}|${mode}|${st0.ctm.map((v) => v.toFixed(3)).join(',')}` : `${key}|${mode}`;
      if (done.has(memo)) return;
      done.add(memo);
    }
    const bytes = streamBytes(ref);
    const ops = parseContent(bytes);
    if (ops.length && ops[0].op === 'd1') return; // farblose Type3-Glyphe: Farbe kommt vom Text
    const repl = new Map();
    const stack = [];
    let st = { ...st0 };
    const res = (cat, nm) => sub(resources, cat, nm);
    const normal = mode !== 'mask';
    if (normal && pass === 'rewrite' && resources && !resources.isNull()) visitedResources.add(resources);
    // Masken erben den Farbraum vom Aufrufer. Hat die Seite ihn auf CMYK umgeschaltet, bekommt der Maskenstrom
    // sein ursprüngliches RGB-cs vorangestellt (sonst rechnet z. B. eine Luminanz-Maske mit falschen Farben).
    const csSet = { fill: false, stroke: false };
    let maskPrefix = '';
    const recolor = normal && pass === 'rewrite';

    ops.forEach((op, k) => {
      const a = op.operands;
      switch (op.op) {
        case 'q': stack.push({ ...st }); break;
        case 'Q': st = stack.pop() || st; break;
        case 'cm': if (a.length === 6) st.ctm = mul(a, st.ctm); break;
        case 'cs': case 'CS': {
          const side = op.op === 'cs' ? 'fill' : 'stroke';
          const info = lookupCS(a[0] && a[0].name, resources);
          st[side] = info;
          csSet[side] = true;
          if (recolor && isRgbInfo(info) && target !== 'rgb') {
            // Nach cs gilt die Anfangsfarbe (RGB-Schwarz); Figma verlässt sich bei Text darauf -> mit umrechnen
            const m = mapper.vector(info.profile, 0, 0, 0);
            repl.set(k, `/${targetCS} ${op.op} ${fmtColor(m.v)} ${side === 'fill' ? 'sc' : 'SC'}`);
            st[side] = { ...info, converted: true, black: m.black };
          } else if (recolor && info.kind === 'pattern' && info.base && isRgbInfo(info.base) && target !== 'rgb') warn('Ungefärbte Muster mit RGB-Grundfarbe bleiben RGB');
          else if (recolor && ['indexed', 'lab', 'spot'].includes(info.kind)) warn('Farbraum ' + info.kind + ' im Inhaltsstrom bleibt unverändert');
          break;
        }
        case 'sc': case 'scn': case 'SC': case 'SCN': {
          const side = op.op === 'sc' || op.op === 'scn' ? 'fill' : 'stroke';
          const nums = a.filter((x) => typeof x === 'number');
          const pat = a.find((x) => x && x.name);
          if (pat) processPattern(resources, pat.name, st, mode);
          const info = st[side];
          if (!normal && pass === 'rewrite' && !csSet[side] && info.converted && info.obj && !maskPrefix.includes(side === 'fill' ? ' cs' : ' CS')) {
            maskPrefix += `/HPmaskcs ${side === 'fill' ? 'cs' : 'CS'} `;
            if (resources && !resources.isNull()) { if (resources.get('ColorSpace').isNull()) resources.put('ColorSpace', doc.newDictionary()); resources.get('ColorSpace').put('HPmaskcs', info.obj); }
          }
          if (recolor && isRgbInfo(info) && nums.length === 3 && !pat) {
            const m = mapper.vector(info.profile, nums[0], nums[1], nums[2]);
            st[side] = { ...info, black: m.black };
            if (m.v) { repl.set(k, fmtColor(m.v) + (target === 'rgb' ? ' ' + op.op : side === 'fill' ? ' sc' : ' SC')); report.colorOps++; }
          }
          break;
        }
        case 'rg': case 'RG': {
          const side = op.op === 'rg' ? 'fill' : 'stroke';
          if (recolor) {
            const m = mapper.vector(null, a[0], a[1], a[2]);
            if (m.v) {
              const opn = target === 'cmyk' ? (side === 'fill' ? 'k' : 'K') : target === 'gray' ? (side === 'fill' ? 'g' : 'G') : op.op;
              repl.set(k, fmtColor(m.v) + ' ' + opn);
              report.colorOps++;
            }
            st[side] = { kind: target === 'rgb' ? 'rgb' : target, profile: null, black: m.black };
          } else st[side] = { kind: target === 'rgb' ? 'rgb' : target, profile: null };
          break;
        }
        case 'f': case 'F': case 'f*': case 'B': case 'B*': case 'b': case 'b*': case 'S': case 's':
        case 'Tj': case 'TJ': case "'": case '"': {
          if (!recolor) break;
          // Unsichtbarer Text zählt nicht: Figma legt Text zusätzlich als Type3-Schrift mit leeren Glyphen ab
          // (für Suche/Kopieren), sichtbar sind die Pfade. Ebenso Darstellungsmodus 3/7.
          if (/^T|'|"/.test(op.op) && (st.fontInvisible || st.textRender === 3 || st.textRender === 7)) break;
          const sides = op.op === 'S' || op.op === 's' ? ['stroke'] : /^[Bb]/.test(op.op) ? ['fill', 'stroke'] : ['fill'];
          for (const sd of sides) { const bl = st[sd] && st[sd].black; if (bl === 'pure') report.pureBlack++; else if (bl === 'rich') report.richBlack++; }
          break;
        }
        case 'g': st.fill = { kind: 'gray' }; break;
        case 'G': st.stroke = { kind: 'gray' }; break;
        case 'k': st.fill = { kind: 'cmyk' }; break;
        case 'K': st.stroke = { kind: 'cmyk' }; break;
        case 'sh': processShadingRes(resources, 'Shading', a[0].name, mode); break;
        case 'Do': {
          const nm = a[0] && a[0].name;
          const x = res('XObject', nm);
          if (!x || x.isNull()) { warn('XObject /' + nm + ' fehlt'); break; }
          const sub = x.resolve().get('Subtype').asName();
          if (sub === 'Image') {
            const pk = `${key}:${k}`;
            const wPt = Math.hypot(st.ctm[0], st.ctm[1]), hPt = Math.hypot(st.ctm[2], st.ctm[3]);
            if (pass === 'analyze') {
              const p = placements.get(pk);
              placements.set(pk, { w: Math.max(wPt, p ? p.w : 0), h: Math.max(hPt, p ? p.h : 0) });
            } else {
              const p = placements.get(pk) || { w: wPt, h: hPt };
              const newRef = processImage(x, p, mode);
              if (resources && !resources.isNull()) {
                if (!xoUse.has(resources)) xoUse.set(resources, { renamed: new Set(), kept: new Set() });
                xoUse.get(resources)[newRef !== x ? 'renamed' : 'kept'].add(nm);
              }
              if (newRef !== x) {
                const own = ownXObjects(resources);
                const newName = `${nm}_h${numOf(newRef)}`;
                own.put(newName, newRef);
                repl.set(k, `/${newName} Do`);
              }
            }
          } else if (sub === 'Form') {
            let form = x;
            if (normal && pass === 'rewrite' && sharedWithMask(x)) {
              form = cloneObject(x);
              ownXObjects(resources).put(nm, form);
            }
            const f = form.resolve();
            const m = f.get('Matrix').isNull() ? IDENT : numArray(f.get('Matrix'));
            let r = f.get('Resources');
            if (r.isNull()) r = resources;
            if (normal && pass === 'rewrite') fixGroupCS(f.get('Group'));
            if (pass === 'rewrite' && !done.has(`${numOf(form)}|${mode}`)) report.forms++;
            processStream(form, r, { ...st, ctm: mul(m, st.ctm) }, normal ? 'normal' : 'mask');
          }
          break;
        }
        case 'gs': {
          const g = res('ExtGState', a[0].name);
          if (!g || g.isNull()) break;
          const sm = g.resolve().get('SMask');
          if (!sm.isNull() && sm.resolve().isDictionary()) {
            const G = sm.resolve().get('G');
            if (!G.isNull()) {
              if (pass === 'rewrite' && !done.has(`${numOf(G)}|mask`)) report.maskForms++;
              const f = G.resolve();
              const m = f.get('Matrix').isNull() ? IDENT : numArray(f.get('Matrix'));
              processStream(G, f.get('Resources'), { ...st, ctm: mul(m, st.ctm) }, 'mask');
            }
          }
          break;
        }
        case 'Tf': {
          const f = res('Font', a[0].name);
          st.fontInvisible = false;
          if (f && !f.isNull() && f.resolve().get('Subtype').asName() === 'Type3') {
            processType3(f, resources, st, mode);
            st.fontInvisible = type3Invisible(f);
          }
          break;
        }
        case 'Tr': st.textRender = a[0]; break;
        case 'BI': {
          const d = op.inline.dict;
          const cs = d.ColorSpace || d.CS;
          if (recolor && target !== 'rgb' && !d.ImageMask && !d.IM && cs && ['RGB', 'DeviceRGB'].includes(cs.name)) warn('RGB-Inline-Bild bleibt unverändert');
          break;
        }
        default: break;
      }
    });
    if (pass === 'rewrite' && maskPrefix) {
      const body = rewriteContent(bytes, ops, repl);
      const pre = new TextEncoder().encode(maskPrefix + '\n');
      const all = new Uint8Array(pre.length + body.length);
      all.set(pre); all.set(body, pre.length);
      ref.writeStream(all);
    } else if (pass === 'rewrite' && repl.size) ref.writeStream(rewriteContent(bytes, ops, repl));
  }

  /** XObject-Unterwörterbuch, das gefahrlos geändert werden kann (nicht mit Masken geteilt). */
  function ownXObjects(resources) {
    let x = resources.get('XObject');
    if (x.isNull()) { x = doc.newDictionary(); resources.put('XObject', x); return x; }
    if (sharedWithMask(x)) { const c = deepCopy(x.resolve()); resources.put('XObject', c); report.clones++; return c; }
    return x.resolve();
  }

  function fixGroupCS(group) {
    if (!group || group.isNull() || target === 'rgb') return;
    const g = group.resolve();
    if (!g.get('CS').isNull() && isRgbInfo(classify(g.get('CS')))) g.put('CS', name(targetCS));
  }

  /** Type3-Schrift ohne zeichnende Befehle in den Glyphen (Figmas unsichtbarer Suchtext)? */
  const invisibleFonts = new Map();
  function type3Invisible(fontRef) {
    const k = numOf(fontRef);
    if (k !== null && invisibleFonts.has(k)) return invisibleFonts.get(k);
    let painting = false;
    fontRef.resolve().get('CharProcs').resolve().forEach((g) => {
      if (painting) return;
      for (const op of parseContent(streamBytes(g))) if (['f', 'F', 'f*', 'B', 'B*', 'b', 'b*', 'S', 's', 'sh', 'Do', 'BI', 'Tj', 'TJ', "'", '"'].includes(op.op)) { painting = true; break; }
    });
    if (k !== null) invisibleFonts.set(k, !painting);
    return !painting;
  }

  function processType3(fontRef, parentRes, st, mode) {
    const k = 'f' + numOf(fontRef) + mode;
    if (done.has(k)) return;
    done.add(k);
    if (pass === 'rewrite') report.type3Fonts++;
    const font = fontRef.resolve();
    let r = font.get('Resources');
    if (r.isNull()) r = parentRes;
    font.get('CharProcs').resolve().forEach((glyph) => processStream(glyph, r, st, mode === 'mask' ? 'mask' : 'glyph0'));
  }

  function processPattern(resources, nm, st, mode) {
    let p = sub(resources, 'Pattern', nm);
    if (!p) return;
    const normal = mode !== 'mask';
    if (normal && pass === 'rewrite' && sharedWithMask(p)) {
      p = cloneObject(p);
      resources.get('Pattern').put(nm, p);
    }
    const pr = p.resolve();
    const type = pr.get('PatternType').asNumber();
    if (type === 2) {
      if (pass !== 'rewrite') return;
      let s = pr.get('Shading');
      if (normal && sharedWithMask(s)) { s = cloneObject(s); pr.put('Shading', s); }
      convertShading(s, mode);
    } else if (type === 1) {
      let r = pr.get('Resources');
      if (r.isNull()) r = resources;
      const m = pr.get('Matrix').isNull() ? IDENT : numArray(pr.get('Matrix'));
      processStream(p, r, { fill: { kind: 'gray' }, stroke: { kind: 'gray' }, ctm: m }, mode);
    }
  }

  function processShadingRes(resources, cat, nm, mode) {
    if (pass !== 'rewrite') return;
    let s = sub(resources, cat, nm);
    if (!s) return;
    if (mode !== 'mask' && sharedWithMask(s)) { s = cloneObject(s); resources.get(cat).put(nm, s); }
    convertShading(s, mode);
  }

  const doneShadings = new Set();
  function convertShading(sRef, mode) {
    const k = numOf(sRef);
    if (k !== null) { if (doneShadings.has(k)) return; doneShadings.add(k); }
    const s = sRef.resolve();
    const info = classify(s.get('ColorSpace'));
    if (mode !== 'mask' && target !== 'rgb' && isRgbInfo(info)) {
      const r = sh.convert(sRef, (c) => mapper.plain(info.profile, c[0], c[1], c[2]), targetCS, nOut);
      if (r.warning) warn(r.warning);
      else { report.shadings++; report.shadingPieces += r.pieces; }
    } else if (o.illustrator && !s.get('Function').isNull() && sh.hasType4(s.get('Function'))) {
      // Maske oder schon passender Farbraum: nur PostScript-Funktion ersetzen (Farbraum bleibt)
      s.put('Function', sh.replaceType4(s.get('Function')));
      report.functionsReplaced++;
    }
  }

  // ---------- Bilder ----------
  const imageMemo = new Map();
  function needsColor(info) {
    return target !== 'rgb' && (isRgbInfo(info) || (info.kind === 'indexed' && isRgbInfo(info.base)));
  }
  /** Liefert das (ggf. neue) Bildobjekt für eine Platzierung mit Darstellungsgröße p (pt). */
  function processImage(ref, p, mode) {
    const im = ref.resolve();
    if (im.get('ImageMask').isBoolean() && im.get('ImageMask').asBoolean()) return ref;
    const W = im.get('Width').asNumber(), H = im.get('Height').asNumber();
    let tw = W, th = H;
    if (o.maxDpi) {
      tw = Math.min(W, Math.max(1, Math.round((p.w * o.maxDpi) / 72)));
      th = Math.min(H, Math.max(1, Math.round((p.h * o.maxDpi) / 72)));
    }
    const info = classify(im.get('ColorSpace'));
    const color = mode !== 'mask' && needsColor(info);
    const down = tw < W || th < H;
    if (!color && !down) return ref;
    const key = `${numOf(ref)}|${tw}x${th}|${color}`;
    if (imageMemo.has(key)) return imageMemo.get(key);
    // Kopie statt Umschreiben, wenn die Quelle noch für andere Platzierungen oder Masken gebraucht wird
    const copy = down || !!o.maxDpi || (color && sharedWithMask(ref));
    if (color && sharedWithMask(ref)) report.clones++;
    const out = buildImage(ref, im, info, tw, th, color, copy);
    imageMemo.set(key, out);
    return out;
  }

  function buildImage(ref, im, info, tw, th, color, copy) {
    const isDct = /DCTDecode/.test(im.get('Filter').toString());
    const px = readPixels(mupdf, doc, ref);
    let { w, h, n, pixels } = px;
    if (tw < w || th < h) { pixels = resample(pixels, w, h, n, tw, th); w = tw; h = th; report.imagesDownsampled++; }
    let csOut = im.get('ColorSpace');
    if (info.kind === 'indexed') csOut = im.get('ColorSpace').resolve().get(1);
    let bytes, filter;
    if (color && px.isRGB) {
      const profile = info.kind === 'indexed' ? info.base.profile : info.profile;
      pixels = cms.source(profile).convertPixels8(pixels, w * h);
      n = nOut;
      csOut = name(targetCS);
      report.images++;
    } else if (color) warn('Bild konnte nicht als RGB gelesen werden');
    if (color || isDct) { bytes = encodeJpeg({ width: w, height: h, channels: n, data: pixels, quality: o.jpegQuality }); filter = 'DCTDecode'; }
    else { bytes = pixels; filter = null; }
    const d = copy ? doc.newDictionary() : im;
    if (copy) im.forEach((v, k) => { if (!['Length', 'Filter', 'DecodeParms', 'Decode', 'SMask', 'Width', 'Height', 'ColorSpace', 'BitsPerComponent'].includes(k)) d.put(k, deepCopy(v)); });
    d.put('Width', w); d.put('Height', h); d.put('BitsPerComponent', 8); d.put('ColorSpace', csOut);
    d.delete('Decode'); d.delete('DecodeParms'); d.delete('SMaskInData');
    // SMask in passender Größe
    const sm = im.get('SMask');
    if (!sm.isNull()) {
      const sw = sm.resolve().get('Width').asNumber(), shh = sm.resolve().get('Height').asNumber();
      const mw = Math.max(1, Math.round((sw * w) / px.w)), mh = Math.max(1, Math.round((shh * h) / px.h));
      d.put('SMask', mw < sw || mh < shh ? maskVariant(sm, mw, mh) : sm);
    }
    if (filter) d.put('Filter', name(filter)); else d.delete('Filter');
    if (copy) return filter ? doc.addRawStream(bytes, d) : doc.addStream(bytes, d);
    if (filter) ref.writeRawStream(bytes); else ref.writeStream(bytes);
    return ref;
  }

  function maskVariant(ref, tw, th) {
    const key = `m${numOf(ref)}|${tw}x${th}`;
    if (imageMemo.has(key)) return imageMemo.get(key);
    const im = ref.resolve();
    const px = readPixels(mupdf, doc, ref);
    const pixels = resample(px.pixels, px.w, px.h, px.n, tw, th);
    const d = doc.newDictionary();
    im.forEach((v, k) => { if (!['Length', 'Filter', 'DecodeParms', 'Width', 'Height', 'BitsPerComponent', 'Decode'].includes(k)) d.put(k, deepCopy(v)); });
    d.put('Width', tw); d.put('Height', th); d.put('BitsPerComponent', 8);
    if (d.get('ColorSpace').isNull()) d.put('ColorSpace', name('DeviceGray'));
    const out = doc.addStream(pixels, d);
    imageMemo.set(key, out);
    return out;
  }

  // ---------- Seiten durchlaufen ----------
  function runPages() {
    done = new Set();
    for (let i = 0; i < nPages; i++) {
      const page = doc.findPage(i);
      const resources = page.getInheritable('Resources');
      if (pass === 'rewrite') fixGroupCS(page.get('Group'));
      const st = { fill: { kind: 'gray' }, stroke: { kind: 'gray' }, ctm: geo[i].T };
      const contents = page.get('Contents');
      const list = [];
      if (contents.resolve().isArray()) contents.resolve().forEach((c) => list.push(c)); else if (!contents.isNull()) list.push(contents);
      // Mehrteiliger Inhalt: Zustand läuft über die Teile weiter -> wie ein Strom behandeln (Teile selten)
      for (const c of list) processStream(c, resources, st, 'normal');
      const annots = page.get('Annots');
      if (!annots.isNull()) annots.resolve().forEach((an) => {
        const ap = an.resolve().get('AP');
        if (ap.isNull()) return;
        const N = ap.resolve().get('N');
        const forms = [];
        if (N.isStream()) forms.push(N); else if (!N.isNull()) N.resolve().forEach((s) => s.isStream() && forms.push(s));
        for (const f of forms) { const r = f.resolve().get('Resources'); processStream(f, r.isNull() ? resources : r, st, 'normal'); }
      });
    }
  }
  if (o.maxDpi) { pass = 'analyze'; runPages(); }
  pass = 'rewrite';
  runPages();

  // XObject-Namen, die nur noch umbenannt benutzt werden, entfernen (sonst bleiben die RGB-Bilder zusätzlich in der Datei)
  for (const [r, u] of xoUse) {
    const x = r.get('XObject');
    if (x.isNull()) continue;
    for (const nm of u.renamed) if (!u.kept.has(nm)) x.resolve().delete(nm);
  }

  // Nicht mehr benutzte RGB-Farbräume aus den Ressourcen der Inhalte entfernen (mit Masken geteilte bleiben)
  if (target !== 'rgb') for (const r of visitedResources) {
    if (sharedWithMask(r)) continue;
    const csd = r.get('ColorSpace');
    if (!csd.isNull() && sharedWithMask(csd)) continue;
    if (csd.isNull()) continue;
    const drop = [];
    csd.resolve().forEach((v, k) => { if (isRgbInfo(classify(v))) drop.push(k); });
    for (const k of drop) csd.resolve().delete(k);
  }

  // ---------- Illustrator: verbleibende PostScript-Funktionen überall ersetzen ----------
  if (o.illustrator) {
    const replaced = new Map();
    const fixVal = (v) => {
      if (!v.isIndirect() || !v.isStream()) return null;
      const r = v.resolve();
      if (!r.get('FunctionType').isNumber() || r.get('FunctionType').asNumber() !== 4) return null;
      const n = v.asIndirect();
      if (!replaced.has(n)) { replaced.set(n, sh.replaceType4(v)); report.functionsReplaced++; }
      return replaced.get(n);
    };
    const sweep = (c, depth) => {
      if (depth > 6) return;
      if (c.isDictionary()) c.forEach((v, k) => { const nv = fixVal(v); if (nv) c.put(k, nv); else if (!v.isIndirect() && (v.isDictionary() || v.isArray())) sweep(v, depth + 1); });
      else if (c.isArray()) for (let i = 0; i < c.length; i++) { const v = c.get(i); const nv = fixVal(v); if (nv) c.put(i, nv); else if (!v.isIndirect() && (v.isDictionary() || v.isArray())) sweep(v, depth + 1); }
    };
    const count = doc.countObjects();
    for (let n = 1; n < count; n++) {
      let r;
      try { r = doc.newIndirect(n).resolve(); } catch { continue; }
      if (r.isDictionary() || r.isArray()) sweep(r, 0);
    }
  }

  // ---------- Seitentransformation und Boxen ----------
  const tf = (T, b) => {
    const p = [[b[0], b[1]], [b[2], b[3]]].map(([x, y]) => [T[0] * x + T[2] * y + T[4], T[1] * x + T[3] * y + T[5]]);
    return [Math.min(p[0][0], p[1][0]), Math.min(p[0][1], p[1][1]), Math.max(p[0][0], p[1][0]), Math.max(p[0][1], p[1][1])];
  };
  const clip = (b, m) => [Math.max(b[0], m[0]), Math.max(b[1], m[1]), Math.min(b[2], m[2]), Math.min(b[3], m[3])];
  for (let i = 0; i < nPages; i++) {
    const page = doc.findPage(i);
    const g = geo[i];
    if (g.wrap) {
      const pre = doc.addStream(new TextEncoder().encode(`q ${g.T.map(fmtNum).join(' ')} cm\n`), doc.newDictionary());
      const post = doc.addStream(new TextEncoder().encode('\nQ\n'), doc.newDictionary());
      const list = doc.newArray();
      list.push(pre);
      const c = page.get('Contents');
      if (c.resolve().isArray()) c.resolve().forEach((x) => list.push(x)); else list.push(c);
      list.push(post);
      page.put('Contents', list);
      if (!page.get('Annots').isNull() && page.get('Annots').resolve().length) warn('Anmerkungen werden beim Verschieben/Skalieren nicht mitbewegt');
    }
    const trim = tf(g.T, g.trim);
    const media = o.cropToTrim ? trim : tf(g.T, g.media);
    page.put('MediaBox', arr(media));
    page.delete('CropBox');
    if (o.cropToTrim) {
      for (const b of ['CropBox', 'BleedBox', 'TrimBox']) page.put(b, arr(media));
    } else if (o.trimBoxes || o.pdfx4) {
      page.put('TrimBox', arr(trim));
      page.put('BleedBox', arr(clip(tf(g.T, g.bleed), media)));
    }
  }

  // ---------- OutputIntent, PDF/X-4, Titel ----------
  const now = o.now || new Date();
  const trailer = doc.getTrailer();
  const catalog = trailer.get('Root').resolve();
  let infoRef = trailer.get('Info');
  if (infoRef.isNull()) { infoRef = doc.addObject(doc.newDictionary()); trailer.put('Info', infoRef); }
  const info = infoRef.resolve();
  const str = (k) => { const v = info.get(k); return v.isNull() ? null : v.asString(); };
  if (o.title) info.put('Title', doc.newString(o.title));
  if (target !== 'rgb' && o.profileBytes) {
    const icc = doc.addStream(o.profileBytes, doc.newDictionary());
    icc.resolve().put('N', cms.nOut);
    const oi = doc.newDictionary();
    oi.put('Type', name('OutputIntent'));
    oi.put('S', name('GTS_PDFX'));
    oi.put('OutputConditionIdentifier', doc.newString('Custom'));
    oi.put('OutputCondition', doc.newString(o.profileName || 'Custom'));
    oi.put('Info', doc.newString(o.profileName || 'Custom'));
    oi.put('DestOutputProfile', icc);
    const a = doc.newArray();
    a.push(doc.addObject(oi));
    catalog.put('OutputIntents', a);
  }
  const changed = report.colorOps || report.images || report.imagesDownsampled || report.shadings || o.pdfx4 || o.trimBoxes || o.cropToTrim || geo.some((g) => g.wrap);
  if (changed) info.put('ModDate', doc.newString(pdfDate(now)));
  const md = catalog.get('Metadata');
  const oldXmp = md.isNull() ? '' : new TextDecoder().decode(streamBytes(md));
  if (o.pdfx4) {
    info.put('GTS_PDFXVersion', doc.newString('PDF/X-4'));
    info.put('Trapped', name('False'));
    if (!str('CreationDate')) info.put('CreationDate', doc.newString(pdfDate(now)));
    const xmp = buildXmp({
      title: str('Title'), creator: str('Creator'), producer: str('Producer'), created: str('CreationDate'), modified: pdfDate(now),
      lang: catalog.get('Lang').isNull() ? null : catalog.get('Lang').asString(), pdfuaPart: /pdfuaid:part>1</.test(oldXmp) ? 1 : null,
    });
    writeMetadata(new TextEncoder().encode(xmp));
  } else if (o.title && oldXmp) {
    const esc = o.title.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    writeMetadata(new TextEncoder().encode(oldXmp.replace(/(<dc:title>[\s\S]*?<rdf:li[^>]*>)[\s\S]*?(<\/rdf:li>)/, `$1${esc}$2`)));
  }
  function writeMetadata(bytes) {
    if (md.isNull()) {
      const d = doc.newDictionary();
      d.put('Type', name('Metadata')); d.put('Subtype', name('XML'));
      catalog.put('Metadata', doc.addRawStream(bytes, d));
    } else { md.resolve().delete('Filter'); md.writeRawStream(bytes); }
  }

  // Schwarz-Bericht
  Object.assign(report, { customColors: mapper.stats.custom, markers: mapper.stats.marker });

  // Nicht 'garbage=compact': mupdf 1.28.6 verliert dabei JPEG-Ströme, auf deren Wörterbuch ein JS-Hüllobjekt zeigt
  const buf = doc.saveToBuffer('garbage,compress,compress-fonts');
  const bytes = buf.asUint8Array().slice();
  buf.destroy();
  doc.destroy();
  if (o.pdfx4 && bytes[5] === 0x31 && bytes[7] > 0x36) bytes[7] = 0x36; // %PDF-1.6 (PDF/X-4)
  report.ms = Date.now() - t0;
  return { bytes, report };
}
