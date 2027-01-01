// Turns the catalog's HTML description into safe nodes: only b, i, em, strong, u, br, p, lists and https links survive.
const OK = new Set(['B', 'I', 'EM', 'STRONG', 'U', 'BR', 'P', 'UL', 'OL', 'LI']);
export function descNode(html) {
  const src = new DOMParser().parseFromString(String(html ?? ''), 'text/html').body, out = document.createElement('div'); out.className = 'desc';
  const walk = (from, to) => { for (const n of from.childNodes) {
    if (n.nodeType === 3) to.append(n.textContent);
    else if (n.nodeType === 1 && !/^(SCRIPT|STYLE|IFRAME|OBJECT|TEMPLATE)$/.test(n.tagName)) {
      let e = to; if (OK.has(n.tagName)) to.append((e = document.createElement(n.tagName)));
      else if (n.tagName === 'A' && /^https:\/\//.test(n.getAttribute('href') ?? '')) { e = document.createElement('a'); e.href = n.getAttribute('href'); e.rel = 'noopener'; e.target = '_blank'; to.append(e); }
      walk(n, e);
    } } };
  walk(src, out); while (out.lastChild && (out.lastChild.tagName === 'BR' || (out.lastChild.nodeType === 3 && !out.lastChild.textContent.trim()))) out.lastChild.remove(); return out;
}
export const descText = (html) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
