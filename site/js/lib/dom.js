// Minimal DOM helpers. All data goes in as text, never as markup.
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'); const el = document.createElement(t || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = (el.className + ' ' + v).trim();
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
    else if (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled' || k === 'open' || k === 'indeterminate') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
function add(el, kids) { for (const k of kids) { if (k == null || k === false || k === true) continue; Array.isArray(k) ? add(el, k) : el.append(k.nodeType ? k : String(k)); } }
export const frag = (...kids) => { const f = document.createDocumentFragment(); add(f, kids); return f; };
export const mountIn = (el, ...kids) => { el.replaceChildren(frag(...kids)); return el; };
const NS = 'http://www.w3.org/2000/svg';
const ICONS = { // 20x20 stroke paths
  plus: 'M10 4v12M4 10h12', check: 'M4 10.5l4 4 8-9', x: 'M5 5l10 10M15 5L5 15', search: 'M9 15a6 6 0 1 1 0-12 6 6 0 0 1 0 12zm4.5-1.5L17 17',
  star: 'M10 3l2.2 4.6 5 .7-3.6 3.5.9 5L10 14.4 5.5 16.8l.9-5L2.8 8.3l5-.7z', share: 'M13 6l-3-3-3 3M10 3v9M5 9v7h10V9', down: 'M5 8l5 5 5-5', right: 'M8 5l5 5-5 5', left: 'M12 5l-5 5 5 5',
  warn: 'M10 3l7.5 13.5h-15zM10 8v4M10 14v.5', clock: 'M10 17a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM10 6v4l2.5 2', link: 'M8 12l4-4M9 6l1.5-1.5a3.2 3.2 0 0 1 4.5 4.5L13.5 10.500M11 14l-1.500 1.500a3.200 3.200 0 0 1-4.500-4.500L6.500 9.500', filter: 'M3 5h14M6 10h8M8.500 15h3', menu: 'M3 6h14M3 10h14M3 14h14',
};
export function icon(name, label) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('class', 'icon'); label ? (s.setAttribute('role', 'img'), s.setAttribute('aria-label', label)) : s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ICONS[name] ?? ''); s.append(p); return s;
}
let live;
export function toast(msg, action) { // action: {label, onClick}, e.g. Undo
  document.querySelector('.toast')?.remove();
  const t = h('div.toast', { role: 'status' }, h('span', msg), action && h('button.btn.link', { type: 'button', onClick: () => { action.onClick(); t.remove(); } }, action.label));
  document.body.append(t); clearTimeout(live); live = setTimeout(() => t.remove(), action ? 7000 : 3500);
}
// Accessible modal. body: node or (close)=>node. Returns close().
export function dialog(title, body, { wide } = {}) {
  const d = h('dialog.dialog' + (wide ? '.wide' : ''), { 'aria-label': title }); const close = () => d.close();
  d.append(h('header.dialog-head', h('h2', title), h('button.btn.icon-btn', { type: 'button', 'aria-label': 'Close', onClick: close }, icon('x'))), h('div.dialog-body', typeof body === 'function' ? body(close) : body));
  d.addEventListener('click', (e) => { if (e.target === d) close(); }); d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal(); return close;
}
