// Who taught a course in a fall or a spring, and how many enrolled: facts of the recent record (lib/record.js), each with its year. Every page takes its names and numbers from here.
import { andList, shortName, NO_WORD, seasonOf, termLabel, workWords } from './format.js';
import { eitherWay } from './exams.js';
import { byThoseHere, teachesHere } from './profhist.js';
import { missingIn } from './dates.js';
import { held, SIDES, OTHER, record, recordOf, windowOf } from './record.js';
import { sizeOf, smallGroup } from './sizes.js';

const known = (off, D) => off.map((o) => ({ o, t: o.t, n: sizeOf(o, D)?.n })).filter((x) => x.n > 0), isFirst = (o) => !!o.req?.includes('first');
// A class held for one group of students, by its own title: "Federal Courts for Federal Clerks". The catalog has no other reliable sign, and a small class alone is none.
const isSpecial = (o) => /\bfor (\w+ )?clerks\b/i.test(o.title ?? '');
/** The classes of a semester that a student choosing courses can compare, among those of its record (recordOf: a divided course has those from before): upper-level ones, or where there are none the required first-year lectures without their small groups.
 *  A class for one group of students counts only where there is no other. */
export function comparable(g, s, D) {
  const ran = recordOf(g, D).filter((o) => seasonOf(o.t) === s && held(o)), open = ran.filter((o) => !isSpecial(o)), off = open.length ? open : ran, later = off.filter((o) => !isFirst(o)), big = off.filter((o) => !smallGroup(o, D));
  return later.length ? later : big.length ? big : off;
}
/** Those of the last four falls or springs. Where it did not run in them, those of the last time it did. */
export function recent(g, s, D) { const all = comparable(g, s, D), from = windowOf(s, D)[0], l = all.filter((o) => o.t >= from); return l.length ? l : all.filter((o) => o.t === all.at(-1).t); }

/** THE ONE SIZE beside a name or a course: how many enrolled the last time we know of, and when: {n: '46', t, when: '2026'}, or null. Two classes at once are "46 and 50", more are "20 to 110". label: say the semester too, "Fall 2026". */
function latest(off, D, label) {
  const l = known(off, D), t = l.at(-1)?.t; if (!t) return null; const ns = l.filter((x) => x.t === t).map((x) => x.n).sort((a, b) => a - b);
  return { n: ns.length > 2 ? `${ns[0]} to ${ns.at(-1)}` : [...new Set(ns)].join(' and '), l: ns, t, when: label ? termLabel(t) : t.slice(0, 4) };
}
/** The latest class of these people in a semester, else their latest in the other one, which the words then name. s: 'fall', 'spring' or 'either'. */
export function sizeIn(g, names, s, D) {
  const his = (k) => comparable(g, k, D).filter((o) => o.prof.some((n) => names.includes(n))); if (s === 'either') return latest(SIDES.flatMap(his).sort((a, b) => (a.t < b.t ? -1 : 1)), D, true);
  return latest(his(s), D) ?? latest(his(OTHER[s]), D, true);
}
/** "46 enrolled in 2026", "30 enrolled in 2025 with Parrillo", "27 enrolled in 2031 when no professor was posted". with: whose class it was, when it was not that of whoever is named beside it. word: '' under a heading that says "Enrolled". */
export const sizeSaid = (x, word = ' enrolled') => (x ? `${x.n}${word} in ${x.when}${x.with ? ` ${x.with}` : ''}` : '');
/** The numbers that stand beside those who taught a course in a semester the last time: [26, 73]. Filters and orders go by what the rows show. */
export function lastSizes(g, s, D) { const w = whoIn(g, s, D); return !w ? [] : w.many || !w.people.length ? w.size?.l ?? [] : [...new Set(w.people.filter((p) => p.t === w.people[0].t).flatMap((p) => p.size?.l ?? []))]; }

const team = (l) => (l.length > 2 ? `${shortName(l[0])} and others` : andList(l.map(shortName)));
/** THE ONE ANSWER to "who teaches it in this season?": who did in the last four falls or springs, newest first and of one term the largest class first, each named once: {people: [{names, text, brief, t, size}], many, t, size}, or null when it never ran in it.
 *  Nobody is named who taught nothing here in the last four terms (teachesHere in lib/profhist.js). t: the last term each taught it. size: sizeIn() of them, or of whoever taught it the last time, whom it then names.
 *  many: several at once the last time, each with a class of their own, as in the required first-year courses. Then no name says who will teach it, and t and size speak of them all. */
export function whoIn(g, s, D) {
  const off = recent(g, s, D); if (!off.length) return null; const named = new Set(), people = [], win = windowOf(s, D), t = off.at(-1).t, all = latest(off, D) ?? latest(comparable(g, s, D), D);
  // The same count beside someone who did not teach those classes: with whoever did, and where the catalog named nobody, that is said.
  const then = all ? known(comparable(g, s, D), D).filter((x) => x.t === all.t).map((x) => x.o) : [], led = then.filter((o) => o.prof.length), teams = [...new Set(led.map((o) => team(o.prof)))], others = all && (led.length ? { ...latest(led, D), with: `with ${teams.length > 1 ? 'other professors' : teams[0]}` } : { ...all, with: 'when no professor was posted' });
  for (const o of [...off].sort((a, b) => b.t.localeCompare(a.t))) {
    const names = o.prof.filter((n) => !named.has(n) && teachesHere(n, D)); if (!names.length) continue; names.forEach((n) => named.add(n));
    const own = sizeIn(g, names, s, D), size = own ?? others;
    people.push({ names, ran: win.filter((x) => off.some((y) => y.t === x && names.every((n) => y.prof.includes(n)))).length, of: win.length, season: s, whole: record(g, D)[s].whole, text: names.length > 2 ? `${names[0]} and others` : names.join(' and '), brief: team(names), t: o.t, size });
  }
  people.sort((a, b) => b.t.localeCompare(a.t) || Math.max(0, ...(b.size?.l ?? [])) - Math.max(0, ...(a.size?.l ?? []))); // of one term the largest class first
  const twice = people.filter((p) => people.some((x) => x !== p && x.brief === p.brief)); for (const p of twice) p.brief = p.text; // two people with one surname
  return { people, many: new Set(off.filter((o) => o.t === t && o.prof.length).map((o) => o.prof[0])).size > 3, t, size: all };
}
/** The other one to name: whoever taught it in more of the last four falls than the newest did, or else the one before. Whoever taught it once, last, is not the usual one. */
export const otherOf = ([a, ...l]) => l.filter((x) => x.ran > a.ran && x.ran > 1).sort((x, y) => y.ran - x.ran)[0] ?? l[0];
/** "Macey in 3 of the last 4 falls", for the one who taught it more often than the newest. */
export const oftenSaid = (x) => `${x.brief} in ${x.ran} of the last ${x.of} ${x.season}s${x.whole ? '' : ' on record'}`;
/** One of them in a line: "Jolls in 2026, 46 enrolled", or "Klee in 2027, 30 enrolled in 2026". */
export const personSaid = ({ brief, t, size }, label) => `${brief} in ${label ? termLabel(t) : t.slice(0, 4)}${size ? `, ${size.t === t && !size.with ? `${size.n} enrolled` : sizeSaid(size)}` : ''}`;
/** The latest class in a line, for a card: "Jolls in 2026, 46 enrolled". label: with its semester. '' when it never ran in this one. */
export function lastSaid(g, s, D, label) {
  const w = whoIn(g, s, D); if (!w) return ''; if (w.many) return personSaid({ brief: 'Several professors', t: w.t, size: w.size }, label);
  return w.people.length ? w.people.filter((x) => x.t === w.people[0].t).slice(0, 2).map((x) => personSaid(x, label)).concat([otherOf(w.people)].filter((x) => x && x.ran > w.people[0].ran && x.t !== w.people[0].t).map(oftenSaid)).join('; ') : w.size ? sizeSaid(w.size) : '';
}

/** The classes that a plan for a later fall or spring goes by: all those of the professors who taught it in that semester lately. Without a semester, or when it never ran in it, all its classes. */
export function goBy(g, s, D) { const l = SIDES.includes(s) ? byThoseHere(recent(g, s, D), D) : [], names = new Set(l.flatMap((o) => o.prof)), his = recordOf(g, D).filter((o) => o.prof.some((n) => names.has(n))); return his.length ? his : l.length ? l : g.off; }
/** THE ONE ANSWER to "exam or paper?" for a course in a plan: {text, lo, hi}. text: "exam", "exam or paper", "short papers", "paper with Katz" where only the professor decides, or ''. lo, hi: how many exams that may be, 0 or 1.
 *  A listed term answers for itself, later the latest classes of the professor hoped for, or of each one who taught it in that semester lately. where: {term or season, prof, crn}. */
export function workFor(g, D, { term, season, prof, crn } = {}) {
  const real = term && D.term.has(term) ? g.off.filter((o) => o.t === term) : [], one = real.filter((o) => o.crn === crn), his = prof ? (real.length ? real : g.off).filter((o) => o.prof.includes(prof)) : [], off = one.length ? one : his.length ? his : real.length ? real : goBy(g, term ? seasonOf(term) : season, D), by = new Map();
  for (const o of off) { const k = his.length ? prof : o.prof.join(); if (!['None', NO_WORD].includes(workWords(o))) by.set(k, by.get(k)?.t === o.t ? by.get(k) : o); } // the latest class of each
  const l = [...by.values()].map((o) => ({ o, w: workWords(o).toLowerCase() })), kinds = [...new Set(l.map((x) => x.w))]; if (!l.length) return { text: off.some((o) => workWords(o) === NO_WORD) ? NO_WORD.toLowerCase() : '', lo: 0, hi: 0 };
  const lo = l.every((x) => /^exam(?! or)/.test(x.w)) ? 1 : 0, hi = l.some((x) => /^exam/.test(x.w)) ? 1 : 0, paper = l.filter((x) => !/^exam/.test(x.w)), named = kinds.length === 2 && kinds.includes('exam') && paper.length > 0 && paper.length < 3 && paper.every((x) => x.o.prof.length);
  return { text: kinds.length === 1 ? kinds[0] : named ? `${paper[0].w} with ${paper.map((x) => team(x.o.prof)).join(' or ')}` : hi ? 'exam or paper' : 'paper', lo, hi };
}
/** What a term of a plan is finished with, counted as on the Schedule page (workLine in lib/exams.js): "1 exam, 2 exam or paper, 4 papers", or '' without any. A class whose professor decides is "exam or paper". A paper without a class counts too.
 *  entries: its courses. write: the numbers of the classes where the student takes the paper in the place of the exam. */
export function worksOfTerm(entries, term, D, write = []) {
  let e = 0, x = 0, p = 0; for (const y of entries) {
    const g = D.group.get(y.g), marked = ['saw', 'sp'].includes(y.tag); if (!g) { if (!y.g && (marked || y.kind === 'research')) p++; continue; } if (term === D.next && missingIn(term) !== 'yet' && !g.off.some((o) => o.t === term)) continue; // it adds no units either (lib/planops.js)
    const w = workFor(g, D, { term, prof: y.prof, crn: y.crn }), may = !w.lo && w.hi; if (may && (marked || (write.includes(y.crn) && eitherWay(D.offering.get(`${term}-${y.crn}`) ?? {})))) p++; else { e += w.lo; x += +!!may; p += +(!!w.text && ((!w.hi && /paper(?! not)/.test(w.text)) || / and .*paper/.test(w.text) || marked)); } }
  return [e && `${e} exam${e === 1 ? '' : 's'}`, x && `${x} exam or paper`, p && `${p} paper${p === 1 ? '' : 's'}`].filter(Boolean).join(', ');
}
