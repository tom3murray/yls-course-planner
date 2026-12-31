import { h } from '../lib/dom.js';
export function mount(el) { el.append(h('div.page', h('h1', 'courses'), h('p', 'Coming together.'))); }
