// What a course depends on: prerequisites, a first clinic, the other half of a clinic, and repeats. Pure functions, no DOM.
// The fields come from scripts/relations.mjs (group pre, preAny, near, know, rec, recWith, base; offering pair, yl). A missing field means none.
import { picksOf, AGAIN, isTransfer } from './store.js';
import { andList, termLabel } from './format.js';
import { termOver } from './dates.js';

export const YEARLONG = 'Yearlong: you enroll for both fall and spring'; // what to say where an offering has `yl`

const half = /[:,]?\s*(clinic)?[:,]?\s*\b(seminar|fieldwork)\b.*$/i;
const stem = (t) => t.replace(half, '').replace(/\s+clinic$/i, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase();
const away = (s, t) => (s.profile?.away ?? []).includes(t);

// Every course in the plan and on the active schedules, without those the student took off a schedule or has not said they took: [{g, t}].
export function coursesIn(state, D) {
  const out = [], on = (t, crn) => !state.sched?.[t] || state.sched[t].done || picksOf(t, undefined, state).includes(crn);
  for (const [t, l] of Object.entries(state.plan ?? {})) if (!away(state, t)) for (const e of l ?? []) if (e.g && !e.ask && (!e.live || on(t, e.crn))) out.push({ g: e.g, t });
  for (const [t, x] of Object.entries(state.sched ?? {})) if (!x.done && !away(state, t)) for (const c of picksOf(t, undefined, state)) { const o = D.offering.get(`${t}-${c}`); if (o && !out.some((y) => y.t === t && y.g === o.g)) out.push({ g: o.g, t }); }
  return out;
}
const families = new WeakMap(), family = (g, D) => { const m = families.get(D) ?? families.set(D, new Map()).get(D); return m.get(g) ?? m.set(g, familyOf(g, D)).get(g); }; // a long list asks for it at every letter typed
const familyOf = (g, D) => { // the course itself and, for a clinic, its other half
  const x = D.group.get(g); if (!x || !half.test(x.title)) return new Set([g]);
  const s = stem(x.title); return new Set([g, ...D.groups.filter((y) => stem(y.title) === s && !/^advanced/i.test(y.title)).map((y) => y.id)]);
};
const met = (g, before, state, D, t) => {
  const k = sameKey(g, D); for (const x of family(g, D)) if (before.has(x)) return true; if (k) for (const x of before) if (sameKey(x, D) === k) return true; // the same course under another name is enough
  if (k === 'crim' && state.profile?.credit?.crim) return true; const start = state.profile?.start; if (!start || start >= t || !D.group.get(g)?.off?.some((o) => o.req.includes('first'))) return false;
  return k === 'crim' || (k === 'torts' && !isTransfer(state)) ? givenTo(state) === FIRST[k] : true; // everyone past the first term has its courses, but which of these two it held depends on the year
};
/** Courses the catalog says must come in an EARLIER term (or the same one, where it says that this is enough) and that the student has not placed by then. What is no course of ours, such as introductory economics, we cannot see, so it is always among them. */
export function missingPre(o, state, D) {
  const g = D.group.get(o.g); if (!g?.pre?.length && !g?.base && !g?.know) return [];
  const before = placed(o, state, D, g.near), need = [...(g.base ? [g.base] : []), ...(g.pre ?? [])].filter((x) => D.group.has(x)), miss = need.filter((x) => !met(x, before, state, D, o.t)); // one that was last taught before core.json begins is asked of nobody
  return [...(g.preAny && miss.length < need.length ? [] : miss).map((x) => D.group.get(x)), ...(g.know ? [{ title: g.know }] : [])];
}
const placed = (o, state, D, near) => new Set(coursesIn(state, D).filter((x) => x.t < o.t || (near && x.t === o.t && x.g !== o.g)).map((x) => x.g));
const names = (l, any) => { const all = l.map((g) => g.title.replace(/: Seminar$/, '')), head = (x) => x.split(': ')[0], t = any ? [...new Set(all.map((x) => (all.filter((y) => head(y) === head(x)).length > 1 ? head(x) : x)))] : all; return !any ? andList(t) : t.length < 3 ? t.join(' or ') : `${t.slice(0, -1).join(', ')}, or ${t.at(-1)}`; }; // a clinic has its own name here too, without "Seminar". Either Criminal Procedure is "Criminal Procedure"
/** The one wording for a prerequisite. l: what missingPre() gave. */
export const preText = (o, l, D) => { const g = D.group.get(o.g); return `Usually needs ${names(l, g?.preAny)} ${g?.near ? 'before or in the same term' : 'first'}`; };
/** What a class asks to have been taken before, as every page says it: what it needs, else what it only advises. '' when nothing is missing. */
export function preNote(o, state, D) {
  const l = missingPre(o, state, D); if (l.length) return preText(o, l, D); const g = D.group.get(o.g), over = overlap(o, state, D); if (over || !g?.rec) return over;
  const before = placed(o, state, D, g.recWith), miss = g.rec.filter((x) => D.group.has(x) && !met(x, before, state, D, o.t)).map((x) => D.group.get(x)); return miss.length ? `${names(miss)} ${g.recWith ? 'in the same term' : 'first'} is advised, not required` : '';
}
// [course, one the student has, what a description says of the two].
const PR = 'property-and-regulation', SAME = 'Covers much the same as', FIT = 'federal-income-taxation', OVER = [['property', PR, SAME], [PR, 'property', SAME], [FIT + '-business-and-finance-basics', FIT, 'Not open to those who have taken']];
const overlap = (o, state, D) => OVER.filter((x) => x[0] === o.g && D.group.has(x[1])).map(([g, other, words]) => { const at = (k) => coursesIn(state, D).find((x) => x.g === k)?.t, t = at(other); return t && t <= (at(g) ?? t) ? `${words} ${D.group.get(other).title}` : ''; })[0] ?? '';
/** The other half that must be taken in the same term. Several results are alternatives: any one is enough. picks: crns or offerings. */
export function missingPair(o, picks, D) {
  if (!o.pair?.length) return []; const have = new Set((picks ?? []).map((x) => x?.crn ?? x));
  return o.pair.some((c) => have.has(c)) ? [] : o.pair.map((c) => D.offering.get(`${o.t}-${c}`)).filter(Boolean);
}
/** The other half of o that is in `list` only because of it, so that it goes where o goes. */
export function halvesWith(o, list) {
  const pair = (a, b) => !!(a.pair?.includes(b.crn) || b.pair?.includes(a.crn));
  return list.filter((x) => x.crn !== o.crn && pair(o, x) && !list.some((y) => y.crn !== o.crn && y.crn !== x.crn && pair(y, x)));
}
const topic = (t) => t.toLowerCase().replace(/ (i|ii)$/, '').replace(/^(u\.s\.|the) /, '');
// ---- THE ONE PLACE that says two courses are the same one to a student. Only what the catalog states:
// 1. It marks both for the same required first-year subject. The sentences: docs/ARCHITECTURE.md, Prerequisites.
const FIRST = { torts: 'torts-and-regulation-i', crim: 'criminal-law-and-administration' };
const needOf = (g) => Object.keys(FIRST).find((k) => g.id === FIRST[k] || g.off?.some((o) => o.req?.includes(k)));
// 2. Its description names the other one.
const STATED = [['legislation', 'statutory-interpretation-in-the-regulatory-state']];
/** Which of the two the school gave this student in the first term: the id, or false when only the student knows. In Fall 2024 it was either one (lib/planops.js, requiredOf). */
const givenTo = (state) => { const { start } = state.profile ?? {}; return !!start && !isTransfer(state) && !away(state, start) && (start >= '202503' ? FIRST.torts : start < '202403' && FIRST.crim); };
const sames = new WeakMap(); // worked out once for a catalog: group id -> what it shares with the courses that are the same
const sameKey = (gid, D) => { let m = sames.get(D); if (!m) { sames.set(D, m = new Map()); for (const g of D.groups) { const k = needOf(g) ?? STATED.find((l) => l.includes(g.id))?.[0]; if (k) m.set(g.id, k); } } return m.get(D.group.get(gid)?.id ?? gid); };
/** The same course as `gid` under another name that the student has in a term, the earliest first: {g, t}, or null. The first term of a student who has not listed it holds its assigned Torts or Criminal Law. */
export function sameIn(gid, state, D) {
  const k = sameKey(gid, D); if (!k) return null; const { start } = state.profile ?? {}, id = D.group.get(gid)?.id ?? gid, all = coursesIn(state, D);
  const given = start && start < D.next && !all.some((x) => x.t === start) && givenTo(state);
  return [...all, ...(given ? [{ g: given, t: start }] : [])].filter((x) => (D.group.get(x.g)?.id ?? x.g) !== id && sameKey(x.g, D) === k).sort((a, b) => a.t.localeCompare(b.t))[0] ?? null;
}
/** "You took Torts and Regulation I in Fall 2026", "Torts and Regulation is in your plan for Fall 2027", or '' when no other course is the same as this one. */
export function sameWords(gid, state, D) { const x = sameIn(gid, state, D), t = x && D.group.get(x.g).title; return !x ? '' : x.t < D.next ? (termOver(x.t) ? `You took ${t} in ${termLabel(x.t)}` : `You are taking ${t} now`) : `${t} is in your plan for ${termLabel(x.t)}`; }
/** The earlier term in which the student took (or placed) this course, or one that is the same, or null. */
export function repeatOf(o, state, D) {
  const title = o.title ?? D.group.get(o.g)?.title ?? '';
  if (o.yl || AGAIN.test(title)) return null; const same = sameIn(o.g, state, D);
  return [...coursesIn(state, D), same].filter((x) => x && x.t < o.t && (x === same || x.g === o.g || topic(D.group.get(x.g)?.title ?? x.g) === topic(title))).map((x) => x.t).sort()[0] ?? null;
}
/** For a course that meets a required first-year subject: that the student has met it, or which assigned course it stands for. '' for any other course. */
export function needWords(g, state, D) {
  const k = needOf(g), other = D.group.get(FIRST[k]), said = k && sameWords(g.id, state, D); return !k || g.off.at(-1)?.req.includes('first') ? '' : said ? said + ', which meets the same requirement' : other && other !== g ? `Meets the same requirement as ${other.title.replace(/ I$/, '\u00a0I')}` : '';
}
// Stricter than repeatOf, for suggestions only: the same subject under another heading, such as two bankruptcy or two evidence courses.
const SIBLING = [/^(u\.s\. )?international taxation/i, /^federal income tax/i, /^criminal law|^criminal law and administration/i, /legislation|statutory interpretation/i, /^torts/i, /^(civil )?procedure( i)?$/i, /^business organizations/i, /employment (discrimination|and labor)|workplace discrimination/i, /^first amendment/i, /^property/i, /federal courts|federal jurisdiction|state courts in a federal/i, /trusts and estates/i, /^contracts/i, /^constitutional law i$/i];
const keys = new WeakMap();
export function subjectOf(g, D) { // two courses with the same key cover the same subject
  let m = keys.get(D); if (!m) keys.set(D, m = new Map()); if (m.has(g)) return m.get(g);
  const t = D.group.get(g)?.title ?? g, same = sameKey(g, D), i = /^advanced|theor|history/i.test(t) ? -1 : SIBLING.findIndex((r) => r.test(t)), k = same ? '=' + same : i < 0 ? topic(t) : '#' + i; m.set(g, k); return k;
}
export const siblingOf = (g, others, D) => { const k = subjectOf(g, D); for (const x of others) if (x === g || subjectOf(x, D) === k) return x; return null; }; // -> the group id already taken or planned, or null
