// Kleine nachgestellte Figma-API für Node-Tests des Hauptprogramms (nur die Teile, die das Plugin benutzt).
// Bewusst schlicht: Knoten mit Eigenschaften, Kinder, absolute Lage, Plugin-Daten, Grid-Styles, Bilder.

let nextId = 1;
const MIXED = Symbol('mixed');

class Node {
  constructor(type, props = {}) {
    this.id = `${nextId++}:1`; this.type = type; this.name = type; this.parent = null; this.children = [];
    this.x = 0; this.y = 0; this.width = 100; this.height = 100; this.visible = true; this.locked = false; this.removed = false;
    this.fills = []; this.strokes = []; this.strokeWeight = 1; this.strokeAlign = 'CENTER'; this.rotation = 0; this.opacity = 1;
    this.layoutGrids = []; this.gridStyleId = ''; this.clipsContent = false; this._data = {};
    Object.assign(this, props);
  }
  get absoluteTransform() { let x = this.x, y = this.y; for (let p = this.parent; p && p.type !== 'PAGE' && p.type !== 'DOCUMENT'; p = p.parent) { x += p.x; y += p.y; } return [[1, 0, x], [0, 1, y]]; }
  get absoluteBoundingBox() {
    const t = this.absoluteTransform;
    // gedrehte Linie (-90°): läuft vom Startpunkt nach unten
    if (this.type === 'LINE' && Math.abs(Math.abs(this.rotation) - 90) < 1e-9) return { x: t[0][2], y: t[1][2], width: this.height, height: this.width };
    if (this.type === 'GROUP' && this.children.length) {
      const bs = this.children.map((c) => c.absoluteBoundingBox);
      const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y)), x1 = Math.max(...bs.map((b) => b.x + b.width)), y1 = Math.max(...bs.map((b) => b.y + b.height));
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    }
    return { x: t[0][2], y: t[1][2], width: this.width, height: this.height };
  }
  resize(w, h) { this.width = w; this.height = h; }
  resizeWithoutConstraints(w, h) { this.resize(w, h); }
  appendChild(n) { if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1); n.parent = this; this.children.push(n); }
  insertChild(i, n) { if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1); n.parent = this; this.children.splice(i, 0, n); }
  remove() { this.removed = true; if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
  findAll(fn = () => true) { const out = []; const walk = (n) => { for (const c of n.children) { if (fn(c)) out.push(c); walk(c); } }; walk(this); return out; }
  findOne(fn) { return this.findAll(fn)[0] || null; }
  setPluginData(k, v) { this._data[k] = v; }
  getPluginData(k) { return this._data[k] || ''; }
  clone() {
    const copy = JSON.parse(JSON.stringify({ ...this, parent: undefined, children: undefined, _data: undefined, id: undefined }));
    const c = this instanceof Text ? Object.assign(new Text({}), copy) : new Node(this.type, copy);
    c._data = { ...this._data };
    c.exportAsync = this.exportAsync;
    for (const ch of this.children) c.appendChild(ch.clone());
    if (this.parent) this.parent.insertChild(this.parent.children.indexOf(this) + 1, c);
    return c;
  }
  async setGridStyleIdAsync(id) { this.gridStyleId = id; const st = globalThis.figma._styles.find((x) => x.id === id); this.layoutGrids = st ? JSON.parse(JSON.stringify(st.layoutGrids)) : []; }
}
class Text extends Node {
  constructor(props) { super('TEXT', props); this.characters = props && props.characters || 'Text'; this.segments = null; }
  getStyledTextSegments() { return this.segments || [{ start: 0, end: this.characters.length, fills: this.fills }]; }
  getRangeAllFontNames() { return [{ family: 'Inter', style: 'Regular' }]; }
  setRangeFills(s, e, f) { const seg = this.segments.find((x) => x.start === s); seg.fills = f; }
}

// Tarif wie in der Testdatei: Starter mit 3 Seiten, mehr erlaubt Figma nicht (createPage wirft dann).
export const STARTER_PAGE_LIMIT = 3;
export const STARTER_PAGE_ERROR = 'in createPage: The Starter plan only comes with 3 pages. Upgrade to Professional for unlimited pages';

export function createFigma({ exportPdf = new Uint8Array([37, 80, 68, 70]), images = {}, pages = 3, plan = 'starter' } = {}) {
  nextId = 1;
  const page = new Node('PAGE', { name: 'Seite 1' });
  const others = Array.from({ length: Math.max(0, pages - 1) }, (_, i) => Object.assign(new Node('PAGE', { name: 'Seite ' + (i + 2) }), { selection: [] }));
  const styles = [];
  const notes = [];
  const figma = {
    mixed: MIXED,
    currentPage: Object.assign(page, { selection: [] }),
    root: { children: [page, ...others] },
    viewport: { center: { x: 0, y: 0 }, scrollAndZoomIntoView() {} },
    notify: (t) => notes.push(t),
    _notes: notes,
    _styles: styles,
    createFrame: () => { const n = new Node('FRAME'); n.exportAsync = async () => exportPdf; figma.currentPage.appendChild(n); return n; },
    createSlice: () => { const n = new Node('SLICE'); figma.currentPage.appendChild(n); return n; },
    createLine: () => { const n = new Node('LINE', { height: 0 }); figma.currentPage.appendChild(n); return n; },
    createRectangle: () => { const n = new Node('RECTANGLE'); page.appendChild(n); return n; },
    createText: () => { const n = new Text({}); page.appendChild(n); return n; },
    group: (nodes, parent, index) => {
      const g = new Node('GROUP');
      if (index !== undefined) parent.insertChild(index, g); else parent.appendChild(g);
      for (const n of nodes) g.appendChild(n);
      // Gruppen haben keine eigene Verschiebung: Lage der Kinder bleibt relativ zum Elternteil
      g.x = 0; g.y = 0;
      return g;
    },
    createPage: () => {
      if (plan === 'starter' && figma.root.children.length >= STARTER_PAGE_LIMIT) throw new Error(STARTER_PAGE_ERROR);
      const pg = new Node('PAGE', { name: 'Seite' }); pg.selection = []; figma.root.children.push(pg); return pg; },
    setCurrentPageAsync: async (pg) => { figma.currentPage = pg; },
    createGridStyle: () => { const s = { id: `S:${styles.length + 1}`, name: '', layoutGrids: [], remove() { styles.splice(styles.indexOf(s), 1); } }; styles.push(s); return s; },
    getLocalGridStylesAsync: async () => [...styles],
    getNodeByIdAsync: async (id) => figma.root.children.flatMap((pg) => [pg, ...pg.findAll()]).find((n) => n.id === id) || null,
    getImageByHash: (hash) => (images[hash] ? { getSizeAsync: async () => images[hash] } : null),
    loadFontAsync: async () => {},
    clientStorage: { _d: {}, async getAsync(k) { return this._d[k]; }, async setAsync(k, v) { this._d[k] = v; } },
    util: { solidPaint: (hex) => ({ type: 'SOLID', color: { r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 }, opacity: 1 }) },
  };
  return { figma, page, Node, Text };
}

export const solid = (r, g, b, extra = {}) => ({ type: 'SOLID', color: { r, g, b }, opacity: 1, visible: true, blendMode: 'NORMAL', ...extra });
