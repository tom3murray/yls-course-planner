// The shared top of the long-term plan: its title and its two tabs. `active` is 'terms' or 'ideas'.
import { h } from '../lib/dom.js';

const TABS = [['terms', '#/plan', 'My terms'], ['ideas', '#/courses', 'Course ideas']];
export const planTabs = (active, ...actions) => h('header.plantabs',
  h('div.plantabs-top', h('h1', { tabindex: '-1' }, 'Long-term plan'), actions.some(Boolean) && h('div.plantabs-actions.no-print', actions)),
  h('nav.plantabs-nav.no-print', { 'aria-label': 'Long-term plan' }, TABS.map(([k, href, text]) => h('a', { href, 'aria-current': k === active ? 'page' : null }, text))));
