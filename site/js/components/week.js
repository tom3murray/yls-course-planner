// Week grid. week({offerings, onPick?, fill?, empty?}) -> {el, set({offerings, fill, empty})}
// fill: how many pixels the hours may take, so that the whole day fits a given space. empty: what a week with no classes says.
import { h, icon } from '../lib/dom.js';
import { DAYS, DAYS_LONG, timeRange, time, date, lastName, workWords } from '../lib/format.js';
import { examIssues } from '../lib/schedule.js';
import { lastSize, sizeWords } from '../lib/sizes.js';
import { TERM_DATES } from '../lib/dates.js';
import { examWhen, hasExam } from './offer.js';

// The names students use, for a narrow column. Other words stay whole: the browser hyphenates a long one, and an ellipsis ends a long title.
const SHORT = { administration: 'Admin', administrative: 'Admin', advanced: 'Adv.', business: 'Biz', civil: 'Civ', constitutional: 'Con', corporate: 'Corp.', corporations: 'Corps', criminal: 'Crim', environmental: 'Envtl.', federal: 'Fed', government: "Gov't", international: "Int'l", introduction: 'Intro', litigation: 'Lit.', organizations: 'Orgs', regulation: 'Reg.', securities: 'Sec.', taxation: 'Tax', and: '&' };
const KNOWN = [[/^criminal law and administration/i, 'Crim Law'], [/^property and regulation/i, 'Property'], [/^intellectual property/i, 'IP'], [/^professional responsibility/i, 'Prof. Resp.'], [/^statutory interpretation.*/i, 'Stat Interp'], [/^(advanced )?media freedom.*/i, '$1Media Freedom'], [/^(crim|civ)(inal|il) procedure/i, '$1 Pro']];
export function shortTitle(title) {
  let t = title.replace(/\(.*?\)/g, '').replace(/^(advanced )?legal assistance: /i, '').split(/[:—]/)[0].trim().replace(/^(\[(The|A)\]|The|A) /, '');
  for (const [re, name] of KNOWN) t = t.replace(re, name);
  return t.split(/\s+/).map((w) => SHORT[w.toLowerCase()] ?? w).join(' ');
}
const ORDER = [0, 3, 1, 5, 2, 4, 7, 6]; // neighbors in this list look least alike: blue, gold, green, pink, violet, teal, lime, indigo

// One color per class on a schedule. A class keeps its color when others come and go, and when it comes back.
const kept = new Map(); // group -> its color so far
export function tones(list, keep = true) { // keep: false for schedules that are only being looked at
  const m = new Map(), used = new Set(), take = (g, t) => { used.add(t); m.set(g, t); if (keep) kept.set(g, t); };
  for (const { g } of list) if (!m.has(g) && kept.has(g) && !used.has(kept.get(g))) take(g, kept.get(g));
  for (const { g } of list) if (!m.has(g)) take(g, ORDER.find((t) => !used.has(t)) ?? ORDER[m.size % 8]);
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

// Exams in the order they happen. Exams with no date yet come last and say so. Then the classes without one: the catalog gives no due dates for papers.
const far = { month: 'long', day: 'numeric' }, WORK = { Paper: 'paper', 'Short papers': 'short papers' };
const period = (t) => { const [a, b] = TERM_DATES[t]?.exams ?? []; return a ? `Exam period: ${date(a, far)} to ${a.slice(0, 7) === b.slice(0, 7) ? +b.slice(8) : date(b, far)}` : ''; };
function examStrip(list) {
  const dated = list.filter((o) => o.ex).sort((a, b) => a.ex.s.localeCompare(b.ex.s) || (a.ex.at ?? 1e4) - (b.ex.at ?? 1e4)), all = [...dated, ...list.filter((o) => !o.ex && hasExam(o))];
  const hit = new Set(examIssues(list).filter((e) => e.k === 'overlap').flatMap((e) => [e.a.id, e.b.id]));
  const none = list.filter((o) => !all.includes(o)), when = list.length ? period(list[0].t) : '';
  return list.length ? (color) => h('div.week-exams', h('h3', all.length ? 'Exams' : 'No exams'), all.length > 0 && h('ul', all.map((o) => h('li.week-t' + color.get(o.g) + (hit.has(o.id) ? '.is-clash' : ''), h('strong', examWhen(o)), ` ${o.title}${o.ex?.e ? ', you choose the day' : ''}${/paper option/i.test(o.ev) ? ', or a paper' : ''}`))),
    h('p', none.length > 0 && h('span', all.length > 0 && 'No exam: ', none.map((o) => `${o.title}${WORK[workWords(o)] ? ` (${WORK[workWords(o)]})` : ''}`).join(', ')), ' ', when && h('span', when))) : null;
}

let printing = false, redraw = null; // on paper the week on screen takes less than half of the page, so that the classes fit beneath it
for (const k of ['beforeprint', 'afterprint']) globalThis.addEventListener?.(k, () => { printing = k === 'beforeprint'; redraw?.(); });
globalThis.addEventListener?.('sizes-changed', () => redraw?.()); // enrollment arrives after the week

export function week({ offerings = [], onPick, fill = 0, empty = '' } = {}) {
  const el = h('div.week');
  let state = { offerings, fill, empty }, color = new Map(), lineH = 15;

  function block(b, lo, ppm, colW) {
    const s = lastSize(b.o), w = colW / b.lanes, size = s ? sizeWords({ ...s, was: '', cap: 0, newer: null }, w > 178 ? undefined : '') : b.o.cap ? `${b.o.cap} seats` : '';
    const { o, start, end } = b, height = (end - start) * ppm, clash = b.clash.length > 0, flag = clash ? 15 : 0, showTime = height >= 50 + flag, short = shortTitle(o.title), full = lineH === 15 ? Math.min(3, short.split(' ').length) * 15 : 0; // in a narrow column the title comes before the professor
    const showProf = height >= (full ? Math.max(74, 41 + full) : 58) + flag && (o.prof?.length ?? 0) > 0 && !printing; // on paper the table names them
    const foot = size && w >= 126 && lineH === 17 && height >= 55 + flag + 17 * Math.ceil((o.title.length * 7.4) / (w - 22)); // how many were in it, where the title leaves room
    const room = height - 9 - flag - (showTime ? 16 : 0) - (foot ? 16 : 0), needs = Math.ceil((o.title.length * 7.2) / (w - 24)), fits = (x) => Math.max(1, Math.floor(x / lineH));
    const one = showTime && showProf && lineH === 17 && w > 200 && fits(room - 16) < needs, lines = fits(room - (showProf && !one ? 16 : 0)); // a long title gets the professor's line, who then stands beside the time
    const detail = [` ${DAYS_LONG[b.day]} ${timeRange(start, end).replace('–', ' to ')}`, o.prof?.length && ` ${o.prof.join(', ')}`, size && ` ${size}`].filter(Boolean).join(',') + (clash ? `. Clashes with ${[...new Set(b.clash.map((x) => x.o.title))].join(' and ')}` : '');
    return h('button.week-block.week-t' + color.get(o.g) + (clash ? '.week-clash' : ''), {
      type: 'button', 'aria-label': `${o.title},${detail}`, onPointerenter: (e) => { e.currentTarget.title = `${o.title},${detail}`; }, onPointerleave: (e) => e.currentTarget.removeAttribute('title'), 'data-title': o.title, 'data-detail': detail, 'data-key': `${o.id}/${b.day}/${start}`,
      style: { top: (start - lo) * ppm + 'px', height: height - 1 + 'px', left: `${(b.lane / b.lanes) * 100}%`, width: `calc(${100 / b.lanes}% - 2 * var(--gap))`, '--lines': String(Math.min(lines, 5)) },
      onClick: onPick && (() => onPick(o)),
    },
    clash && h('span.week-flag', icon('warn'), h('span.week-word', 'Clash')),
    h('span.week-title.week-full', o.title), h('span.week-title.week-short', { lang: 'en' }, short),
    showTime && [h('span.week-meta.week-time', timeRange(start, end), one && `, ${profs(o)}`), h('span.week-meta.week-start', time(start))],
    showProf && !one && h('span.week-meta.week-prof', profs(o)), foot && h('span.week-meta.week-foot', size));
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
    const ppm = printing ? 405 / (hi - lo) : state.fill ? Math.max(0.7, state.fill / (hi - lo)) : 1, height = (hi - lo) * ppm;
    for (const d of days) layout(byDay[d]);
    const colW = printing ? 140 : (el.clientWidth - 54) / days.length; lineH = colW > 148 ? 17 : 15; // as in the container rules of week.css
    const hours = []; for (let m = lo; m <= hi; m += 60) hours.push(m);

    // The same week in words: a sentence first, then each day with classes as a heading over its classes in order.
    const on = days.filter((d) => byDay[d].length), names = (l, w = 'and') => l.map((d) => DAYS_LONG[d]).join(', ').replace(/, (?=\w+$)/, ` ${w} `), free = days.filter((d) => !byDay[d].length), at = on.flatMap((d) => byDay[d]);
    const words = on.length ? `Classes on ${names(on)}, between ${time(Math.min(...at.map((b) => b.start)))} and ${time(Math.max(...at.map((b) => b.end)))}.${free.length ? ` None on ${names(free, 'or')}.` : ''}` : all.length ? 'No class has a set time.' : state.empty ? '' : 'No classes on this schedule.';
    const grid = h('div.week-grid', { style: { '--days': String(days.length), '--hour': 60 * ppm + 'px' } },
      h('div.week-sr', h('h2', 'The week'), words && h('p', words)),
      h('div.week-corner'), days.map((d) => h('div.week-day', { 'aria-hidden': 'true' }, DAYS[d])),
      h('div.week-hours', { 'aria-hidden': 'true', style: { height: height + 'px' } }, hours.slice(0, -1).map((m) => h('span', { style: { top: (m - lo) * ppm + 'px' } }, hourLabel(m)))),
      days.map((d) => h('div.week-col', { style: { height: height + 'px' } }, byDay[d].length > 0 && h('h3.week-sr', `${DAYS_LONG[d]}, ${byDay[d].length} ${byDay[d].length === 1 ? 'class' : 'classes'}`), byDay[d].map((b) => block(b, lo, ppm, colW)))));

    if (state.empty && !all.length) grid.append(h('div.week-empty', state.empty));
    const rest = untimed.length ? h('div.week-untimed', h('h3', 'No set time'), h('ul', untimed.map((o) => h('li', h('button.week-chip.week-t' + color.get(o.g), { type: 'button', 'data-key': o.id, onClick: onPick && (() => onPick(o)) }, o.title))))) : null, exams = examStrip(all)?.(color);

    const focused = el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    el.replaceChildren(grid, 
...(all.length ? [h('div.week-under', exams, rest)] : []));
    if (focused) [...el.querySelectorAll('[data-key]')].find((n) => n.dataset.key === focused)?.focus({ preventScroll: true });
    if (el.isConnected) relabel();
  }

  redraw = render; render();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(relabel).observe(el);
  return { el, set(next = {}) { state = { ...state, ...next }; render(); } };
}
