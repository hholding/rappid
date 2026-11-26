// Bausteine der Oberfläche (ohne Framework): Karten mit Zeilen, Kapseln, runde Schalter, Auswahl mit Suche.
import { t, num } from './i18n.js';
import WORDMARK from '../../../assets/rappid-wordmark.svg';

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const svg = (d, size = 16, sw = 1.4) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', sw); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = d;
  return s;
};
/** Eigene, weich gezeichnete Symbole (runde Enden, 16er Raster). */
export const icon = {
  create: () => svg('<rect x="2.5" y="2.5" width="11" height="11" rx="3"/><path d="M8 5.5v5M5.5 8h5"/>'),
  review: () => svg('<circle cx="7" cy="7" r="4.5"/><path d="M10.4 10.4L13.5 13.5M5.2 7l1.3 1.3 2.4-2.6"/>'),
  export: () => svg('<path d="M8 10V2.5M5 5.2L8 2.3l3 2.9"/><path d="M3 9v3a1.5 1.5 0 001.5 1.5h7A1.5 1.5 0 0013 12V9"/>'),
  colors: () => svg('<circle cx="6" cy="6.3" r="3.6"/><circle cx="10" cy="6.3" r="3.6"/><circle cx="8" cy="10" r="3.6"/>'),
  history: () => svg('<path d="M2.6 8a5.4 5.4 0 101.6-3.8"/><path d="M2.5 2.5v2.2h2.2M8 5.2V8l2 1.3"/>'),
  settings: () => svg('<path d="M3 4.5h6M12 4.5h1M3 11.5h1M7 11.5h6"/><circle cx="10.5" cy="4.5" r="1.5"/><circle cx="5.5" cy="11.5" r="1.5"/>'),
  chevronR: () => svg('<path d="M6.5 4.5L10 8l-3.5 3.5"/>'),
  chevronD: () => svg('<path d="M4.5 6.5L8 10l3.5-3.5"/>'),
  plus: () => svg('<path d="M8 3.5v9M3.5 8h9"/>'),
  minus: () => svg('<path d="M3.5 8h9"/>'),
  close: () => svg('<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>'),
  info: () => svg('<circle cx="8" cy="8" r="5.6"/><path d="M8 7.3v3.4M8 5.2v.1"/>', 14),
  search: () => svg('<circle cx="7" cy="7" r="4"/><path d="M10 10l3 3"/>'),
  check: () => svg('<path d="M3.8 8.4l2.7 2.7 5.7-6.2"/>'),
  warn: () => svg('<path d="M8 2.8l5.6 9.7H2.4z"/><path d="M8 6.7v2.6M8 11v.1"/>'),
  error: () => svg('<circle cx="8" cy="8" r="5.6"/><path d="M6 6l4 4M10 6l-4 4"/>'),
  dot: () => svg('<circle cx="8" cy="8" r="3" fill="currentColor"/>'),
  dots: () => svg('<circle cx="3.5" cy="8" r=".9" fill="currentColor"/><circle cx="8" cy="8" r=".9" fill="currentColor"/><circle cx="12.5" cy="8" r=".9" fill="currentColor"/>'),
  download: () => svg('<path d="M8 2.5v7.5M5 7l3 3 3-3M3 12.5h10"/>'),
  rotate: () => svg('<path d="M3 8a5 5 0 018.6-3.4L13 6M13 2.6V6H9.6"/><path d="M13 8a5 5 0 01-8.6 3.4L3 10M3 13.4V10h3.4"/>'),
  target: () => svg('<circle cx="8" cy="8" r="4.5"/><path d="M8 1.8v2.4M8 11.8v2.4M1.8 8h2.4M11.8 8h2.4"/>'),
  trash: () => svg('<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>'),
  file: () => svg('<path d="M4.5 2h4.8L12 4.7V14H4.5z"/><path d="M9.2 2v2.8H12"/>'),
  feedback: () => svg('<path d="M3 3.5h10a1 1 0 011 1v6a1 1 0 01-1 1H8l-3 2.5v-2.5H3a1 1 0 01-1-1v-6a1 1 0 011-1z"/><path d="M5 6.5h6M5 8.8h4"/>'),
  external: () => svg('<path d="M9 3h4v4M13 3L7.5 8.5M11 9.5V13H3V5h3.5"/>'),
};

/** Wortmarke "rappid" (Schrift Platypi Medium als Pfade, Bildmarke); Farbe über currentColor. */
export function wordmark() {
  const d = h('div', { class: 'wordmark' });
  d.innerHTML = WORDMARK;
  return d;
}

/** Runder Schalter. */
export function toggle(on, onChange, { disabled = false, label } = {}) {
  return h('button', { class: 'tgl' + (on ? ' on' : ''), role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label, title: label, disabled, onclick: () => onChange(!on) }, h('span', { class: 'knob' }));
}

/** Segmente als Kapsel: options [{value,label,title,disabled}] */
export function segmented(options, value, onChange, { disabled = false, small = false } = {}) {
  return h('div', { class: 'seg' + (small ? ' small' : '') + (disabled ? ' disabled' : '') }, options.map((o) => h('button', {
    class: o.value === value ? 'on' : '', disabled: disabled || o.disabled, title: o.title,
    onclick: () => o.value !== value && onChange(o.value),
  }, o.label)));
}

/** Auswahlfeld als Kapsel (natives select): options [{value,label,disabled,group,title}] */
export function select(options, value, onChange, { title, wide = false } = {}) {
  const sel = h('select', { title, onchange: (e) => onChange(decodeValue(e.target.value)) });
  let groupEl = null, groupName = null;
  for (const o of options) {
    const opt = h('option', { value: JSON.stringify(o.value), disabled: o.disabled, title: o.title }, o.label);
    if (JSON.stringify(o.value) === JSON.stringify(value)) opt.selected = true;
    if (o.group) {
      if (o.group !== groupName) { groupEl = h('optgroup', { label: o.group }); sel.append(groupEl); groupName = o.group; }
      groupEl.append(opt);
    } else sel.append(opt);
  }
  return h('div', { class: 'select' + (wide ? ' wide' : '') }, sel, h('span', { class: 'select-chev' }, icon.chevronD()));
}
const decodeValue = (v) => { try { return JSON.parse(v); } catch { return v; } };

/** Zahlenfeld als Kapsel: übernimmt beim Verlassen oder Enter; Komma und Punkt werden verstanden. */
export function numberInput(value, onChange, { prefix, suffix, min = 0, decimals, disabled = false, label } = {}) {
  const raw = decimals === undefined ? value : Math.round(value * 10 ** decimals) / 10 ** decimals;
  const shown = num(String(raw));
  const inp = h('input', { type: 'text', inputmode: 'decimal', value: shown, disabled, 'aria-label': label });
  const commit = () => {
    const v = parseFloat(String(inp.value).replace(',', '.'));
    if (!isFinite(v) || v < min) { inp.value = shown; return; }
    if (v !== value) onChange(v);
  };
  inp.addEventListener('change', commit);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
  return h('label', { class: 'num' + (disabled ? ' disabled' : '') }, prefix ? h('span', { class: 'pre' }, prefix) : null, inp, suffix ? h('span', { class: 'suf' }, suffix) : null);
}

/** Kleines Info-Symbol; Klick zeigt die Erklärung in einer Sprechblase. */
export function info(text) {
  if (!text) return null;
  return h('button', { class: 'info', title: text, 'aria-label': text, onclick: (e) => { e.stopPropagation(); bubble(e.currentTarget, text); } }, icon.info());
}
function bubble(anchor, text) {
  document.querySelectorAll('.bubble').forEach((b) => b.remove());
  const r = anchor.getBoundingClientRect();
  const b = h('div', { class: 'bubble', role: 'tooltip' }, text);
  document.body.append(b);
  const w = b.offsetWidth;
  b.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  const below = r.bottom + 6 + b.offsetHeight < window.innerHeight - 30;
  b.style.top = (below ? r.bottom + 6 : r.top - 6 - b.offsetHeight) + 'px';
  const close = (e) => { if (!b.contains(e.target)) { b.remove(); document.removeEventListener('mousedown', close, true); } };
  setTimeout(() => document.addEventListener('mousedown', close, true), 0);
}

/**
 * Karte: kleine Überschrift in Versalien, darunter Zeilen.
 * opts.toggle {on, onChange}: Schalter rechts in der Überschrift; aus = nur die Überschrift.
 * opts.action: Element rechts in der Überschrift.
 */
export function card(title, body, { toggle: tg, action, cls = '', name } = {}) {
  const on = tg ? tg.on : true;
  return h('section', { class: 'card' + (on ? '' : ' off') + (cls ? ' ' + cls : ''), 'data-card': name },
    h('header', { class: 'card-head' }, h('h4', {}, title), action || null, tg ? toggle(tg.on, tg.onChange, { label: title }) : null),
    on && body ? h('div', { class: 'card-body' }, body) : null);
}

/** Zeile: Bezeichnung links (mit Info-Symbol), Bedienelement rechts. */
export function row(label, control, { infoText, sub, cls = '', onclick } = {}) {
  return h('div', { class: 'row' + (cls ? ' ' + cls : '') + (onclick ? ' click' : ''), onclick },
    h('div', { class: 'row-label' }, h('span', { class: 'lbl' }, label), info(infoText), sub ? h('div', { class: 'row-sub' }, sub) : null),
    control ? h('div', { class: 'row-ctl' }, control) : null);
}

export const note = (text, kind = '') => h('div', { class: 'note' + (kind ? ' ' + kind : '') }, text);
export const chip = (text, kind = '') => h('span', { class: 'chip' + (kind ? ' ' + kind : '') }, text);

/**
 * Auswahl mit Suche: Kapsel mit aktuellem Eintrag; Klick öffnet eine Liste mit Suchfeld (Tippen filtert,
 * Pfeile wählen, Enter übernimmt, Esc schließt). items [{value,label,sub,group,disabled}]
 */
export function combo({ items, value, label, onPick, placeholder, emptyText, name }) {
  const btn = h('button', { class: 'combo', 'data-combo': name, 'aria-haspopup': 'listbox', onclick: () => open() },
    h('span', { class: 'combo-label' }, label), h('span', { class: 'combo-ic' }, icon.search()));
  function open() {
    document.querySelectorAll('.combo-pop').forEach((p) => p.remove());
    const r = btn.getBoundingClientRect();
    const search = h('input', { class: 'combo-search', type: 'text', placeholder, 'aria-label': placeholder });
    const list = h('div', { class: 'combo-list', role: 'listbox' });
    const pop = h('div', { class: 'combo-pop', style: { left: r.left + 'px', top: r.bottom + 6 + 'px', width: r.width + 'px', maxHeight: Math.max(160, window.innerHeight - r.bottom - 44) + 'px' } },
      h('div', { class: 'combo-searchwrap' }, icon.search(), search), list);
    let shown = [], active = 0;
    const close = () => { pop.remove(); document.removeEventListener('mousedown', outside, true); };
    const outside = (e) => { if (!pop.contains(e.target) && e.target !== btn && !btn.contains(e.target)) close(); };
    const pick = (it) => { close(); onPick(it.value); };
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      shown = items.filter((it) => !q || `${it.label} ${it.sub || ''} ${it.group || ''}`.toLowerCase().includes(q));
      active = Math.min(active, Math.max(0, shown.length - 1));
      let g = null;
      list.replaceChildren(...(shown.length ? shown.flatMap((it, i) => {
        const out = [];
        if (it.group && it.group !== g) { g = it.group; out.push(h('div', { class: 'combo-group' }, it.group)); }
        out.push(h('button', { class: 'combo-item' + (i === active ? ' act' : '') + (JSON.stringify(it.value) === JSON.stringify(value) ? ' on' : ''), role: 'option', disabled: it.disabled, onclick: () => pick(it) },
          h('span', { class: 'ci-label' }, it.label), it.sub ? h('span', { class: 'ci-sub' }, it.sub) : null));
        return out;
      }) : [h('div', { class: 'combo-empty' }, emptyText)]));
    };
    search.addEventListener('input', () => { active = 0; draw(); });
    search.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { active = Math.min(shown.length - 1, active + 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { active = Math.max(0, active - 1); draw(); e.preventDefault(); }
      else if (e.key === 'Enter' && shown[active] && !shown[active].disabled) pick(shown[active]);
      else if (e.key === 'Escape') close();
    });
    draw();
    document.body.append(pop);
    setTimeout(() => { document.addEventListener('mousedown', outside, true); search.focus(); }, 0);
  }
  return btn;
}

/** Dialog über abgedunkeltem Fenster. Rückgabe: Promise mit Text oder null. */
export function prompt(title, value, okLabel) {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'text', value });
    const close = (v) => { overlay.remove(); resolve(v); };
    const overlay = h('div', { class: 'overlay', onclick: (e) => e.target === overlay && close(null) },
      h('div', { class: 'dialog', role: 'dialog' },
        h('h3', {}, title), inp,
        h('div', { class: 'dialog-actions' },
          h('button', { class: 'btn', onclick: () => close(null) }, t('common.cancel')),
          h('button', { class: 'btn accent', onclick: () => inp.value.trim() && close(inp.value.trim()) }, okLabel))));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && inp.value.trim()) close(inp.value.trim()); if (e.key === 'Escape') close(null); });
    document.body.append(overlay);
    setTimeout(() => { inp.focus(); inp.select(); }, 0);
  });
}

/** Rückfrage mit Abbrechen / Bestätigen. Rückgabe: Promise<boolean>. */
export function confirmDialog(title, text, okLabel) {
  return new Promise((resolve) => {
    const close = (v) => { overlay.remove(); resolve(v); };
    const ok = h('button', { class: 'btn accent', onclick: () => close(true) }, okLabel);
    const overlay = h('div', { class: 'overlay', onclick: (e) => e.target === overlay && close(false) },
      h('div', { class: 'dialog', role: 'dialog' }, h('h3', {}, title), h('p', { class: 'dialog-text' }, text),
        h('div', { class: 'dialog-actions' }, h('button', { class: 'btn', onclick: () => close(false) }, t('common.cancel')), ok)));
    overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(false); });
    document.body.append(overlay);
    setTimeout(() => ok.focus(), 0);
  });
}

/** Kleines Menü an einem Knopf. items [{label, onClick, danger}] */
export function menu(anchor, items) {
  const r = anchor.getBoundingClientRect();
  const close = () => { m.remove(); document.removeEventListener('mousedown', outside, true); };
  const outside = (e) => { if (!m.contains(e.target)) close(); };
  const m = h('div', { class: 'menu', role: 'menu' }, items.map((it) => h('button', { class: it.danger ? 'danger' : '', role: 'menuitem', onclick: () => { close(); it.onClick(); } }, it.label)));
  document.body.append(m);
  m.style.left = Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px';
  m.style.top = r.bottom + 6 + 'px';
  setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
}

/** Text in die Zwischenablage. Im Plugin-Fenster ist navigator.clipboard per Richtlinie gesperrt; daher execCommand. */
export async function copyText(text) {
  const ta = h('textarea', { style: { position: 'fixed', left: '-9999px', top: '0' } });
  ta.value = text;
  document.body.append(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  ta.remove();
  if (!ok && document.featurePolicy?.allowsFeature?.('clipboard-write')) { try { await navigator.clipboard.writeText(text); ok = true; } catch {} }
  return ok;
}

/** Datei wählen (Profil, Farbsammlung). Rückgabe: File oder null. */
export function pickFile(accept) {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept, style: { display: 'none' } });
    inp.addEventListener('change', () => { resolve(inp.files[0] || null); inp.remove(); });
    document.body.append(inp);
    inp.click();
  });
}

/** Datei anbieten (Download). Rückgabe: Objekt-URL, damit ein Link sie erneut anbieten kann. */
export function download(name, bytes, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = h('a', { href: url, download: name, style: { display: 'none' } });
  document.body.append(a);
  try { a.click(); } catch {}
  a.remove();
  return url;
}
