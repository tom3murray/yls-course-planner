// Who usually teaches a course and how many people are usually in it. Used by the course page and the long-term list, so both say the same.
import { lastName, seasonOf, termLabel, workWords } from './format.js';
import { likelyTeacher, likelyWord, recentTeachers, teachers } from './profhist.js';
import { eitherWay } from './exams.js';
import { expectedIn } from './regular.js';
import { sizeOf, smallGroup } from './sizes.js';

/** Who usually teaches it: {list, usual}. null when no one stands out. The same people that likelyTeacher() names on the course page and in My plan, in every season
 *  the course is expected in, so the list never says "usually" of someone the other pages leave out. */
export function usualTeachers(g, D) {
  if (taughtByMany(g, D)) return null;
  const all = ['fall', 'spring'], ran = all.filter((s) => g.off.some((o) => seasonOf(o.t) === s && o.prof.length)), soon = ran.filter((s) => expectedIn(g, s));
  const said = (soon.length ? soon : ran).map((s) => likelyTeacher(g, s, D)); if (!said.length || said.some((x) => !x || x.name !== said[0].name)) return null;
  const list = teachers(g, D), top = said[0].names.map((n) => list.find((t) => t.name === n)), terms = new Set(g.off.filter((o) => o.prof.length).map((o) => o.t)).size;
  return { list: top, usual: list.length > top.length || top[0].times < terms };
}
const known = (off, D) => off.map((o) => ({ o, t: o.t, n: sizeOf(o, D)?.n })).filter((x) => x.n > 0);
/** With whom, and how many people shared the curve: [{prof: [names], terms, lo, hi}], next term's professors first, then the most recent.
 *  lo and hi cover every class of theirs whose enrollment we know. People who only ever taught it together are one line.  lo and hi are null without enrollment data. sizes: {term: [enrolled]} of the terms we know.
 *  Terms in which no professor was named come last, with prof: []. */
export function byProfessor(g, D) {
  const by = new Map(), all = g.off, named = new Set(all.filter((o) => o.prof.length).map((o) => o.t)), now = (x) => x.terms.includes(D.next);
  for (const o of all) for (const n of o.prof) by.get(n)?.push(o) ?? by.set(n, [o]);
  const lines = new Map(); for (const [n, l] of by) { const k = l.map((o) => o.id).join(), x = lines.get(k); x ? x.prof.push(n) : lines.set(k, { prof: [n], l }); }
  const termsOf = (l) => [...new Set(l.map((o) => o.t))].sort(), out = [...lines.values()].map(({ prof, l }) => {
    const sizes = {}; for (const { t, n } of known(l, D)) (sizes[t] ??= []).push(n);
    const ns = Object.values(sizes).flat();
    return { prof, terms: termsOf(l), sizes, lo: ns.length ? Math.min(...ns) : null, hi: ns.length ? Math.max(...ns) : null };
  }).sort((a, b) => now(b) - now(a) || b.terms.filter((t) => t < D.next).at(-1)?.localeCompare(a.terms.filter((t) => t < D.next).at(-1) ?? '') || b.terms.length - a.terms.length);
  const bare = termsOf(all.filter((o) => !named.has(o.t))); return bare.length ? [...out, { prof: [], terms: bare, sizes: {}, lo: null, hi: null }] : out;
}
/** Its classes in the last four terms it ran, to filter and order by: [{o, t, n}]. Small groups are never mixed with lectures here, or required
 *  first-year classes with later ones. */
export function recentSizes(g, D) {
  const later = g.off.filter((o) => !isFirst(o)), all = known(later.length ? later : g.off.filter((o) => !smallGroup(o, D)), D), terms = [...new Set(all.map((x) => x.t))].sort().slice(-4);
  return all.filter((x) => terms.includes(x.t));
}
const isFirst = (o) => !!o.req?.includes('first');
const range = (ns) => { const lo = Math.min(...ns), hi = Math.max(...ns); return lo === hi ? String(lo) : `${lo} to ${hi}`; };
/** THE RULE for a range of class sizes, everywhere on the site: the smallest and the largest of all the classes it speaks of whose enrollment we know. Nothing is left out
 *  as unusual or old, so a range always agrees with the table of past classes. Where that makes it wide, the page says what divides it (sizeText), and never narrows it.
 *  "16 to 123", or "73 enrolled in Fall 2025" when there was one term. '' without data. */
export function sizeRange(off, D) {
  const l = known(off, D); if (!l.length) return '';
  return range(l.map((x) => x.n)) + (l.every((x) => x.t === l[0].t) ? ` enrolled in ${termLabel(l[0].t)}` : '');
}
export const enrollmentRange = (g, D) => sizeRange(g.off, D);
/** The same for the classes that these people taught, alone or with others: "16 to 34 enrolled". '' when we know none. */
export function sizeWith(g, names, D) { const s = sizeRange(g.off.filter((o) => o.prof.some((n) => names.includes(n))), D); return s && (/enrolled/.test(s) ? s : s + ' enrolled'); }
/** Several professors taught it at once the last time, each a class of their own, as in the required first-year courses. Then no one name says who will teach it. */
export function taughtByMany(g, D) { const l = g.off.filter((o) => o.t < D.next && o.prof.length), t = l.at(-1)?.t; return new Set(l.filter((o) => o.t === t).map((o) => o.prof[0])).size > 3; }
/** The sizes in one sentence for the top of the course page: the whole range, then what divides it, by kind of class or by professor. '' without data. */
export function sizeText(g, D) {
  const none = g.off.some((o) => sizeOf(o, D)?.n === 0), empty = none ? ' Classes with no students are left out.' : ''; // the table below shows them, so this says why the range starts higher
  const whole = enrollmentRange(g, D); if (!whole) return none ? 'No students enrolled in the past classes we have numbers for.' : ''; if (/enrolled/.test(whole)) return whole + '.' + empty;
  const all = known(g.off, D), later = all.some((x) => !isFirst(x.o)), kinds = new Map();
  for (const x of all) { const k = smallGroup(x.o, D) ? 'in first-year small groups' : !isFirst(x.o) ? 'in upper-level classes' : later ? 'in required first-year classes' : 'in large classes'; kinds.set(k, [...(kinds.get(k) ?? []), x.n]); }
  const said = (parts) => `${whole} enrolled in a class since ${termLabel(all.map((x) => x.t).sort()[0])}${parts.length ? ': ' + parts.join(', ') : ''}.${empty}`;
  if (kinds.size > 1) return said([...kinds].sort((a, b) => Math.min(...b[1]) - Math.min(...a[1])).map(([k, ns]) => `${range(ns)} ${k}`));
  // By professor only when one's classes are clearly bigger than another's, there are few of them, and none is long gone.
  const l = byProfessor(g, D).filter((x) => x.lo), by = [...l].sort((a, b) => a.lo - b.lo), last = g.off.filter((o) => o.t < D.next).at(-1)?.t;
  const splits = (l.length === 2 || l.length === 3) && by.every((x, i) => !i || x.lo > by[i - 1].hi) && by.at(-1).lo >= by[0].hi * 1.5 && l.every((x) => x.prof.length && x.prof.length < 3 && x.terms.some((t) => +t >= +last - 200));
  return said(splits ? l.map((x) => `${range([x.lo, x.hi])} with ${x.prof.map(lastName).join(' and ')}`) : []);
}

// ---- who teaches it in a fall or a spring, and how many enroll with them
// A class held for one group of students, by its own title: "Federal Courts for Federal Clerks". The catalog has no other reliable sign, and a small class alone is none.
const isSpecial = (o) => /\bfor (\w+ )?clerks\b/i.test(o.title ?? '');
/** The classes of a semester that a student choosing courses can compare: upper-level ones, or where there are none the required first-year lectures without their small groups.
 *  A class for one group of students counts only where there is no other. */
export function comparable(g, s, D) {
  const ran = g.off.filter((o) => seasonOf(o.t) === s), open = ran.filter((o) => !isSpecial(o)), off = open.length ? open : ran, later = off.filter((o) => !isFirst(o)), big = off.filter((o) => !smallGroup(o, D));
  return later.length ? later : big.length ? big : off;
}
const FAR = 20; // this many students more or fewer is another kind of class
/** Is a class of n students another kind of class than those of lo to hi? By 20 students, or among small classes by 8 when it is also half as large again: 23 beside 12 to 13. */
const isFar = (n, lo, hi) => n >= hi + FAR || n <= lo - FAR || (n >= hi + 8 && n >= hi * 1.5) || (n <= lo - 8 && n * 1.5 <= lo);
const spanOf = (off, D) => range(known(off, D).map((x) => x.n)), elsewhere = (off, D) => `${spanOf(off, D)} in ${off.length > 1 ? `${seasonOf(off[0].t)} classes` : `a ${seasonOf(off[0].t)} class`}`;
const enrolled = (off, D) => { const r = sizeRange(off, D); return !r || /enrolled/.test(r) ? r : r + ' enrolled'; };
/** THE RULE for the size beside a name: {size, short, off}. Classes of this semester that all of them taught, else those that any of them did, else theirs in the other semester,
 *  which the words then say. '' when we know none. off: the classes it counts. short: the same for a card. s: 'fall', 'spring' or 'either'. */
export function sizeIn(g, names, s, D) {
  const either = s === 'either', here = either ? ['fall', 'spring'].flatMap((x) => comparable(g, x, D)) : comparable(g, s, D), first = here.length > 0 && here.every(isFirst), there = either ? [] : comparable(g, s === 'fall' ? 'spring' : 'fall', D).filter((o) => isFirst(o) === first);
  const all = (l) => l.filter((o) => names.every((n) => o.prof.includes(n))), any = (l) => l.filter((o) => o.prof.some((n) => names.includes(n)));
  const off = [all(here), any(here), all(there), any(there)].map((l) => known(l, D).map((x) => x.o)).find((l) => l.length) ?? [], other = !either && off.length > 0 && seasonOf(off[0].t) !== s;
  if (other) { const size = elsewhere(off, D); return { size, short: size, off }; } // "15 in a fall class"
  const size = enrolled(off, D); return { size, short: size.replace(/ enrolled.*/, ''), off };
}
/** The classes of other professors, by name: "102 with Smith", "16 to 64 with Meares or Mitchell", "12 to 30 with other professors" where there are more than two to name. */
export const OTHERS = /, or [\d to]+ with .*$/; // what it adds to a line, for a place where the past classes stand beside it
/** Only the numbers, where a card or a phone row has no room for more: "10 to 73". They are always those of the people named beside them. A number that is not says so: "3 with Klee". */
export const sizeBrief = (x) => { const t = x.replace(OTHERS, '').replace(/ with other professors$/, ' with others'), l = t.split(', '); if (l.length < 2) return t; const here = l.filter((y) => !/ class(es)? with /.test(y)); return range((here.length ? here : l).join().match(/\d+/g).map(Number)); }; // a class of the other semester is not in the range of this one
const team = (l) => (l.length > 2 ? `${lastName(l[0])} and others` : l.map(lastName).join(' and '));
const teamsOf = (off) => [...new Map(off.map((o) => [[...o.prof].sort().join(), o.prof])).values()];
const whom = (off, D) => { const l = teamsOf(off.filter((o) => sizeOf(o, D)?.n > 0)); return ` with ${l.length < 3 && l.every((x) => x.length && x.length < 3) ? l.map(team).join(' or ') : 'other professors'}`; }, withWhom = (off, D) => spanOf(off, D) + whom(off, D);
/** THE ONE ANSWER to "who teaches it in this season, and how many enroll with them". Every page takes its names, its words and its numbers from here.
 *  null when it has not run in that season, else {kind, listed, word, people: [{names, text, size, short, off}], size, short, off, each}.
 *  kind: 'listed' next semester's own professors; 'many' several at once, each with a class; 'likely' one name or team after `word`, which is "Probably" or, for the past only, "Usually" (the same people every time, three times or more) and "Last taught by";
 *  'unclear' the two likeliest of several. size, short and off speak of all the people together, or of every class when no one is named or a new professor has no class yet.
 *  A name leads with its own numbers, and classes of other professors are added where one is far from them, or was the latest and is outside of them: "30 to 81, or 102 with Smith". each: several could teach it, and their numbers differ, so
 *  each has the range of their own classes, and a class of anyone else far from these is added: "10 to 26 with Romano, 73 with Sanga, or 91 with Myers".
 *  later: a term after the catalog's last, for which next semester's listing says nothing. */
export function whoIn(g, s, D, later) {
  const pool = comparable(g, s, D); if (!pool.length) return null;
  const and = (l) => (l.length > 2 ? `${l[0]} and others` : l.join(' and ')), one = (names, text = and(names)) => ({ names, text, ...sizeIn(g, names, s, D) });
  const teams = (off) => [...new Map(off.filter((o) => o.prof.length).map((o) => [[...o.prof].sort().join(), o.prof])).values()];
  const answer = (kind, people = [], more) => {
    const near = people.filter((x) => x.off.length && seasonOf(x.off[0].t) === s), l = near.length ? near : people.filter((x) => x.off.length), off = [...new Set(l.flatMap((x) => x.off))];
    const every = known(pool, D).map((x) => x.o);
    if (!off.length) { const text = enrolled(every, D), others = people.length && text ? whom(every, D) : ''; return { kind, people, size: text + others, short: text && text.replace(/ enrolled.*/, '') + others, off: every, ...more }; }
    const ns = known(off, D).map((x) => x.n), lo = Math.min(...ns), hi = Math.max(...ns), rest = every.filter((o) => !off.includes(o)), each = kind !== 'many' && people.length > 1 && new Set(people.map((x) => x.short)).size > 1, late = every.at(-1)?.t, far = known(rest, D).some((x) => isFar(x.n, lo, hi) || (x.t === late && (x.n < lo || x.n > hi)));
    if (each) { const size = people.filter((x) => x.short).map((x) => `${x.short} with ${team(x.names)}`).join(', ') + (far ? `, or ${withWhom(rest, D)}` : ''); return { kind, people, size, short: size, off, each, ...more }; }
    const text = near.length ? enrolled(off, D) : elsewhere(off, D), short = text.replace(/ enrolled.*/, '');
    return far ? { kind, people, size: `${short}, or ${withWhom(rest, D)}`, short: `${short}, or ${withWhom(rest, D)}`, off, ...more } : { kind, people, size: text, short, off, ...more };
  };
  const listed = later ? [] : pool.filter((o) => o.t === D.next);
  if (listed.length) { const l = teams(listed); return l.length > 3 ? answer('many', [], { listed: true }) : answer('listed', l.map((x) => one(x)), { listed: true }); }
  const like = { ...g, off: g.off.filter((o) => isFirst(o) === isFirst(pool[0])) }, rare = g.fc?.[s] != null && !expectedIn(g, s);
  if (taughtByMany({ off: like.off.filter((o) => seasonOf(o.t) === s) }, D)) return answer('many');
  const l = !rare && likelyTeacher(like, s, D), one_ = l && teams(pool); // the one team of this semester stays whole, whoever else taught in the other
  if (l) return answer('likely', [one_.length === 1 && l.names.every((n) => one_[0].includes(n)) ? one(one_[0]) : one(l.names, l.name)], { word: likelyWord(l) });
  const past = teams(rare ? pool.filter((o) => o.t === pool.filter((x) => x.prof.length).at(-1)?.t) : pool); if (!past.length) return answer('unclear');
  if (past.length === 1) return answer('likely', [one(past[0])], { word: !rare && new Set(pool.map((o) => o.t)).size > 2 ? 'Usually' : 'Last taught by' }); // the same people every time, three times or more
  // Several: the two likeliest, where people who only ever taught it together are one.
  const units = new Map(); for (const { name } of recentTeachers(like, s, D)) { const k = pool.filter((o) => o.prof.includes(name) && past.some((t) => t.includes(name))).map((o) => o.id).join(); if (k) units.get(k)?.push(name) ?? units.set(k, [name]); }
  const people = [...units.values()].slice(0, 2).map((x) => one(x)); return people.length > 1 ? answer('unclear', people) : answer('likely', people, { word: 'Last taught by' });
}
/** "Fall 2023": the first term of a season that we have, for "No fall class on record (since Fall 2023)". */
export const neverRan = (s, D) => { const t = D.terms.map((x) => x.code).filter((c) => seasonOf(c) === s).sort()[0]; return `No ${s} class on record${t ? ` (since ${termLabel(t)})` : ''}`; };

/** The classes that say what a later fall or spring of a course may be like: every one of the professors expected then, or of everyone who taught it the last time when nobody stands out. Without a semester, or when it never ran in it, all its classes. */
export function expectedOff(g, s, D) {
  const pool = ['fall', 'spring'].includes(s) ? comparable(g, s, D) : [], w = pool.length && whoIn(g, s, D, true); if (!w) return g.off; const names = new Set(w.people.flatMap((x) => x.names)), t = pool.at(-1).t;
  if (['unclear', 'many'].includes(w.kind)) for (const o of pool) if (o.t === t) o.prof.forEach((n) => names.add(n)); const l = g.off.filter((o) => o.prof.some((n) => names.has(n))); return l.length ? l : pool;
}
/** THE ONE ANSWER to "exam or paper?" for a course in a plan: {text, lo, hi}. text: "exam", "exam or paper", "short papers", "paper with Katz" where only the professor decides, or ''. lo, hi: how many exams that may be, 0 or 1.
 *  A listed term answers for itself, later the latest classes of the professor hoped for, or of each one expected in that semester. where: {term or season, prof, crn}. */
export function workFor(g, D, { term, season, prof, crn } = {}) {
  const real = term && D.term.has(term) ? g.off.filter((o) => o.t === term) : [], one = real.filter((o) => o.crn === crn), his = prof ? (real.length ? real : g.off).filter((o) => o.prof.includes(prof)) : [], off = one.length ? one : his.length ? his : real.length ? real : expectedOff(g, term ? seasonOf(term) : season, D), by = new Map();
  for (const o of off) { const k = his.length ? prof : o.prof.join(); if (workWords(o) !== 'None') by.set(k, by.get(k)?.t === o.t ? by.get(k) : o); } // the latest class of each
  const l = [...by.values()].map((o) => ({ o, w: workWords(o).toLowerCase() })), kinds = [...new Set(l.map((x) => x.w))]; if (!l.length) return { text: '', lo: 0, hi: 0 };
  const lo = l.every((x) => /^exam(?! or)/.test(x.w)) ? 1 : 0, hi = l.some((x) => /^exam/.test(x.w)) ? 1 : 0, paper = l.filter((x) => !/^exam/.test(x.w)), named = kinds.length === 2 && kinds.includes('exam') && paper.length > 0 && paper.length < 3 && paper.every((x) => x.o.prof.length);
  return { text: kinds.length === 1 ? kinds[0] : named ? `${paper[0].w} with ${paper.map((x) => team(x.o.prof)).join(' or ')}` : hi ? 'exam or paper' : 'paper', lo, hi };
}
/** What a term of a plan is finished with, counted as on the Schedule page (workLine in lib/exams.js): "1 exam, 2 exam or paper, 4 papers", or '' without any. A class whose professor decides is "exam or paper". A paper without a class counts too.
 *  entries: its courses. write: the numbers of the classes where the student takes the paper in the place of the exam. */
export function worksOfTerm(entries, term, D, write = []) {
  let e = 0, x = 0, p = 0; for (const y of entries) {
    const g = D.group.get(y.g), marked = ['saw', 'sp'].includes(y.tag); if (!g) { if (!y.g && (marked || y.kind === 'research')) p++; continue; }
    const w = workFor(g, D, { term, prof: y.prof, crn: y.crn }), may = !w.lo && w.hi; if (may && (marked || (write.includes(y.crn) && eitherWay(D.offering.get(`${term}-${y.crn}`) ?? {})))) p++; else { e += w.lo; x += +!!may; p += +(!!w.text && (!w.hi || / and .*paper/.test(w.text) || marked)); } }
  return [e && `${e} exam${e === 1 ? '' : 's'}`, x && `${x} exam or paper`, p && `${p} paper${p === 1 ? '' : 's'}`].filter(Boolean).join(', ');
}
