import { h, dialog } from '../lib/dom.js'; export const offeringRow = (o, ctx) => h('div.offer', o.title); export const openOffering = (o, ctx) => dialog(o.title, h('p', o.prof.join(', ')));
