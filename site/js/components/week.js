// Week grid. week({offerings, onPick?, fill?, empty?}) -> {el, set({offerings, fill, empty})}
// fill: how many pixels the hours may take, so that the whole day fits a given space. empty: what a week with no classes says.
import { h, icon } from '../lib/dom.js';
import { DAYS, DAYS_LONG, timeRange, time, surnames } from '../lib/format.js';
import { lastSize, sizeWords } from '../lib/sizes.js';
import { tonesFor } from '../lib/tones.js';
import { schedOf } from '../lib/store.js';

// The names students use, for a narrow column. A word that is still too wide is abbreviated (fitWord), so none is cut by the edge.
const SHORT = { administration: 'Admin', amendment: 'Amend.', administrative: 'Admin', advanced: 'Adv.', business: 'Biz', civil: 'Civ', constitutional: 'Con', corporate: 'Corp.', corporations: 'Corps', criminal: 'Crim', environmental: 'Envtl.', federal: 'Fed', government: "Gov't", international: "Int'l", introduction: 'Intro', litigation: 'Lit.', organizations: 'Orgs', regulation: 'Reg.', securities: 'Sec.', taxation: 'Tax', and: '&' };
const KNOWN = [[/^criminal law and administration/i, 'Crim Law'], [/^property and regulation/i, 'Property'], [/^intellectual property/i, 'IP'], [/^professional responsibility/i, 'Prof. Resp.'], [/^statutory interpretation.*/i, 'Stat Interp'], [/^(advanced )?media freedom.*/i, '$1Media Freedom'], [/^(crim|civ)(inal|il) procedure/i, '$1 Pro']];
export function shortTitle(title) {
  let t = title.replace(/\(.*?\)/g, '').replace(/^(advanced )?legal assistance: /i, '').split(/[:—]/)[0].trim().replace(/^(\[(The|A)\]|The|A) /, '');
  for (const [re, name] of KNOWN) t = t.replace(re, name);
  return t.split(/\s+/).map((w) => SHORT[w.toLowerCase()] ?? w).join(' ');
}
/** "Imprisoned" -> "Imprison.": the longest start of a word that fits and ends like an abbreviation. fits(text) -> does it fit on a line? */
export function fitWord(word, fits) {
  if (word.split(/(?<=[-/])/).every(fits)) return word;
  for (let k = word.length - 1; k > 2; k--) if (/[^aeiou\W]/i.test(word[k - 1]) && /[aeiou]/i.test(word[k]) && fits(word.slice(0, k) + '.')) return word.slice(0, k) + '.';
  for (let k = word.length - 2; k > 2; k--) if (/[^aeiou\W]/i.test(word[k - 1]) && fits(word.slice(0, k) + '.')) return word.slice(0, k) + '.';
  return word;
}
let pen = null; // measures words
const wide = (text, size) => { pen ??= document.createElement('canvas').getContext('2d'); pen.font = `600 ${size}px "Instrument Sans","Until it loads",sans-serif`; return pen.measureText(text).width; };
/** How many lines a text takes in a given width. */
const rowsOf = (text, size, width) => { let n = 1, line = ''; for (const w of text.split(' ')) { const next = line ? `${line} ${w}` : w; if (line && wide(next, size) > width) { n++; line = w; } else line = next; } return n; };
/** One color per class, the saved one where the class is on a schedule of the student (lib/tones.js). */
export const tones = (list) => tonesFor(list, schedOf(list[0]?.t).c);

const profs = (o) => surnames(o.prof ?? []);
const hourLabel = (m) => `${Math.floor(m / 60) % 12 || 12} ${m < 720 || m >= 1440 ? 'AM' : 'PM'}`;

// Side-by-side lanes: blocks that overlap (directly or in a chain) share the column width.
function layout(blocks) {
  blocks.sort((a, b) => a.start - b.start || b.end - a.end);
  let group = [], ends = [], limit = -1;
  const close = () => { for (const b of group) { b.lanes = ends.length; b.group = group; } group = []; ends = []; };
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

let printing = false, redraw = null; // on paper the week on screen takes less than half of the page, so that the classes fit beneath it
for (const k of ['beforeprint', 'afterprint']) globalThis.addEventListener?.(k, () => { printing = k === 'beforeprint'; redraw?.(); });
globalThis.addEventListener?.('sizes-changed', () => redraw?.()); // enrollment arrives after the week

export function week({ offerings = [], onPick, fill = 0, empty = '' } = {}) {
  const el = h('div.week'), probe = h('span.week-probe', { 'aria-hidden': 'true' }, '0');
  let state = { offerings, fill, empty }, color = new Map(), zoom = 1; // zoom: how much larger than usual the reader has set the letters. Everything below is measured in letters of the usual size

  function block(b, lo, ppm, colW) {
    const real = ppm; ppm /= zoom; colW /= zoom;
    const big = zoom > 1, inner = colW / b.lanes - (narrow() ? 4 : 6) / zoom, lineH = !big && colW / b.lanes > 148 ? 17 : 15, tall = (b.lanes > 1 || big) && inner <= 56, slim = big && inner <= 117, space = inner - (inner <= 80 ? 8 : inner < 145 ? 14 : 22), fits = (x) => wide(x, inner < 145 ? 12 : 14) - (inner <= 80 && !big ? x.length * 0.24 : 0) <= space; // the paddings in week.css
    const words = b.o.title.split(' '), name = inner > 80 && words.every((x) => x.split('-').every(fits)) ? b.o.title : tall ? shortTitle(b.o.title) : shortTitle(b.o.title).split(' ').map((x) => fitWord(x, fits)).join(' ');
    const s = lastSize(b.o), w = colW / b.lanes, size = s ? sizeWords({ ...s, was: '', cap: 0, newer: null }, w > 178 ? undefined : '') : b.o.cap ? `${b.o.cap} seats` : '';
    const { o, start, end } = b, height = (end - start) * ppm, clash = b.clash.length > 0, flag = clash ? 15 : 0, showTime = height >= (lineH === 17 && o.title.length * 7.2 < w - 24 ? 39 : 50) + flag, full = lineH === 15 ? Math.min(3, name.split(' ').length) * 15 : 0; // in a narrow column the title comes before the professor
    const showProf = height >= (full ? Math.max(74, 41 + full) : 58) + flag && (o.prof?.length ?? 0) > 0 && !printing; // on paper the table names them
    const foot = size && w >= 126 && lineH === 17 && height >= 55 + flag + 17 * Math.ceil((o.title.length * 7.4) / (w - 22)); // how many were in it, where the title leaves room
    const room = height - 9 - flag - (showTime ? 16 : 0) - (foot ? 16 : 0), needs = Math.ceil((o.title.length * 7.2) / (w - 24)), linesIn = (x) => Math.max(1, Math.floor(x / lineH));
    const one = showTime && showProf && lineH === 17 && w > 200 && linesIn(room - 16) < needs, lines = linesIn(room - (showProf && !one ? 16 : 0)); // a long title gets the professor's line, who then stands beside the time
    const label = name === b.o.title && rowsOf(name, lineH === 17 ? 14 : 12, space) > lines ? shortTitle(name) : name; // the name students use says more than the start of a long title
    const detail = [` ${DAYS_LONG[b.day]} ${timeRange(start, end).replace('–', ' to ')}`, o.prof?.length && ` ${o.prof.join(', ')}`, size && ` ${size}`].filter(Boolean).join(',') + (clash ? `. Clashes with ${[...new Set(b.clash.map((x) => x.o.title))].join(' and ')}` : '');
    return h('button.week-block.week-t' + color.get(o.g) + (clash ? '.week-clash' : '') + (tall ? '.is-tall' : '') + (slim ? '.is-slim' : ''), {
      type: 'button', 'aria-label': `${o.title},${detail}`, onPointerenter: (e) => { e.currentTarget.title = `${o.title},${detail}`; }, onPointerleave: (e) => e.currentTarget.removeAttribute('title'), 'data-title': o.title, 'data-detail': detail, 'data-key': `${o.id}/${b.day}/${start}`, 'data-f': `${o.id}/${b.day}/${start}`,
      style: { top: (start - lo) * real + 'px', height: (end - start) * real - 1 + 'px', left: `${(b.lane / b.lanes) * 100}%`, width: `calc(${100 / b.lanes}% - 2 * var(--gap))`, '--lines': String(Math.min(lines, 5)) },
      onClick: onPick && (() => onPick(o)),
    },
    clash && h('span.week-flag', icon('warn'), h('span.week-word', 'Clash')),
    h('span.week-title', label),
    showTime && [h('span.week-meta.week-time', timeRange(start, end), one && `, ${profs(o)}`), h('span.week-meta.week-start', time(start))],
    showProf && !one && h('span.week-meta.week-prof', profs(o)), foot && h('span.week-meta.week-foot', size));
  }

  const letters = () => { el.append(probe); const k = probe.offsetHeight / 20; probe.remove(); return !printing && k > 1.15 ? k : 1; };
  const narrow = () => matchMedia('(max-width:700px)').matches;
  // More classes at one time than a phone can show side by side: the last lane says how many, and leads to the list of classes.
  function lanes(l, lo, ppm, colW) {
    const max = Math.max(2, Math.floor(colW / 22)), out = [], done = new Set();
    for (const b of l) {
      if (b.lanes <= max) { out.push(block(b, lo, ppm, colW)); continue; }
      if (b.lane < max - 1) { out.push(block({ ...b, lanes: max }, lo, ppm, colW)); continue; }
      if (done.has(b.group)) continue; done.add(b.group);
      const rest = b.group.filter((x) => x.lane >= max - 1), top = Math.min(...rest.map((x) => x.start)), end = Math.max(...rest.map((x) => x.end)), names = rest.map((x) => x.o.title).join(', ');
      out.push(h('button.week-block.week-more', { type: 'button', title: names, 'aria-label': `+${rest.length} more at this time: ${names}`, 'data-key': `more/${b.day}/${top}`, style: { top: (top - lo) * ppm + 'px', height: (end - top) * ppm - 1 + 'px', left: `${((max - 1) / max) * 100}%`, width: `calc(${100 / max}% - 2 * var(--gap))` },
        onClick: () => el.parentElement?.querySelector('.classes')?.scrollIntoView({ block: 'center' }) }, `+${rest.length}`));
    }
    return out;
  }

  // Voice control matches what is on the button, so each name starts with the words now showing. CSS picks those by width.
  function relabel() {
    const seen = (n) => n && n.getClientRects().length > 0;
    const next = [...el.querySelectorAll('.week-block[data-title]')].map((b) => {
      const word = b.querySelector('.week-word'), t = b.querySelector('.week-title').textContent;
      return [b, `${seen(word) ? word.textContent + ': ' : ''}${t === b.dataset.title ? '' : t + ', '}${b.dataset.title},${b.dataset.detail}`];
    });
    for (const [b, label] of next) if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
  }

  function render() {
    const all = state.offerings ?? []; color = tones(all);
    const byDay = [[], [], [], [], [], [], [], []];
    let lo = 540, hi = 1080;
    for (const o of all) {
      for (const [day, start, end] of o.m ?? []) {
        byDay[day].push({ o, day, start, end });
        lo = Math.min(lo, Math.floor(start / 60) * 60), hi = Math.max(hi, Math.ceil(end / 60) * 60);
      }
    }
    const days = [1, 2, 3, 4, 5, 6, 7].filter((d) => d < 6 || byDay[d].length);
    zoom = letters(); el.toggleAttribute('data-big', zoom > 1);
    const hoursW = el.clientWidth <= 520 ? 38 : 54 * zoom;
    const ppm = printing ? 370 / (hi - lo) : Math.floor(60 * Math.max((zoom > 1 && all.length ? 1.1 : 0.7) * zoom, state.fill ? state.fill / (hi - lo) : 1)) / 60, height = (hi - lo) * ppm;
    for (const d of days) layout(byDay[d]);
    const colW = printing ? 130 : (el.clientWidth - hoursW) / days.length;
    const hours = []; for (let m = lo; m <= hi; m += 60) hours.push(m);

    // The same week in words: a sentence first, then each day with classes as a heading over its classes in order.
    const on = days.filter((d) => byDay[d].length), names = (l, w = 'and') => l.map((d) => DAYS_LONG[d]).join(', ').replace(/, (?=\w+$)/, ` ${w} `), free = days.filter((d) => !byDay[d].length), at = on.flatMap((d) => byDay[d]);
    const words = on.length ? `Classes on ${names(on)}, between ${time(Math.min(...at.map((b) => b.start)))} and ${time(Math.max(...at.map((b) => b.end)))}.${free.length ? ` None on ${names(free, 'or')}.` : ''}` : all.length ? 'No class has a set time.' : state.empty ? '' : 'No classes on this schedule.';
    const grid = h('div.week-grid', { style: { '--days': String(days.length), '--hour': 60 * ppm + 'px', '--hours': el.clientWidth > 520 && zoom > 1 ? hoursW + 'px' : null } },
      h('div.week-sr', h('h2', 'The week'), words && h('p', words)),
      h('div.week-corner'), days.map((d) => h('div.week-day', { 'aria-hidden': 'true' }, DAYS[d])),
      h('div.week-hours', { 'aria-hidden': 'true', style: { height: height + 'px' } }, hours.slice(0, -1).map((m) => h('span', { style: { top: (m - lo) * ppm + 'px' } }, hourLabel(m)))),
      days.map((d) => h('div.week-col', { style: { height: height + 4 + 'px' } }, byDay[d].length > 0 && h('h3.week-sr', `${DAYS_LONG[d]}, ${byDay[d].length} ${byDay[d].length === 1 ? 'class' : 'classes'}`), lanes(byDay[d], lo, ppm, colW))));

    if (state.empty && !all.length) grid.append(h('div.week-empty', state.empty));
    const focused = el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    el.replaceChildren(grid);
    if (focused) [...el.querySelectorAll('[data-key]')].find((n) => n.dataset.key === focused)?.focus({ preventScroll: true });
    if (el.isConnected) relabel(); drawn = el.clientWidth;
  }

  let drawn = 0; redraw = render; render();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => (printing || (el.clientWidth === drawn && letters() === zoom) ? relabel() : render())).observe(el);
  return { el, set(next = {}) { state = { ...state, ...next }; render(); } };
}
