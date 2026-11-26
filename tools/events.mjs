// Malbefehle mit wirksamer Farbe (Prüf-Orakel). Aufruf: node tools/events.mjs datei.pdf [datei2.pdf ...]
import fs from 'node:fs';
import { paintEvents } from '../test/lib/inspect.mjs';
const files = process.argv.slice(2);
const lists = files.map((f) => paintEvents(new Uint8Array(fs.readFileSync(f))).map((e) => `${e.kind.slice(0, 9).padEnd(9)} ${(e.inMask ? 'M ' : '') + e.cs.slice(0, 12)} ${e.color.map((v) => v.toFixed(4)).join(' ')}${e.w ? ' ' + e.w + 'x' + e.h : ''} a${e.alpha.toFixed(2)}`));
const n = Math.max(...lists.map((l) => l.length));
for (let i = 0; i < n; i++) console.log(String(i).padStart(2), lists.map((l) => (l[i] || '').padEnd(62)).join('| '));
