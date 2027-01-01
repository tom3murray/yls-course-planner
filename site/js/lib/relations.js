// What a course depends on: prerequisites, a first clinic, the other half of a clinic, and repeats. Pure functions, no DOM.
// The fields come from scripts/relations.mjs (group pre, preAny, base; offering pair, yl). A missing field means none.
import { picksOf } from './store.js';

const half = /[:,]?\s*(clinic)?[:,]?\s*\b(seminar|fieldwork)\b.*$/i;
const stem = (t) => t.replace(half, '').replace(/\s+clinic$/i, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase();
const away = (s, t) => (s.profile?.away ?? []).includes(t);

// Every course in the plan and on the active schedules, without those the student took off a schedule: [{g, t}].
export function coursesIn(state, D) {
  const out = [], on = (t, crn) => !state.sched?.[t] || state.sched[t].done || picksOf(t, undefined, state).includes(crn);
  for (const [t, l] of Object.entries(state.plan ?? {})) if (!away(state, t)) for (const e of l ?? []) if (e.g && (!e.live || on(t, e.crn))) out.push({ g: e.g, t });
  for (const [t, x] of Object.entries(state.sched ?? {})) if (!x.done && !away(state, t)) for (const c of picksOf(t, undefined, state)) { const o = D.offering.get(`${t}-${c}`); if (o && !out.some((y) => y.t === t && y.g === o.g)) out.push({ g: o.g, t }); }
  return out;
}
const family = (g, D) => { // the course itself and, for a clinic, its other half
  const x = D.group.get(g); if (!x || !half.test(x.title)) return new Set([g]);
  const s = stem(x.title); return new Set([g, ...D.groups.filter((y) => stem(y.title) === s && !/^advanced/i.test(y.title)).map((y) => y.id)]);
};
const met = (g, before, state, D, t) => {
  for (const x of family(g, D)) if (before.has(x)) return true;
  if (g === 'criminal-law-and-administration' && state.profile?.credit?.crim) return true;
  const start = state.profile?.start; // everyone past the first term has taken its required courses
  return !!start && start < t && !!D.group.get(g)?.off?.some((o) => o.req.includes('first'));
};

/** Courses the catalog says must come in an EARLIER term and that the student has not placed before o.t. */
export function missingPre(o, state, D) {
  const g = D.group.get(o.g); if (!g?.pre?.length && !g?.base) return [];
  const before = new Set(coursesIn(state, D).filter((x) => x.t < o.t).map((x) => x.g)), need = [...(g.base ? [g.base] : []), ...(g.pre ?? [])];
  const miss = need.filter((x) => D.group.has(x) && !met(x, before, state, D, o.t));
  return (g.preAny && miss.length < need.length ? [] : miss).map((x) => D.group.get(x));
}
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
// Courses that change every time, and clinics that run on for more terms, may be taken again.
const AGAIN = /directed research|reading group|supervised|externship|^advanced .*(clinic|fieldwork|project)|workshop/i;
const topic = (t) => t.toLowerCase().replace(/ (i|ii)$/, '').replace(/^(u\.s\.|the) /, '');
/** The earlier term in which the student took (or placed) this course, or null. */
export function repeatOf(o, state, D) {
  const title = o.title ?? D.group.get(o.g)?.title ?? '';
  if (o.yl || AGAIN.test(title)) return null;
  return coursesIn(state, D).filter((x) => x.t < o.t && (x.g === o.g || topic(D.group.get(x.g)?.title ?? x.g) === topic(title))).map((x) => x.t).sort()[0] ?? null;
}
// Stricter than repeatOf, for suggestions only: the same subject under another heading, such as two bankruptcy or two evidence courses.
const SIBLING = [/^(u\.s\. )?international taxation/i, /^federal income tax/i, /^criminal law|^criminal law and administration/i, /legislation|statutory interpretation/i, /^torts/i, /^(civil )?procedure( i)?$/i, /^business organizations/i, /employment (discrimination|and labor)|workplace discrimination/i, /^first amendment/i, /^property/i, /federal courts|federal jurisdiction|state courts in a federal/i, /trusts and estates/i, /^contracts/i, /^constitutional law i$/i];
const keys = new WeakMap();
export function subjectOf(g, D) { // two courses with the same key cover the same subject
  let m = keys.get(D); if (!m) keys.set(D, m = new Map()); if (m.has(g)) return m.get(g);
  const t = D.group.get(g)?.title ?? g, i = /^advanced|theor|history/i.test(t) ? -1 : SIBLING.findIndex((r) => r.test(t)), k = i < 0 ? topic(t) : '#' + i; m.set(g, k); return k;
}
export const siblingOf = (g, others, D) => { const k = subjectOf(g, D); for (const x of others) if (x === g || subjectOf(x, D) === k) return x; return null; }; // -> the group id already taken or planned, or null
