import { h } from '../lib/dom.js';
export function mount(el, { D }) { el.append(h('div.page', h('h1', 'YLS Course Planner is being built'), h('p', `The course data is loaded: ${D.offerings.length} offerings across ${D.terms.length} terms, through ${D.nextTerm.label}. The planning tools arrive soon.`))); }
