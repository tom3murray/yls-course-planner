// Week grid. week({offerings, onPick?, fill?, empty?}) -> {el, set({offerings, fill, empty})}
// fill: how many pixels the hours may take, so that the whole day fits a given space. empty: what a week with no classes says.
import { h, icon } from '../lib/dom.js';
import { DAYS, DAYS_LONG, timeRange, time, meets, lastName } from '../lib/format.js';

// The names students use, for a narrow column. Other words stay whole: the browser hyphenates a long one, and an ellipsis ends a long title.
const SHORT = { administration: 'Admin', administrative: 'Admin', advanced: 'Adv.', business: 'Biz', civil: 'Civ', constitutional: 'Con', corporations: 'Corps', criminal: 'Crim', environmental: 'Envtl.', federal: 'Fed', government: "Gov't", international: "Int'l", introduction: 'Intro', litigation: 'Lit.', organizations: 'Orgs', taxation: 'Tax', and: '&' };
const KNOWN = [[/^criminal law and administration/i, 'Crim Law'], [/^property and regulation/i, 'Property'], [/^intellectual property/i, 'IP'], [/^professional responsibility/i, 'Prof. Resp.'], [/^statutory interpretation.*/i, 'Stat Interp'], [/^(advanced )?media freedom.*/i, '$1Media Freedom'], [/^(crim|civ)(inal|il) procedure/i, '$1 Pro']];
export function shortTitle(title) {
  let t = title.replace(/\(.*?\)/g, '').split(/[:—]/)[0].trim().replace(/^(\[(The|A)\]|The|A) /, '');
  for (const [re, name] of KNOWN) t = t.replace(re, name);
  return t.split(/\s+/).map((w) => SHORT[w.toLowerCase()] ?? w).join(' ');
}
export const tone = (g) => { let n = 0; for (const c of String(g)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n % 8; };

// One color per class on a schedule. A class keeps its color when others come and go, and when it comes back.
const kept = new Map(); // group -> its color so far
export function tones(list, keep = true) { // keep: false for schedules that are only being looked at
  const m = new Map(), used = new Set(), take = (g, t) => { used.add(t); m.set(g, t); if (keep) kept.set(g, t); };
  for (const { g } of list) if (!m.has(g) && kept.has(g) && !used.has(kept.get(g))) take(g, kept.get(g));
  for (const { g } of list) if (!m.has(g)) { let t = tone(g); for (let i = 0; i < 8 && used.has(t); i++) t = (t + 3) % 8; take(g, t); }
  return m;
}

const profs = (o) => (o.prof ?? []).map(lastName).join(', ');
const hourLabel = (m) => `${Math.floor(m / 60) % 12 || 12} ${m < 720 || m >= 1440 ? 'AM' : 'PM'}`;

// Side-by-side lanes: blocks that overlap (directly or in a chain) share the column width.
function layout(blocks) {
  blocks.sort((a, b) => a.start - b.start || b.end - a.end);
  let group = [], ends = [], limit = -1;
  const close = () => { for (const b of group) b.lanes = ends.length; group = []; ends = []; };
  for (const b of blocks) {
    if (b.start >= limit) close();
    let i = ends.findIndex((e) => e <= b.start);
    if (i < 0) i = ends.length;
    ends[i] = b.end; b.lane = i; group.push(b); limit = Math.max(limit, b.end);
    b.clash = blocks.filter((x) => x.o.id !== b.o.id && x.start < b.end && b.start < x.end);
  }
  close();
  return blocks;
}

let printing = false, redraw = null; // on paper the week on screen takes less than half a page, so that the classes fit beneath it
for (const k of ['beforeprint', 'afterprint']) globalThis.addEventListener?.(k, () => { printing = k === 'beforeprint'; redraw?.(); });

export function week({ offerings = [], onPick, fill = 0, empty = '' } = {}) {
  const el = h('div.week');
  let state = { offerings, fill, empty }, color = new Map(), lineH = 15;

  function block(b, lo, ppm) {
    const { o, start, end } = b, height = (end - start) * ppm, clash = b.clash.length > 0, flag = clash ? 15 : 0, showTime = height >= 50 + flag, short = shortTitle(o.title), full = lineH === 15 ? Math.min(3, short.split(' ').length) * 15 : 0; // in a narrow column the title comes before the professor
    const showProf = height >= Math.max(74, 41 + full) + flag && (o.prof?.length ?? 0) > 0;
    const lines = Math.max(1, Math.floor((height - 9 - flag - (showTime ? 16 : 0) - (showProf ? 16 : 0)) / lineH));
    const detail = [` ${DAYS_LONG[b.day]} ${timeRange(start, end)}`, o.prof?.length && ` ${o.prof.join(', ')}`].filter(Boolean).join(',') + (clash ? `. Clashes with ${[...new Set(b.clash.map((x) => x.o.title))].join(' and ')}` : '');
    return h('button.week-block.week-t' + color.get(o.g) + (clash ? '.week-clash' : ''), {
      type: 'button', 'aria-label': `${o.title},${detail}`, title: `${o.title},${detail}`, 'data-title': o.title, 'data-detail': detail, 'data-key': `${o.id}/${b.day}/${start}`,
      style: { top: (start - lo) * ppm + 'px', height: height - 1 + 'px', left: `${(b.lane / b.lanes) * 100}%`, width: `calc(${100 / b.lanes}% - 2px)`, '--lines': String(Math.min(lines, 5)) },
      onClick: onPick && (() => onPick(o)),
    },
    clash && h('span.week-flag', icon('warn'), h('span.week-word', 'Clash')),
    h('span.week-title.week-full', o.title), h('span.week-title.week-short', { lang: 'en' }, short),
    showTime && [h('span.week-meta.week-time', timeRange(start, end)), h('span.week-meta.week-start', time(start))],
    showProf && h('span.week-meta.week-prof', profs(o)));
  }

  // Voice control matches what is on the button, so each name starts with the words now showing. CSS picks those by width.
  function relabel() {
    const seen = (n) => n && n.getClientRects().length > 0;
    const next = [...el.querySelectorAll('.week-block')].map((b) => {
      const word = b.querySelector('.week-word'), t = [...b.querySelectorAll('.week-title')].find(seen)?.textContent ?? b.dataset.title;
      return [b, `${seen(word) ? word.textContent + ': ' : ''}${t === b.dataset.title ? '' : t + ', '}${b.dataset.title},${b.dataset.detail}`];
    });
    for (const [b, label] of next) if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
  }

  function render() {
    const all = state.offerings ?? []; color = tones(all);
    const byDay = [[], [], [], [], [], [], [], []], untimed = [];
    let lo = 540, hi = 1080;
    for (const o of all) {
      if (!o.m?.length) { untimed.push(o); continue; }
      for (const [day, start, end] of o.m) {
        byDay[day].push({ o, day, start, end });
        lo = Math.min(lo, Math.floor(start / 60) * 60), hi = Math.max(hi, Math.ceil(end / 60) * 60);
      }
    }
    const days = [1, 2, 3, 4, 5, 6, 7].filter((d) => d < 6 || byDay[d].length);
    const ppm = printing ? 325 / (hi - lo) : state.fill ? Math.max(0.75, state.fill / (hi - lo)) : 1, height = (hi - lo) * ppm;
    for (const d of days) layout(byDay[d]);
    lineH = printing || (el.clientWidth - 48) / days.length > 122 ? 17 : 15; // paper is wide enough for the larger type
    const hours = []; for (let m = lo; m <= hi; m += 60) hours.push(m);

    const grid = h('div.week-grid', { style: { '--days': String(days.length), '--hour': 60 * ppm + 'px' } },
      h('div.week-corner'), days.map((d) => h('div.week-day', { 'aria-hidden': 'true' }, DAYS[d])),
      h('div.week-hours', { 'aria-hidden': 'true', style: { height: height + 'px' } }, hours.slice(0, -1).map((m) => h('span', { style: { top: (m - lo) * ppm + 'px' } }, hourLabel(m)))),
      days.map((d) => h('div.week-col', { style: { height: height + 'px' } }, byDay[d].map((b) => block(b, lo, ppm)))));

    if (state.empty && !all.length) grid.append(h('div.week-empty', state.empty));
    const rest = untimed.length ? h('div.week-untimed', h('h3', 'No set time'), h('ul', untimed.map((o) => h('li', h('button.week-chip.week-t' + color.get(o.g), { type: 'button', 'data-key': o.id, onClick: onPick && (() => onPick(o)) }, o.title))))) : null;

    const text = [];
    for (const d of days) for (const b of byDay[d]) text.push(h('li', `${DAYS_LONG[d]} ${time(b.start)} to ${time(b.end)}: ${b.o.title}${b.clash.length ? ' (time clash)' : ''}`));
    for (const o of untimed) text.push(h('li', `${o.title}: ${meets(o.m)}`));
    const sr = h('div.week-sr', h('p', text.length ? 'Weekly schedule as a list:' : 'No classes on this schedule.'), h('ul', text));

    const focused = el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    el.replaceChildren(grid, ...(rest ? [rest] : []), sr);
    if (focused) [...el.querySelectorAll('[data-key]')].find((n) => n.dataset.key === focused)?.focus({ preventScroll: true });
    if (el.isConnected) relabel();
  }

  redraw = render; render();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(relabel).observe(el);
  return { el, set(next = {}) { state = { ...state, ...next }; render(); } };
}
