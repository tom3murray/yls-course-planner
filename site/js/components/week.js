// Week grid. week({offerings, ghost?, onPick?, fill?, empty?}) -> {el, set({offerings, ghost, fill, empty})}
// fill: how many pixels the hours may take, so that the whole day fits a given space. empty: what a week with no classes says.
import { h, icon } from '../lib/dom.js';
import { DAYS, DAYS_LONG, timeRange, time, meets } from '../lib/format.js';

const SHORT = { administrative: 'Admin', constitutional: 'Con', constitution: 'Const.', criminal: 'Crim', procedure: 'Pro', corporations: 'Corps', corporate: 'Corp.', corporation: 'Corp.', international: "Int'l", federal: 'Fed', jurisdiction: 'Juris.', property: 'Prop.', contracts: 'K', evidence: 'Evid.', introduction: 'Intro', advanced: 'Adv.', legislation: 'Legis.', regulation: 'Reg.', environmental: 'Envtl.', intellectual: 'IP', securities: 'Secs.', taxation: 'Tax', professional: 'Prof.', responsibility: 'Resp.', fundamentals: 'Fund.', organizations: 'Orgs', business: 'Biz', clinic: 'Clinic', seminar: 'Sem.', practicum: 'Prac.', litigation: 'Lit.', immigration: 'Immig.', antitrust: 'Antitr.', bankruptcy: 'Bankr.', government: "Gov't", american: 'Am.', history: 'Hist.', philosophy: 'Phil.', economics: 'Econ.', comparative: 'Comp.' };

export function shortTitle(title) {
  const words = title.replace(/\(.*?\)/g, '').split(/[:—]/)[0].trim().replace(/^(\[(The|A)\]|The|A) /, '').split(/[\s/]+/).filter(Boolean);
  const out = words.map((w) => { const k = w.toLowerCase().replace(/[,.;]/g, ''); return SHORT[k] ?? (w.length > 8 ? w.slice(0, 6) + '.' : w.replace(/[,;]$/, '')); });
  return out.filter((w, i) => i === 0 || !/^(of|and|the|in|to|for|on|&)$/i.test(w)).slice(0, 3).join(' ');
}
export const tone = (g) => { let n = 0; for (const c of String(g)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n % 8; };

// One color per class on a schedule. A class keeps its color when others are added after it.
export function tones(list) {
  const m = new Map(), used = new Set();
  for (const { g } of list) { if (m.has(g)) continue; let t = tone(g); for (let i = 0; i < 8 && used.has(t); i++) t = (t + 3) % 8; used.add(t); m.set(g, t); }
  return m;
}

const lastName = (p) => { const parts = p.replace(/,?\s+(Jr\.?|Sr\.?|I{2,3}|IV)$/, '').split(' '); return parts[parts.length - 1]; };
const profs = (o) => (o.prof ?? []).map(lastName).join(', ');
const hourLabel = (m) => `${Math.floor(m / 60) % 12 || 12} ${m < 720 || m >= 1440 ? 'AM' : 'PM'}`;

// Side-by-side lanes: blocks that overlap (directly or in a chain) share the column width.
function layout(blocks) {
  blocks.sort((a, b) => a.start - b.start || a.ghost - b.ghost || b.end - a.end);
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

export function week({ offerings = [], ghost, onPick, fill = 0, empty = '' } = {}) {
  const el = h('div.week');
  let state = { offerings, ghost, fill, empty }, color = new Map(), lineH = 15;

  function block(b, lo, hi, ppm) {
    const { o, start, end } = b, least = b.ghost ? 50 : 0, y = Math.max(lo, Math.min(start, hi - least)), height = (Math.max(y + least, Math.min(end, hi)) - y) * ppm, // a preview outside the hours shown sits at the edge
      clash = b.clash.length > 0;
    const flag = clash || b.ghost ? 15 : 0, showTime = height >= 50 + flag, showProf = height >= 74 + flag && (o.prof?.length ?? 0) > 0;
    const lines = Math.max(1, Math.floor((height - 9 - flag - (showTime ? 16 : 0) - (showProf ? 16 : 0)) / lineH));
    const detail = [` ${DAYS_LONG[b.day]} ${timeRange(start, end)}`, o.prof?.length && ` ${o.prof.join(', ')}`].filter(Boolean).join(',') + (clash ? `. Clashes with ${[...new Set(b.clash.map((x) => x.o.title))].join(' and ')}` : '');
    return h('button.week-block.week-t' + color.get(o.g) + (clash ? '.week-clash' : '') + (b.ghost ? '.week-ghost' : ''), {
      type: 'button', 'aria-label': `${b.ghost ? 'Preview: ' : ''}${o.title},${detail}`, title: `${o.title},${detail}`, 'data-title': o.title, 'data-detail': detail, 'data-key': `${o.id}/${b.day}/${start}`,
      style: { top: (y - lo) * ppm + 'px', height: height - 1 + 'px', left: `${(b.lane / b.lanes) * 100}%`, width: `calc(${100 / b.lanes}% - 2px)`, '--lines': String(Math.min(lines, 5)) },
      onClick: onPick && (() => onPick(o)),
    },
    clash ? h('span.week-flag', icon('warn'), h('span.week-word', 'Clash')) : !!b.ghost && h('span.week-flag', h('span.week-word', 'Preview')),
    h('span.week-title.week-full', o.title), h('span.week-title.week-short', shortTitle(o.title)),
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
    const picked = state.offerings ?? [];
    const g = state.ghost && !picked.some((o) => o.id === state.ghost.id) ? state.ghost : null;
    const all = g ? [...picked, g] : picked; color = tones(all);
    const byDay = [[], [], [], [], [], [], [], []], untimed = [];
    let lo = 540, hi = 1080;
    for (const o of all) {
      if (!o.m?.length) { if (o !== g) untimed.push(o); continue; }
      for (const [day, start, end] of o.m) {
        byDay[day].push({ o, day, start, end, ghost: o === g ? 1 : 0 });
        if (o !== g) lo = Math.min(lo, Math.floor(start / 60) * 60), hi = Math.max(hi, Math.ceil(end / 60) * 60);
      }
    }
    const days = [1, 2, 3, 4, 5, 6, 7].filter((d) => d < 6 || byDay[d].some((b) => !b.ghost)); // a preview never moves the hours or the days
    const ppm = state.fill ? Math.max(0.75, state.fill / (hi - lo)) : 1, height = (hi - lo) * ppm;
    for (const d of days) layout(byDay[d]);
    lineH = (el.clientWidth - 48) / days.length > 122 ? 17 : 15;
    const hours = []; for (let m = lo; m <= hi; m += 60) hours.push(m);

    const grid = h('div.week-grid', { style: { '--days': String(days.length), '--hour': 60 * ppm + 'px' } },
      h('div.week-corner'), days.map((d) => h('div.week-day', { 'aria-hidden': 'true' }, DAYS[d])),
      h('div.week-hours', { 'aria-hidden': 'true', style: { height: height + 'px' } }, hours.slice(0, -1).map((m) => h('span', { style: { top: (m - lo) * ppm + 'px' } }, hourLabel(m)))),
      days.map((d) => h('div.week-col', { style: { height: height + 'px' } }, byDay[d].map((b) => block(b, lo, hi, ppm)))));

    if (state.empty && !all.length) grid.append(h('div.week-empty', state.empty));
    const rest = untimed.length ? h('div.week-untimed', h('h3', 'No set time'), h('ul', untimed.map((o) => h('li', h('button.week-chip.week-t' + color.get(o.g), { type: 'button', 'data-key': o.id, onClick: onPick && (() => onPick(o)) }, o.title))))) : null;

    const text = [];
    for (const d of days) for (const b of byDay[d]) text.push(h('li', `${b.ghost ? 'Preview: ' : ''}${DAYS_LONG[d]} ${time(b.start)} to ${time(b.end)}: ${b.o.title}${b.clash.length ? ' (time clash)' : ''}`));
    for (const o of untimed) text.push(h('li', `${o.title}: ${meets(o.m)}`));
    const sr = h('div.week-sr', h('p', text.length ? 'Weekly schedule as a list:' : 'No classes on this schedule.'), h('ul', text));

    const focused = el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    el.replaceChildren(grid, ...(rest ? [rest] : []), sr);
    if (focused) [...el.querySelectorAll('[data-key]')].find((n) => n.dataset.key === focused)?.focus({ preventScroll: true });
    if (el.isConnected) relabel();
  }

  render();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(relabel).observe(el);
  return { el, set(next = {}) { state = { ...state, ...next }; render(); } };
}
