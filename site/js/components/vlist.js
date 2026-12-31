import { h } from '../lib/dom.js';
export function vlist({ items = [], render, key, estimate = 88, empty = 'Nothing matches.' }) { const el = h('div.vlist'); const set = (x) => el.replaceChildren(...(x.length ? x.slice(0, 60).map(render) : [h('p.muted', empty)])); set(items); return { el, set }; }
