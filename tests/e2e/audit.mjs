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

export const touchTargets = (page) => page.evaluate((helpers) => {
  const { tag, visible } = eval(helpers), small = [];
  const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document; // a modal dialog covers the page beneath
  for (const el of top.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=radio],[role=checkbox]')) {
    if (!visible(el) || el.disabled || el.classList.contains('skip')) continue;
    // Links inside a run of text are exempt (WCAG inline exception).
    if (el.localName === 'a' && getComputedStyle(el).display === 'inline' && el.parentElement.textContent.trim().length > el.textContent.trim().length + 3) continue;
    const box = (el.localName === 'input' && el.closest('label')) || el;
    let r = box.getBoundingClientRect(), w = r.width, h = r.height;
    if (el.labels?.length) for (const l of el.labels) { const q = l.getBoundingClientRect(); w = Math.max(w, q.width); h = Math.max(h, q.height); }
    // A calendar block's size is its time slot (WCAG essential exception); hold it to the 24px AA minimum.
    const min = el.classList.contains('week-block') ? 24 : 39.5;
    if (w < min || h < min) small.push(`${tag(el)} ${Math.round(w)}x${Math.round(h)}`);
  }
  return small.length ? [`${small.length} touch targets under 40px: ${[...new Set(small)].slice(0, 5).join('; ')}`] : [];
}, helpers);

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
