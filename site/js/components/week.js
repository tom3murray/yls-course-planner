// Week grid. week({offerings, onPick?, fill?, empty?}) -> {el, set({offerings, fill, empty})}
// fill: how many pixels the hours may take, so that the whole day fits a given space. empty: what a week with no classes says.
import { h, icon } from '../lib/dom.js';
import { inMap, DAYS, DAYS_LONG, timeRange, time, surnames } from '../lib/format.js';
import { lastSize, sizeWords } from '../lib/sizes.js';
import { tonesFor } from '../lib/tones.js';
import { schedOf } from '../lib/store.js';

// The names students use, for a narrow column.
const SHORT = { administration: 'Admin', administrative: 'Admin', advanced: 'Adv.', business: 'Biz', civil: 'Civ', comparative: 'Comp.', constitutional: 'Con', corporate: 'Corp.', corporations: 'Corps', criminal: 'Crim', development: 'Dev.', environmental: 'Envtl.', federal: 'Fed', government: "Gov't", international: "Int'l", introduction: 'Intro', litigation: 'Lit.', management: 'Mgmt.', organizations: 'Orgs', regulation: 'Reg.', taxation: 'Tax', and: '&' };
const KNOWN = [[/^criminal law and administration/i, 'Crim Law'], [/^property and regulation/i, 'Property'], [/^intellectual property/i, 'IP'], [/^professional responsibility/i, 'Prof. Resp.'], [/^statutory interpretation.*/i, 'Stat Interp'], [/^(advanced )?media freedom.*/i, '$1Media Freedom'], [/^(crim|civ)(inal|il) procedure/i, '$1 Pro'],
  [/^foundations of american legal thought/i, 'Legal Thought'], [/^law and regulation of (securities|banks).*/i, '$1 Law'], [/^food and drug administration law.*/i, 'Food and Drug Law'], [/^(the )?critical role of the general counsel/i, 'General Counsel'], [/^theories of income distribution.*/i, 'Income Distribution'], [/^(the )?law, policy,? and medicine of /i, ''], [/^future of the american health care system/i, 'Health Care System'], [/^gibbon's decline and fall.*/i, "Gibbon's Rome"], [/^thirteen ways of looking at brown.*/i, 'Thirteen Ways'], [/^(readings in|approaches to) /i, ''], [/^international human rights law/i, 'Human Rights']];
const head = (title) => title.replace(/\(.*?\)/g, '').replace(/^(advanced )?legal assistance: /i, '').split(/[:—]/)[0].trim().replace(/^(\[(The|A)\]|The|A) /, '');
export function shortTitle(title) {
  let t = head(title); for (const [re, name] of KNOWN) t = t.replace(re, name);
  return t.split(/\s+/).map((w) => inMap(SHORT, w.toLowerCase()) ?? w).join(' ');
}
/** What to call each class of a list: the name students use, and with its professor where two classes share that name, "Adv. Con Law (Amar)". Where the professors are the same too, the full title. */
export const nicks = (list) => new Map(list.map((o) => { const k = shortTitle(o.title), two = list.filter((x) => x.crn !== o.crn && shortTitle(x.title) === k), who = surnames(o.prof); return [o, !two.length ? k : who && two.every((x) => surnames(x.prof) !== who) ? `${k} (${who})` : o.title]; }));
const HANGS = /(al|ive|ing|ary|able|\.|'l)$|^(US|Mass|Consumer|Private|Foreign|Immigrant|Worker|Civ|Crim|Con|Fed|Biz|Free|First|Third|White|Supreme|San|Francisco|Common|Human|World)$/; // waits for the next word
/** The names of a class, fullest first: the title, without what follows the colon, the name students use, and that name less its last words. */
export function namesOf(title, loose = false) { // loose: any word may be the last
  const words = shortTitle(title).split(' '), names = [title, head(title), words.join(' ')];
  while (words.length > 1) { words.pop(); while (words.length > 1 && /^(of|the|in|a|an|to|for|at|from|on|&|and|v\.|Adv\.)$/i.test(words.at(-1))) words.pop(); if (!/^(Adv\.|Law)$/.test(words.join(' ')) && (loose || !HANGS.test(words.at(-1)))) names.push(words.join(' ').replace(/,$/, '')); }
  return names;
}
/** "Founda-tions", with a soft hyphen, where a word is too wide for a line. fits(text) -> does it fit? */
export function breakWord(word, fits) {
  if (word.split(/(?<=[-/])/).every(fits)) return word;
  for (let k = word.length - 4; k > 2; k--) if (/[aeiouy]/i.test(word.slice(0, k)) && /[aeiouy]/i.test(word.slice(k)) && /[^aeiou\W]/i.test(word[k]) && !/^([tscp]h|ck|ng|[bcdfgkpt][lr])/i.test(word.slice(k - 1)) && !/^[^aeiouy]{2}/i.test(word.slice(k).replace(/^([bcdfgpt][lr]|sh|ch|th|ph)/i, 'b')) && fits(word.slice(0, k) + '-') && fits(word.slice(k))) return `${word.slice(0, k)}\u00ad${word.slice(k)}`;
  return word;
}
let pen = null; // measures words
const wide = (text, size) => { pen ??= document.createElement('canvas').getContext('2d'); pen.font = `600 ${size}px "Instrument Sans","Until it loads",sans-serif`; return pen.measureText(text).width; };
/** How many lines a text takes in a given width. */
const rowsOf = (text, size, width) => { let n = 1, line = ''; for (const w of text.split(/ |(?<=\u00ad)/)) { const next = line ? (line.endsWith('\u00ad') ? line + w : `${line} ${w}`) : w; if (line && wide(next.replace(/\u00ad$/, '-'), size) > width) { n++; line = w; } else line = next; } return n; };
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
  let state = { offerings, fill, empty, wait: new Set(), ask: new Set() }, color = new Map(), called = color, zoom = 1; // zoom: how much larger than usual the reader has set the letters. Everything below is measured in letters of the usual size

  function block(b, lo, ppm, colW) {
    const real = ppm; ppm /= zoom; colW /= zoom;
    const big = zoom > 1, inner = colW / b.lanes - (narrow() ? 4 : 6) / zoom, lineH = big ? 15 : colW / b.lanes > 148 ? 17 : inner <= 80 ? 14 : 15, tall = (b.lanes > 1 || big) && inner <= 56, slim = big && inner <= 117, space = inner - (inner <= 80 ? 8 : inner < 145 ? 14 : 22), pt = lineH < 17 ? 12 : inner < 220 ? 14 : 15, fits = (x) => wide(x, inner < 145 ? 12 : pt) - (inner <= 80 && !big ? x.length * 0.24 : 0) <= space; // the paddings in week.css
    const words = b.o.title.split(' '), name = inner > 80 && words.every((x) => x.split('-').every(fits)) ? b.o.title : shortTitle(b.o.title);
    const s = lastSize(b.o), w = colW / b.lanes, size = s ? sizeWords({ ...s, was: '', cap: 0, newer: null }, w > 178 ? undefined : '') : b.o.cap ? `${b.o.cap} seats` : '';
    const { o, start, end } = b, height = (end - start) * ppm, clash = b.clash.length > 0, flag = clash ? 15 : 0, roomy = height >= (lineH === 17 && o.title.length * 7.2 < w - 24 ? 39 : 50) + flag; let showTime = roomy; const full = lineH < 17 ? Math.min(3, name.split(' ').length) * 15 : 0; // in a narrow column the title comes before the professor
    let showProf = height >= (full ? Math.max(74, 41 + full) : 58) + flag && (o.prof?.length ?? 0) > 0 && !printing && (big || inner > 80 || wide(profs(o), 12) - profs(o).length * 0.48 <= space); // on paper the table names them
    const foot = size && w >= 126 && lineH === 17 && height >= (o.prof?.length ? 69 : 55) + flag + 17 * rowsOf(o.title, pt, space); // how many were in it, where the title and the professor leave room
    const room = height - (lineH < 15 ? 7 : 9) - flag - (showTime ? 16 : 0) - (foot ? 16 : 0), needs = Math.ceil((o.title.length * 7.2) / (w - 24)), linesIn = (x) => Math.max(1, Math.floor((x + 1) / lineH));
    const one = showTime && showProf && lineH === 17 && w > 200 && linesIn(room - 16) < needs; let lines = linesIn(room - (showProf && !one ? 16 : 0)); // a long title gets the professor's line, who then stands beside the time
    const names = namesOf(o.title), nick = called.get(o), twin = /\)$/.test(nick), broken = (t) => t.split(' ').map((x) => breakWord(x, fits)).join(' '), holds = (t) => t.split(/[ \u00ad]/).every((x) => x.split(/(?<=[-/])/).every(fits)) && rowsOf(t, pt, space) <= Math.min(lines, 5);
    if (twin) names.splice(1, 9, nick, nick, nick.replace('Adv. ', ''), profs(o)); // a class that shares its short name never goes without its professor
    const among = (l) => l.find(holds), known = () => among(names.slice(0, 3)) ?? among([broken(names[2])]); let label, snug = false, mark = clash;
    if (tall) { const runs = (t, h) => wide(t, 12) - t.length * 0.24 <= h - 7, up = (h) => names.slice(2).find((t) => runs(t, h)), word = () => names[2].split(' ').find((x) => /\w/.test(x) && !HANGS.test(x) && runs(x, height)); label = up(height - flag - 2); if (!label && clash) mark = !(label = up(height)); label ??= word() ?? names.at(-1); } // the frame still shows the clash
    else {
      // A short class has its name in the lines that the time leaves, so that it says when it starts.
      if (!showTime && !clash) { const was = lines; lines = linesIn(height - 15); label = height >= lineH + 13 && (among(names.slice(0, 3)) ?? among(twin ? [] : [broken(names[2]), ...names.slice(3), ...namesOf(o.title, true).slice(3)])); if (label) showTime = snug = true; else lines = was; }
      if (!showTime && !clash && lineH === 17 && linesIn(height - 3) > lines) { lines = linesIn(height - 3); snug = true; }
      label ||= known(); if (showProf && !one && (!label || (inner > 80 && label !== names[0]))) { const was = lines; lines = linesIn(room); const more = known(); if (more && (!label || more.length > label.length)) { label = more; showProf = false; } else lines = was; } // the name comes before the professor
      label ??= names.slice(3).map(broken).find(holds) ?? namesOf(o.title, true).slice(3).map(broken).find(holds) ?? broken(names.at(-1));
    }
    if (twin && !showProf && label === o.title) label = nick;
    if (printing && !showTime && !clash && !tall) label = (twin ? [nick] : namesOf(o.title, true)).map((x) => `${time(start).replace(/ .*/, '')} ${x}`).find((x) => wide(x, 12) <= space) ?? label; // paper has one line for a short class
    // A narrow column: start and end on one line, without AM and PM if need be; else on two, where there is room; else the start.
    const ends = timeRange(start, end), cut = ends.replace(/ [AP]M/g, ''), slip = (x) => wide(x, inner <= 80 && !big ? 11 : 12) - (inner <= 80 && !big ? x.length * 0.22 : 0) <= space - 2, both = [ends, cut].find(slip) ?? (!snug && height >= 21 + flag + rowsOf(label, pt, space) * lineH + 15 * (showProf + 1) && [...cut.split('–')].map((x, i) => (i ? [h('br'), x] : x + '–')));
    const mine = state.wait.has(o) ? 'Waitlisted' : state.ask.has(o) ? 'Not confirmed' : ''; // no seat yet: a dashed frame, and the word in the place of last time's size
    const detail = [` ${DAYS_LONG[b.day]} ${timeRange(start, end).replace('–', ' to ')}`, o.prof?.length && ` ${o.prof.join(', ')}`, size && ` ${size}`, mine && ' ' + mine.toLowerCase()].filter(Boolean).join(',') + (clash ? `. Clashes with ${[...new Set(b.clash.map((x) => x.o.title))].join(' and ')}` : '');
    return h('button.week-block.week-t' + color.get(o.g) + (clash ? '.week-clash' : mine ? '.is-wait' : '') + (tall ? '.is-tall' : '') + (slim ? '.is-slim' : '') + (snug ? '.is-snug' : ''), {
      type: 'button', 'aria-label': `${o.title},${detail}`, onPointerenter: (e) => { e.currentTarget.title = `${o.title},${detail}`; }, onPointerleave: (e) => e.currentTarget.removeAttribute('title'), 'data-title': o.title, 'data-detail': detail, 'data-key': `${o.id}/${b.day}/${start}`, 'data-f': `${o.id}/${b.day}/${start}`,
      style: { top: (start - lo) * real + 'px', height: (end - start) * real - 1 + 'px', left: `${(b.lane / b.lanes) * 100}%`, width: `calc(${100 / b.lanes}% - 2 * var(--gap))`, '--lines': String(Math.min(lines, 5)) },
      onClick: onPick && (() => onPick(o)),
    },
    mark && h('span.week-flag', icon('warn'), h('span.week-word', 'Clash')),
    h('span.week-title', label),
    showTime && [h('span.week-meta.week-time', timeRange(start, end), one && `, ${profs(o)}`), h('span.week-meta.week-start', both || time(start))],
    showProf && !one && !label.includes(profs(o)) && h('span.week-meta.week-prof', profs(o)), foot && h('span.week-meta.week-foot', mine || size));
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
      const word = b.querySelector('.week-word'), t = b.querySelector('.week-title').textContent.replace(/\u00ad/g, '');
      return [b, `${seen(word) ? word.textContent + ': ' : ''}${t === b.dataset.title ? '' : t + ', '}${b.dataset.title},${b.dataset.detail}`];
    });
    for (const [b, label] of next) if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
  }

  function render() {
    const all = state.offerings ?? [], own = all.filter((o) => o.own); color = tones(all); called = nicks(all);
    const byDay = [[], [], [], [], [], [], [], []];
    let lo = 540, hi = 1080; const loose = all.filter((o) => !o.m?.some((m) => m[0])), key = all.some((o) => o.m?.length && (state.wait.has(o) || state.ask.has(o))); // the fieldwork of a clinic, as a rule
    for (const o of all) {
      for (const [day, start, end] of o.m ?? []) {
        if (!day) continue; // a time that could not be read
        byDay[day].push({ o, day, start, end });
        lo = Math.min(lo, Math.floor(start / 60) * 60), hi = Math.max(hi, Math.ceil(end / 60) * 60);
      }
    }
    const days = [1, 2, 3, 4, 5, 6, 7].filter((d) => d < 6 || byDay[d].length);
    zoom = letters(); el.toggleAttribute('data-big', zoom > 1);
    const hoursW = el.clientWidth <= 520 ? 38 : 54 * zoom;
    const ppm = printing ? (all.length > 4 ? 245 : 370) / (hi - lo) : Math.floor(60 * Math.max((zoom > 1 && all.length ? 1.1 : narrow() ? 0.56 : 0.7) * zoom, state.fill ? (state.fill - ((((loose.length > 0 || own.length > 0) && !narrow()) || key) && 32)) / (hi - lo) : 1)) / 60, height = (hi - lo) * ppm;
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

    if (loose.length || own.length || key || all.some((o) => o.m?.some((m) => !m[0]))) grid.append(h('div.week-under', [['No set time', loose.filter((o) => !o.m?.length && !o.own)], ['Time not clear', all.filter((o) => o.m?.some((m) => !m[0]))], ['On its own dates', own]].map(([k, l]) => l.length > 0 && h('p.week-loose', `${k}: ${l.map((o) => o.title).join(', ')}`)), key && h('p.week-key', { 'aria-hidden': 'true' }, state.key ?? 'Dashed: no confirmed seat yet'))); // each block says it aloud by itself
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
