// Rendert Seite 1 zweier PDFs (RGB, 2x) und gibt die Abweichung aus; schreibt PNGs nach out/.
import fs from 'node:fs';
import * as mupdf from 'mupdf';
const [a, b, prefix = 'cmp'] = process.argv.slice(2);
const render = (f) => mupdf.Document.openDocument(fs.readFileSync(f), 'application/pdf').loadPage(0).toPixmap(mupdf.Matrix.scale(2, 2), mupdf.ColorSpace.DeviceRGB, false);
const pa = render(a), pb = render(b);
fs.writeFileSync(`out/${prefix}_a.png`, pa.asPNG());
fs.writeFileSync(`out/${prefix}_b.png`, pb.asPNG());
const x = pa.getPixels(), y = pb.getPixels();
let sum = 0, big = 0;
for (let i = 0; i < x.length; i++) { const d = Math.abs(x[i] - y[i]); sum += d; if (d > 24) big++; }
console.log(pa.getWidth() + 'x' + pa.getHeight(), 'mittlere Abw.', (sum / x.length).toFixed(3), '/255, Anteil > 24:', (100 * big / x.length).toFixed(3) + ' %');
