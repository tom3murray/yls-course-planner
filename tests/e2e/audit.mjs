// Page-level quality checks that run inside the browser. Each returns a list of problems.
const inPage = () => {
  const vw = document.documentElement.clientWidth;
  const visible = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[inert],[hidden]') && el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }); };
  const tag = (el) => { const c = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''; const t = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || '').trim().replace(/\s+/g, ' ').slice(0, 30); return `${el.localName}${c}${t ? ` "${t}"` : ''}`; };
  return { vw, visible, tag };
};
const helpers = `(${inPage})()`;

export const structure = (page, width) => page.evaluate(([helpers, width]) => {
  const { tag } = eval(helpers), out = [];
  const h1 = [...document.querySelectorAll('h1')].filter((e) => e.checkVisibility());
  if (h1.length !== 1) out.push(`${h1.length} h1 elements: ${h1.map((e) => e.textContent).join(' | ')}`);
  const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  if (sw > width + 1) {
    const wide = [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > width + 1 && e.checkVisibility()).filter((e, _, a) => !a.some((x) => x !== e && e.contains(x)));
    out.push(`page scrolls sideways: ${sw}px wide at ${width}px; e.g. ${wide.slice(0, 3).map(tag).join(', ')}`);
  }
  return out;
}, [helpers, width]);

export const touchTargets = (page, least = 39.5) => page.evaluate(([helpers, least]) => {
  const { tag, visible } = eval(helpers), small = [], all = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=radio],[role=checkbox]';
  // WCAG 2.5.8 lets a small target pass when a circle of 24px on its middle touches no other target.
  const alone = (el) => { const q = el.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2; return ![...top.querySelectorAll(all)].some((o) => { if (o === el || o.contains(el) || el.contains(o) || !visible(o)) return false; const r = o.getBoundingClientRect(); return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) < 12; }); };
  const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document; // a modal dialog covers the page beneath
  const foot = top.querySelector('.offer-foot')?.getBoundingClientRect().top; // what lies behind the fixed foot of a dialog is reached by scrolling
  for (const el of top.querySelectorAll(all)) {
    if (!visible(el) || el.disabled || el.classList.contains('skip')) continue;
    if (foot && !el.closest('.offer-foot') && el.getBoundingClientRect().bottom > foot - 12) continue;
    // Links inside a run of text are exempt (WCAG inline exception).
    if ((el.localName === 'a' || el.classList.contains('term')) && getComputedStyle(el).display === 'inline' && el.parentElement.textContent.trim().length > el.textContent.trim().length + 3) continue;
    const box = (el.localName === 'input' && el.closest('label')) || el;
    let r = box.getBoundingClientRect(), w = r.width, h = r.height;
    if (el.labels?.length) for (const l of el.labels) { const q = l.getBoundingClientRect(); w = Math.max(w, q.width); h = Math.max(h, q.height); }
    // A calendar block's size is its time slot (WCAG essential exception); hold it to the 24px AA minimum.
    const min = el.classList.contains('week-block') ? 24 : least;
    if ((w < min || h < min) && !(min < 24 && alone(el))) small.push(`${tag(el)} ${Math.round(w)}x${Math.round(h)}`);
  }
  return small.length ? [`${small.length} targets under ${Math.ceil(least)}px: ${[...new Set(small)].slice(0, 5).join('; ')}`] : [];
}, [helpers, least]);

export const contrast = (page) => page.evaluate((helpers) => {
  const { tag, visible } = eval(helpers), bad = new Map();
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (css) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = css; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const canvasBg = rgba(getComputedStyle(document.documentElement).backgroundColor);
  const base = canvasBg[3] ? canvasBg : matchMedia('(prefers-color-scheme: dark)').matches && getComputedStyle(document.documentElement).colorScheme.includes('dark') ? [18, 18, 18, 1] : [255, 255, 255, 1];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement;
    if (!walker.currentNode.textContent.trim() || seen.has(el)) continue; seen.add(el);
    if (!visible(el) || el.closest(':disabled,[aria-disabled=true],[aria-hidden=true],option,.skip,.sr,.sr-only,.visually-hidden')) continue;
    const chain = []; for (let e = el; e; e = e.parentElement) chain.unshift(e);
    let bg = base.slice(0, 3), opacity = 1, image = false;
    for (const e of chain) { const s = getComputedStyle(e); opacity *= +s.opacity; const c = rgba(s.backgroundColor); if (c[3]) bg = over(c, bg); if (s.backgroundImage !== 'none') image = true; }
    if (image) continue;
    const s = getComputedStyle(el), fg = rgba(s.color); fg[3] *= opacity;
    const a = lum(over(fg, bg)), b = lum(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const size = parseFloat(s.fontSize), need = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700) ? 3 : 4.5;
    if (ratio < need - 0.05) bad.set(`${el.localName}.${String(el.className).split(' ')[0]} ${ratio.toFixed(2)}`, `${tag(el)} ${ratio.toFixed(2)}:1`);
  }
  return bad.size ? [`${bad.size} low-contrast text styles: ${[...bad.values()].slice(0, 5).join('; ')}`] : [];
}, helpers);

// Uses Chrome's own accessibility tree, so names are computed exactly as assistive technology sees them.
export async function names(page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const roles = /^(button|link|textbox|searchbox|combobox|listbox|checkbox|radio|switch|tab|menuitem|slider|spinbutton|dialog)$/;
  const bad = [];
  for (const n of nodes) {
    if (n.ignored || !roles.test(n.role?.value) || n.name?.value?.trim()) continue;
    let desc = n.role.value;
    try { const { node } = await cdp.send('DOM.describeNode', { backendNodeId: n.backendDOMNodeId }); desc += ` <${node.localName} ${(node.attributes ?? []).join(' ').slice(0, 60)}>`; } catch {}
    bad.push(desc);
  }
  await cdp.detach();
  return bad.length ? [`${bad.length} controls without an accessible name: ${[...new Set(bad)].slice(0, 4).join('; ')}`] : [];
}

// Tab through the page and confirm each stop looks different from its unfocused self.
export async function focusVisible(page, stops = 25) {
  const bad = new Set();
  await page.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); });
  for (let i = 0; i < stops; i++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate((helpers) => {
      const { tag } = eval(helpers), el = document.activeElement;
      if (!el || el === document.body) return null;
      const around = [el, el.parentElement, el.parentElement?.parentElement, el.nextElementSibling, ...(el.labels ?? [])].filter(Boolean);
      const look = () => around.map((e) => ['', '::after', '::before'].map((p) => { const s = getComputedStyle(e, p); return [s.outlineStyle === 'none' || s.outlineWidth === '0px' ? '' : s.outlineStyle + s.outlineWidth + s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor, s.textDecorationLine, s.opacity, s.transform, s.top].join(); }).join()).join('|');
      const on = look(); el.blur(); const off = look(); el.focus({ focusVisible: true });
      return on === off ? tag(el) : '';
    }, helpers);
    if (r) bad.add(r);
  }
  return bad.size ? [`no visible focus on: ${[...bad].slice(0, 5).join('; ')}`] : [];
}

// What the page says without being seen: heading levels, names on elements that may have one, and ids that labels point to.
export const semantics = (page) => page.evaluate((helpers) => {
  const { tag } = eval(helpers), out = [], top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document;
  let was = top === document ? 0 : 1;
  for (const e of top.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')) {
    if (!e.checkVisibility()) continue; const level = +(e.getAttribute('aria-level') ?? e.localName.slice(1));
    if (!e.textContent.trim()) out.push(`empty heading ${tag(e)}`); if (level > was + 1) out.push(`heading level jumps from ${was} to ${level} at ${tag(e)}`); was = level;
  }
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id), twice = ids.filter((x, i) => ids.indexOf(x) !== i); if (twice.length) out.push(`ids used twice: ${twice.slice(0, 3)}`);
  for (const e of top.querySelectorAll('[aria-labelledby],[aria-describedby],[aria-controls]')) for (const a of ['aria-labelledby', 'aria-describedby', 'aria-controls']) for (const id of (e.getAttribute(a) ?? '').split(' ').filter(Boolean)) if (!document.getElementById(id)) out.push(`${a} of ${tag(e)} points nowhere`);
  for (const e of top.querySelectorAll(':is(span,p,b,i,strong,small,div)[aria-label]:not([role])')) out.push(`aria-label on a plain ${tag(e)}, where screen readers ignore it`);
  // Voice control: the words on a control are in its name (WCAG 2.5.3).
  const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}+]+/gu, ' ').trim();
  for (const e of top.querySelectorAll(':is(a,button)[aria-label]')) if (e.checkVisibility() && !e.matches('.week-block')) { const c = e.cloneNode(true); c.querySelectorAll('.sr-only,.cw,svg').forEach((x) => x.remove()); const seen = plain(c.textContent); if (seen && !plain(e.getAttribute('aria-label')).includes(seen)) out.push(`the name of ${tag(e)} lacks the words on it: ${c.textContent}`); }
  if (top.querySelector('[tabindex]:not([tabindex="0"],[tabindex="-1"])')) out.push('a positive tabindex');
  for (const e of top.querySelectorAll('[aria-hidden=true] :is(a[href],button,input,select,textarea)')) if (e.checkVisibility()) out.push(`focusable but hidden from assistive technology: ${tag(e)}`);
  return [...new Set(out)].slice(0, 6);
}, helpers);

// Tab forward, then back: what has the focus must never be wholly under a bar that stays in place (WCAG 2.4.11).
export async function focusInSight(page, stops = 40) {
  const bad = new Set(); await page.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); });
  for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < stops; i++) {
    await page.keyboard.press(key);
    const r = await page.evaluate((helpers) => {
      const { tag } = eval(helpers), el = document.activeElement; if (!el || el === document.body) return '';
      for (const b of el.getClientRects()) for (const fx of [0.1, 0.5, 0.9]) for (const fy of [0.15, 0.5, 0.85]) { const x = document.elementFromPoint(b.left + b.width * fx, b.top + b.height * fy); if (x && (el.contains(x) || x.contains(el) || [...(el.labels ?? [])].some((l) => l.contains(x)))) return ''; }
      return tag(el);
    }, helpers);
    if (r) bad.add(`${key}: ${r}`);
  }
  return bad.size ? [`focus out of sight: ${[...bad].slice(0, 5).join('; ')}`] : [];
}
