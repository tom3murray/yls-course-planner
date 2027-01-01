// What a course depends on: prerequisites, a first clinic, the other half of a clinic, and repeats. Pure functions, no DOM.
// The fields come from scripts/relations.mjs (group pre, preAny, base; offering pair, yl). A missing field means none.
import { picksOf, AGAIN, isTransfer } from './store.js';
import { andList, termLabel } from './format.js';

export const YEARLONG = 'Yearlong: you enroll for both fall and spring'; // what to say where an offering has `yl`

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
const families = new WeakMap(), family = (g, D) => { const m = families.get(D) ?? families.set(D, new Map()).get(D); return m.get(g) ?? m.set(g, familyOf(g, D)).get(g); }; // a long list asks for it at every letter typed
const familyOf = (g, D) => { // the course itself and, for a clinic, its other half
  const x = D.group.get(g); if (!x || !half.test(x.title)) return new Set([g]);
  const s = stem(x.title); return new Set([g, ...D.groups.filter((y) => stem(y.title) === s && !/^advanced/i.test(y.title)).map((y) => y.id)]);
};
const met = (g, before, state, D, t) => {
  for (const x of family(g, D)) if (before.has(x)) return true;
  if (g === 'criminal-law-and-administration' && state.profile?.credit?.crim) return true;
  const start = state.profile?.start; // everyone past the first term has taken its required courses
  return !!start && start < t && !!D.group.get(g)?.off?.some((o) => o.req.includes('first'));
};

/** The one wording for a prerequisite. l: what missingPre() gave. A clinic has its own name here too, without "Seminar". */
export const preText = (o, l, D) => { const names = l.map((g) => g.title.replace(/: Seminar$/, '')); return `Usually needs ${D.group.get(o.g)?.preAny ? names.join(' or ') : andList(names)} first`; };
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
const topic = (t) => t.toLowerCase().replace(/ (i|ii)$/, '').replace(/^(u\.s\.|the) /, '');
// ---- THE ONE PLACE that says two courses are the same one to a student. Only what the catalog states:
// 1. It marks both for the same required first-year subject. "Students will satisfy the Torts and Regulation graduation requirement by successfully completing this course" (Torts and Regulation), and
//    "Students may satisfy the graduation requirement by satisfactorily completing Criminal Law and Administration or Criminal Law, but may not enroll in both courses" (Fall 2025).
const FIRST = { torts: 'torts-and-regulation-i', crim: 'criminal-law-and-administration' };
const needOf = (g) => Object.keys(FIRST).find((k) => g.id === FIRST[k] || g.off?.some((o) => o.req?.includes(k)));
// 2. Its description names the other one: "Students who have taken Statutory Interpretation in the Regulatory State are not eligible to take this course" (Legislation), and "this course is a substitute for the advanced course in Legislation".
const STATED = [['legislation', 'statutory-interpretation-in-the-regulatory-state']];
const sames = new WeakMap(); // worked out once for a catalog: group id -> what it shares with the courses that are the same
const sameKey = (gid, D) => { let m = sames.get(D); if (!m) { sames.set(D, m = new Map()); for (const g of D.groups) { const k = needOf(g) ?? STATED.find((l) => l.includes(g.id))?.[0]; if (k) m.set(g.id, k); } } return m.get(D.group.get(gid)?.id ?? gid); };
/** The same course as `gid` under another name that the student has in a term, the earliest first: {g, t}, or null. The first term of a student who has not listed it holds its assigned Torts or Criminal Law. */
export function sameIn(gid, state, D) {
  const k = sameKey(gid, D); if (!k) return null; const { start } = state.profile ?? {}, id = D.group.get(gid)?.id ?? gid, all = coursesIn(state, D);
  const given = start && start < D.next && !isTransfer(state) && !away(state, start) && !all.some((x) => x.t === start) && (start >= '202503' ? FIRST.torts : start < '202403' && FIRST.crim); // in Fall 2024 it was either one (lib/planops.js, requiredOf)
  return [...all, ...(given ? [{ g: given, t: start }] : [])].filter((x) => (D.group.get(x.g)?.id ?? x.g) !== id && sameKey(x.g, D) === k).sort((a, b) => a.t.localeCompare(b.t))[0] ?? null;
}
/** "You took Torts and Regulation I in Fall 2026", "Torts and Regulation is in your plan for Fall 2027", or '' when no other course is the same as this one. */
export function sameWords(gid, state, D) { const x = sameIn(gid, state, D), t = x && D.group.get(x.g).title; return !x ? '' : x.t < D.next ? `You took ${t} in ${termLabel(x.t)}` : `${t} is in your plan for ${termLabel(x.t)}`; }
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
