// Erzeugt README.md und NOTICE aus docs-src/ (Name, Links und Anbieter aus src/config.js). Aufruf: npm run docs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const { CONFIG } = await import('../src/config.js');
const VARS = {
  NAME: CONFIG.NAME, WEBSITE_URL: CONFIG.WEBSITE_URL, FEEDBACK_URL: CONFIG.FEEDBACK_URL, ROADMAP_URL: CONFIG.ROADMAP_URL,
  COMPANY: CONFIG.COMPANY.name, YEAR: new Date().getFullYear(),
};
for (const f of ['README.md', 'NOTICE']) {
  const s = fs.readFileSync(path.join(ROOT, 'docs-src', f), 'utf8').replace(/\{\{(\w+)\}\}/g, (m, k) => (k in VARS ? String(VARS[k]) : m));
  fs.writeFileSync(path.join(ROOT, f), s);
  console.log(f);
}
