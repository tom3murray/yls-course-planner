// The degree on paper, for a student and an adviser: each requirement, where it stands, and the course and term that meet it, then the rules that go by units, such as graded units.
// My plan and a shared plan both print it. The screen has the checklist (components/reqs.js), and both read reqsView() and its words.
import { h } from '../lib/dom.js';
import { LOOK } from '../lib/rules.js';
import { andList, termLabel } from '../lib/format.js';
import { effectiveTerm, isTucked, roomOf, SEASONS, termCodes, yearsOf } from '../lib/planops.js';
import { clinicKey, linedText, missing, nameOf, progress, reqsView } from './reqs.js';

const ONE = ['crim', 'torts', 'pr', 'exp', 'ccc', 'saw', 'sp', 'writingdeadline']; // met by particular courses, which are named, and the date of the first paper
// "Trial Practice, Spring 2027 and Spring 2028". A clinic with its fieldwork is one. A long title goes without its second part, because the plan above has it whole.
function byText(list) {
  const out = new Map(); for (const c of list) { const k = clinicKey(c.title), x = out.get(k) ?? { title: '', terms: new Set() }; if (!x.title || / seminar$/i.test(c.title)) x.title = c.title; x.terms.add(c.term); out.set(k, x); }
  return [...out.values()].map((x) => { const t = x.title.replace(/(clinic.*?):? (seminar|fieldwork)$/i, '$1'); return `${t.length > 50 ? t.replace(/(.{12,}?): .*/, '$1') : t}, ${andList([...x.terms].sort().map(termLabel))}`; }).join('; ');
}
// A rule that goes by units, in numbers: "Met by your plan: 76 units, 51 needed".
function inUnits(i) {
  if (i.mine) return `${i.mine}${/\d$/.test(i.mine) ? ' units' : ''}${i.why ? `. ${i.why}` : ''}`; // the units of each term
  const n = i.have + i.planned, u = `${n} ${n === 1 ? 'unit' : 'units'}`, met = ['done', 'ontrack'].includes(i.status) && LOOK[i.status];
  if (i.status === 'info') return `${u} so far, at most ${i.need} count`; if (i.id === 'graded' && !met) return `${u}, ${i.need} needed. ${missing(i).split('. ')[0].replace(/^((?:Up to )?[\d.]+(?: to [\d.]+)?) (left|too many)$/, '$1 credit/fail $2').replace(/^None left$/, 'No credit/fail left')}`; if (!met) return missing(i) || progress(i);
  if (i.id === 'writingdeadline') return i.status === 'done' || !i.due ? met : `${i.unsure ?? (i.sure === false ? 'Planned, but not certain' : i.sure ? 'Planned, if the professor agrees' : met)}: a paper by ${i.due}`;
  if (['terms', 'first'].includes(i.id)) return met; const left = i.id === 'graded' && i.free > 0 && i.status !== 'done' && !/^Met if/.test(i.unsure) ? `. ${i.free} credit/fail left` : ''; return i.unsure ? `${u}, ${i.need} needed. ${i.unsure}${left}` : `${met}: ${u}, ${i.need} needed${left}`;
}
/** {ones, rules}: every requirement once. ones: [{id, name, text}], met by particular courses, which are named with their term. rules: those that go by units, such as graded units. */
export function sheetRows(state, D, v = reqsView(state, D)) {
  const all = [...v.rows, ...v.totals, ...v.settled].filter((i, k, l) => i.id !== 'units' && i.look !== 'over' && l.findIndex((x) => x.id === i.id) === k), is = (i) => ONE.includes(i.id);
  return { ones: all.filter(is).map((i) => { const by = byText((i.courses ?? []).filter((c) => c.on)), says = (i.id !== 'writingdeadline' && linedText(i)) || (i.status === 'short' ? missing(i) : i.id === 'writingdeadline' && inUnits(i)) || progress(i); return { id: i.id, name: nameOf(i), text: !by ? says : i.status === 'short' ? `${says}. Counted: ${by}` : `${says}: ${by}` }; }),
    rules: all.filter((i) => !is(i)).map((i) => ({ id: i.id, name: nameOf(i), text: inUnits(i) })) };
}
// Does the plan need smaller letters to stay on one page (1), or a smaller page too (2)? A year is as high as the fuller of its terms, and the list "Want to take" as its longest group.
function full(state, D) {
  const rows = (l) => l.filter((e) => !isTucked(e, l, D)).length, most = (l) => Math.max(0, ...l), room = roomOf(state, D);
  const n = yearsOf(termCodes(state, D), false).reduce((n, y) => n + most(y.terms.map((t) => rows(effectiveTerm(state, t, D).entries))), 0) + (room.length ? 1 + most(SEASONS.map((k) => rows(room.filter((e) => e.season === k)))) : 0); return n > 15 ? 2 : n > 12 ? 1 : null;
}
export function reqsSheet(state, D) {
  const v = reqsView(state, D), { ones, rules } = sheetRows(state, D, v), list = (l, cls) => h('dl' + cls, l.map((r) => h('div', { 'data-id': r.id }, h('dt', r.name), h('dd', r.text))));
  return h('section.sheet-reqs', { 'data-full': full(state, D) }, h('h2', 'Degree requirements'), list(ones, ''), list(rules, '.sheet-rules'),
    h('p', v.papers && `${v.papers.text.replace(/Written one already\? Open it and count it\. | Then choose \w+ here\./g, '')} `, // on paper nothing opens
      v.notes.map((n) => `${n.title}: ${n.text} `), 'A planning aid. The registrar and Yale Degree Audit have the final word.'));
}
