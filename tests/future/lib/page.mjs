// A page without a browser: as much of one as views/plan.js and its parts need to draw themselves, so that a test can read every word they put on the screen, hundreds of times in a few seconds.
// It draws nothing and measures nothing. What the page does when it is pressed is the job of tests/e2e. Import it before anything of site/js.
const attrOf = (e, k) => (k === 'class' ? e.className || null : k.startsWith('data-') ? e.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] ?? null : e.attrs[k] ?? null);
const simple = (e, s) => { const m = s.match(/\[[^\]]*\]|[.#]?[\w-]+|:[\w-]+|\*/g) ?? []; return m.every((p) => (p === '*' ? true : p[0] === '.' ? e.classList.contains(p.slice(1)) : p[0] === '#' ? e.attrs.id === p.slice(1) : p[0] === ':' ? false : p[0] === '[' ? (([, k, op, v]) => (op ? (op === '^=' ? `${attrOf(e, k)}`.startsWith(v) : attrOf(e, k) === v) : attrOf(e, k) != null))(p.match(/^\[([\w-]+)(?:(\^?=)"?([^"\]]*)"?)?\]$/)) : e.tag === p)); };
const fits = (e, sel) => sel.split(',').some((one) => { const l = one.trim().split(/[\s>]+/); if (!simple(e, l.pop())) return false; let up = e.parentNode; while (l.length) { while (up && !simple(up, l.at(-1))) up = up.parentNode; if (!up) return false; l.pop(); up = up.parentNode; } return true; });
class El {
  constructor(tag) { Object.assign(this, { tag, nodeType: 1, kids: [], attrs: {}, dataset: {}, className: '', parentNode: null }); this.style = { setProperty() {}, removeProperty() {} }; const el = this, names = () => el.className.split(' ').filter(Boolean); this.classList = { add: (...c) => { el.className = [...new Set([...names(), ...c])].join(' '); }, remove: (...c) => { el.className = names().filter((x) => !c.includes(x)).join(' '); }, contains: (c) => names().includes(c), toggle(c, on = !names().includes(c)) { this[on ? 'add' : 'remove'](c); return on; } }; }
  append(...l) { for (const x of l) { if (x?.tag === '#part') { this.append(...x.kids.splice(0)); continue; } if (x?.nodeType) { x.remove?.(); x.parentNode = this; } this.kids.push(x?.nodeType ? x : String(x)); } }
  prepend(...l) { const was = this.kids.splice(0); this.append(...l); this.kids.push(...was); }
  replaceChildren(...l) { for (const k of this.kids) if (k.nodeType) k.parentNode = null; this.kids = []; this.append(...l); }
  remove() { const l = this.parentNode?.kids; if (l) { l.splice(l.indexOf(this), 1); this.parentNode = null; } }
  setAttribute(k, v) { if (k === 'class') this.className = v; else if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = String(v); else this.attrs[k] = String(v); }
  getAttribute(k) { return attrOf(this, k); } removeAttribute(k) { delete this.attrs[k]; } hasAttribute(k) { return attrOf(this, k) != null; } toggleAttribute(k, on) { on ? this.setAttribute(k, '') : k.startsWith('data-') ? delete this.dataset[k.slice(5)] : this.removeAttribute(k); }
  get children() { return this.kids.filter((k) => k.nodeType); } get childNodes() { return this.kids; } get firstChild() { return this.kids[0] ?? null; } get lastChild() { return this.kids.at(-1) ?? null; } get isConnected() { let e = this; while (e.parentNode) e = e.parentNode; return e === body; }
  get textContent() { return this.kids.map((k) => (k.nodeType ? k.textContent : k)).join(''); } set textContent(t) { this.replaceChildren(t); }
  *all() { for (const k of this.children) { yield k; yield* k.all(); } }
  querySelectorAll(s) { return [...this.all()].filter((e) => fits(e, s)); } querySelector(s) { for (const e of this.all()) if (fits(e, s)) return e; return null; } matches(s) { return fits(this, s); } closest(s) { let e = this; while (e && !fits(e, s)) e = e.parentNode; return e; } contains(x) { while (x && x !== this) x = x.parentNode; return !!x; }
  addEventListener() {} removeEventListener() {} dispatchEvent() { return true; } focus() {} blur() {} click() {} select() {} show() {} showModal() {} close() {} scrollIntoView() {} checkVisibility() { return true; } getBoundingClientRect() { return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }; }
}
const body = new El('body'), kept = new Map(), set = (k, v) => Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: v });
set('document', { body, head: new El('head'), documentElement: new El('html'), activeElement: body, createElement: (t) => new El(t), createElementNS: (_, t) => new El(t), createDocumentFragment: () => new El('#part'), querySelector: (s) => body.querySelector(s), querySelectorAll: (s) => body.querySelectorAll(s), getElementById: () => null, addEventListener() {}, removeEventListener() {} });
const box = () => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k) });
set('localStorage', box()); set('sessionStorage', { getItem: () => null, setItem() {}, removeItem() {} }); set('location', { hash: '#/plan', href: '' }); set('history', { state: null, pushState() {}, replaceState() {}, go() {} }); set('matchMedia', () => ({ matches: false, addEventListener() {} }));
for (const k of ['addEventListener', 'removeEventListener', 'requestAnimationFrame', 'scrollBy']) set(k, () => {}); set('dispatchEvent', () => true); set('MutationObserver', class { observe() {} disconnect() {} }); set('getSelection', () => null); set('innerWidth', 1280); set('innerHeight', 800);
set('fetch', async () => ({ ok: false, status: 404 })); // what is not handed to the page is not there, as on a bad connection
/** Draws a view and gives its page. What it puts off for later is left out. */
export function draw(mount, ctx) { const later = globalThis.setTimeout, el = new El('main'); body.append(el); globalThis.setTimeout = () => 0; try { const v = mount(el, ctx); try { return { el, lines: lines(el) }; } finally { v.unmount?.(); } } finally { globalThis.setTimeout = later; el.remove(); } }
const BLOCK = new Set(['p', 'li', 'h1', 'h2', 'h3', 'header', 'section', 'ul', 'ol', 'div', 'button', 'a', 'label', 'select', 'option', 'details', 'summary', 'footer', 'main', 'dt', 'dd']), INLINE = new Set(['button', 'a']);
/** Every message of a page as it reads, one line for each block, and the names that only a screen reader says. A link or a button inside a sentence belongs to the sentence. */
export function lines(el) {
  const out = []; let now = ''; const end = () => { if (now.trim()) out.push(now.replace(/\s+/g, ' ').trim()); now = ''; };
  const walk = (e, inside) => { const block = BLOCK.has(e.tag) && !(inside && INLINE.has(e.tag)); if (block) end(); if (e.attrs['aria-label']) out.push(e.attrs['aria-label']); for (const k of e.kids) k.nodeType ? walk(k, inside || e.tag === 'p') : (now += k); if (block) end(); };
  walk(el, false); end(); return out;
}
