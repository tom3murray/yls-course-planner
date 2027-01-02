// J.D. degree audit. Pure functions, no DOM. Rules and their sources: docs/REQUIREMENTS.md. The registrar has the final word.
import { unsure } from './waiting.js';
import { termsOf, tookIn } from './store.js';
import { addOver } from './bids.js';
import { repeatOf } from './relations.js';
import { KINDS, askedIn, asHalf, wrongFirst, asksEither, unitsOf, listingOf, offeringOf, sections, effectiveTerm, termCodes, canonical, isTransfer, isAway, partners, isFieldwork, roomOf, JOINT, creditThere, conflict, unsureIn, startOf, clinicName, setRange, notListed, canceled, LOST, filling, inTotal, notEntered } from './planops.js';
import { date, yaleDay, termLabel, seasonOf, nextTermCode, surnames } from './format.js';
import { TERM_DATES, came, firstOf, lastDay, termOver } from './dates.js';
import { RULES, degreeFor, noVerdict, useClass } from './degree.js';
import { NO_EXP, sound, wayOf } from './catches.js';
import { gradeRecord } from './grading.js';
import { goBy } from './usual.js';

const BULLETIN = 'https://catalog.yale.edu/law/academic-requirements-options/';
export const SOURCES = {
  bulletin: { label: 'YLS Bulletin, Academic Requirements and Options', url: BULLETIN },
  writing: { label: 'YLS Registrar, Writing Requirements', url: 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/forms-policies/writing-requirements' },
  courses: { label: 'YLS:Courses', url: 'https://courses.law.yale.edu/' },
  degreeAudit: { label: 'Yale Degree Audit', url: 'https://degreeaudit.yale.edu' },
};
// The two papers, one plain sentence each. Used wherever they are explained.
export const PAPERS = { get saw() { return `A graded research paper of at least ${RULES.saw} units that one professor supervises closely and approves with a grade of Pass or higher.`; }, get sp() { return `A second paper of at least ${RULES.sp} units, graded or credit/fail, that a professor accepts for this requirement.`; } };
/** What the Bulletin says of units from another law school, one plain sentence each. */
export const visitRule = () => `You must ask the dean, who ordinarily agrees only for significant personal hardship. At most ${RULES.visit} units and one year count, and neither of your two papers can be written there.`;
export { RULES } from './degree.js';
const examsEnd = (y) => { const d = TERM_DATES[y + '03']?.exams?.[1]; return d && date(d, { month: 'long', day: 'numeric', year: 'numeric' }); }; // last day of fall exams, from the official calendar
const R = RULES; // of the class of the student whose plan is being counted: audit() sees to that
// What the first term held, by the catalog of that fall. `other` is the required course that a class takes later: Torts, whichever of the two it had not taken yet, or Criminal Law. known: the catalog tells. set: its courses in words.
const cohort = (start, D) => { const f = start && firstOf(start), names = f && f.set.map((g) => D.group.get(g)?.title.replace(/ I$/, '')); return { first: R.first, after: R.afterFirst, other: f?.later ?? 'crim', known: !start || !!f, set: names?.every(Boolean) ? and([...names, ...(f.either ? ['either Criminal Law or Torts'] : [])]) + ', all' : 'All' }; };
const same_ = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const sum = (list, f = (x) => x.u) => list.reduce((n, x) => n + f(x), 0);
const un = (n) => `${n} ${n === 1 ? 'unit' : 'units'}`;
const more = (n) => `${n} more ${n === 1 ? 'unit' : 'units'}`;
const low = (t) => t[0].toLowerCase() + t.slice(1);
const and = (l) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')}, and ${l.at(-1)}`);
const nm = (x) => (x.set ? clinicName(([...x.set].find((y) => /clinic/i.test(y.title)) ?? x).title) : x.title), names = (list) => [...new Set(list.map(nm))].join(', '); // both halves of a clinic are one course
// Units that are sure to count: a course that repeats another may earn none, so it only raises the upper end of a total.
const safe = (x) => (x.rep ? 0 : x.u);

// What sort of work an entry is. An entry may say so itself with `kind`; otherwise we read its title.
export function kindOf(entry, o, title = '') {
  if (entry.kind) return entry.kind;
  if (o?.req?.includes('rg') || /reading group|^rdggrp/i.test(title)) return 'group';
  if (o) return /externship/i.test(title) && !/seminar/i.test(title) ? 'field' : 'class';
  if (/supervised reading/i.test(title)) return 'reading';
  if (/supervised research|intensive semester|independent research|supervised analytic|\bSAW\b|substantial paper/i.test(title)) return 'research';
  if (/journal|law review|moot|mock trial|trial competition/i.test(title)) return 'student';
  if (/non-?law|outside (course|the law)|graduate school|school of|\bSOM\b/i.test(title)) return 'outside';
  if (/externship|field placement/i.test(title)) return 'field';
  return 'class';
}
// ---- can this paper be written in this course? By the record of each past class: an exam, a paper, a choice, and what its description says about the two requirements.
/** One class: 'yes' a paper is required, 'pick' there is a paper if the student chooses it, 'no' an exam only, or the catalog rules this paper out, '' the catalog does not say. id: 'saw' or 'sp'. */
export const paperIn = (o, id) => { const ev = o.evc ?? o.ev ?? ''; /* by the catalog's own field: a few pages that only the description names are no such paper */ return o[id] === 0 || /short response/i.test(ev) && !o[id] ? 'no' : /^(exam and )?paper/i.test(ev) ? 'yes' : /paper option/i.test(ev) || o[id] === 1 ? 'pick' : /exam/i.test(ev) ? 'no' : ''; };
const papers = new WeakMap();
/** THE ONE ANSWER to "can I write this paper in this course?": {v, short, long}. v: 'yes', 'some' it depends on the professor or the year, 'no', or '' when the record does not say. short: a few words, '' when there is nothing to add.
 *  A listed term answers for itself. Later it goes by the last two terms of the professor hoped for, and without one by the last two of each professor who taught it in that fall or spring lately (goBy), so a paper that only Katz gives, in spring, is
 *  not offered for a fall. Without a term, or with `any`, it speaks of every professor. where: {term, prof, crn, any}. */
export function paperRecord(gid, id, D, { term, prof, crn, any } = {}) {
  const g = D.group.get(gid), none = { v: '', short: '', long: '' }; if (!g?.off?.length) return none;
  const real = D.term.has(term) ? sections(gid, term, D) : [], key = [g.id, id, real.length ? term + (crn ?? '') : any || !term ? '' : seasonOf(term), prof ?? ''].join('|'); let m = papers.get(D); if (!m || m.n !== D.offering.size) papers.set(D, (m = Object.assign(new Map(), { n: D.offering.size })));
  if (!m.has(key)) m.set(key, judge(g, id, real.filter((o) => !crn || o.crn === crn), prof, real.length > 0, !any && term && seasonOf(term), D)); return m.get(key);
}
function judge(g, id, real, prof, listed, season, D) {
  const his = (l) => (prof && l.some((o) => o.prof?.includes(prof)) ? l.filter((o) => o.prof?.includes(prof)) : l), off = his(listed ? real : prof && g.off.some((o) => o.prof.includes(prof)) ? g.off : goBy(g, season, D)), mine = !!prof && off.some((o) => o.prof?.includes(prof)), by = new Map(), PAPER = ONE_OF[id];
  for (const o of off) { const ps = o.prof ?? [], k = mine ? prof : ps.length > 2 ? `${surnames(ps.slice(0, 1))} and others` : surnames(ps); by.has(k) ? by.get(k).push(o) : by.set(k, [o]); }
  const all = [...by].map(([name, every]) => { const l = every.filter((o) => paperIn(o, id)), t = [...new Set(l.map((o) => o.t))].slice(-2), said = l.filter((o) => t.includes(o.t)).map((o) => paperIn(o, id)).filter(Boolean); return { name: mine ? surnames([prof]) : name, v: !said.length ? '' : said.every((x) => x === 'no') ? 'no' : !said.includes('no') ? (said.every((x) => x === 'pick') ? 'pick' : 'yes') : 'some', denied: l.some((o) => t.includes(o.t) && o[id] === 0), too: /^exam and paper/i.test(l.filter((o) => o.ev).sort((a, b) => b.t - a.t)[0]?.ev ?? ''), opt: l.every((o) => !t.includes(o.t) || /paper option/i.test(o.ev)), exam: l.every((o) => !t.includes(o.t) || /exam/i.test(o.ev ?? '')) }; }).filter((x) => x.v);
  if (!all.length) return { v: '', short: '', long: '' };
  const only = all.length === by.size ? ' only' : ''; // no word about a professor whose classes the catalog says nothing of
  const no = all.filter((x) => x.v === 'no'), yes = all.filter((x) => ['yes', 'pick'].includes(x.v)), names = (l) => l.map((x) => x.name).join(' or '), ok = (l) => l.length > 0 && l.length < 3 && l.every((x) => x.name);
  if (no.length === all.length) { const denied = no.every((x) => x.denied), who = mine ? ` with ${no[0].name}` : ''; return { v: 'no', short: denied ? `Not open for this paper${who}` : no.every((x) => x.exam) ? `Exam only${who}` : `No long paper${who}`, long: denied ? `The catalog says that ${PAPER} cannot be written in this class${who}.` : `${no.every((x) => x.exam) ? 'There is only an exam' : 'There is no long paper'} in this class${who}. If a professor agrees to supervise one, add it as a paper without a course.` }; }
  if (yes.length === all.length) return { v: 'yes', short: !all.every((x) => x.v === 'pick') ? '' : all.every((x) => x.opt) ? 'Exam or paper, you choose' : 'Only with the optional paper', long: '' };
  const also = g.off.some((o) => ['yes', 'pick'].includes(paperIn(o, id)) && o.prof.length && !yes.some((x) => x.name.startsWith(surnames(o.prof.slice(0, 1))))); // someone else's class had one in an earlier year, as its record shows
  const short = all.length === 1 || !yes.length ? 'A paper in some years only' : ok(yes) ? `${yes.every((x) => x.too) ? 'Exam and paper' : 'Paper'}${also ? '' : only} with ${names(yes)}${!yes.every((x) => x.too) && yes.some((x) => x.too) ? ', sometimes an exam too' : ''}` : ok(no) ? `No paper with ${names(no)}` : 'A paper with some professors only';
  return { v: 'some', short, long: `${short}. It can count for ${PAPER} only in a class that has a paper, so check again when the class is listed${mine || listed ? '' : ', or choose the professor you hope for'}.` };
}
/** Work whose grading only the student knows, so the planner asks: entry.gr is 'g' graded, 'cf' credit/fail, or missing while it is not decided. */
export const asksGrade = (e, kind = e.kind) => !e.g && ['research', 'reading', 'field'].includes(kind);
export const NOT_MARKED = 'Not marked graded or credit/fail yet';
/** A class of the catalog such as “Administrative Law: Directed Research”. The Bulletin limits research and reading that a student arranges with a professor and files with the registrar, and does not say whether a class with a number of its own is that. So its units count as those of a class, and where the degree or a limit hangs on it, the student is told to ask. */
const directed = (x) => x.kind === 'class' && /\bdirected (research|reading)\b/i.exec(x.title)?.[1].toLowerCase(), MAY_BE = 'Ask the registrar whether directed research or reading counts as supervised work';
const SIMULATION = /trial practice|pretrial|negotiating|advocacy in|crisis management/i; // enrolled like a clinic, but no clients
/** any: the course has no term yet, so `term` only stands for one: what the record says of either semester counts. */
export function resolve(entry, term, D, any) {
  const g = D.group.get(entry.g);
  const o = listingOf(entry, term, D), n = unitsOf(entry, term, D);
  const title = entry.custom || asHalf(o?.title || (g ?? D.old?.get(entry.g))?.title || 'Course', g?.id, D);
  const u = n.v, said = kindOf(entry, o, title), lang = said === 'language', kind = lang ? 'outside' : said, req = o?.req ?? []; // a language class is a course outside the Law School, with a limit of its own
  const grade = gradeRecord(entry.g, D, { term, prof: entry.prof, crn: entry.crn }); let gm = (o && grade.v ? grade.gm : o?.gm) ?? (kind === 'group' || kind === 'student' ? 3 : kind === 'outside' ? 1 : 0); // courses outside the Law School are graded
  const inten = kind === 'research' && /intensive semester/i.test(title), asks = asksGrade(entry, kind) && !inten; if (inten && !gm) gm = 1; if (asks) gm = { g: 1, cf: 3 }[entry.gr] ?? 0; else if (entry.gr === 'cf') gm = 3;
  if ((gm === 3 || grade.v === 'some') && kind === 'class' && entry.tag === 'saw' && !req.includes('first')) gm = 1; // a credit/fail course must be graded for a student who writes the SAW in it
  if ((gm === 2 || asks) && entry.tag === 'saw') gm = 1; // this paper is always graded, so there is nothing to choose
  const write = Object.fromEntries(['saw', 'sp'].map((id) => [id, entry.g && kind !== 'group' ? paperRecord(entry.g, id, D, { term, prof: entry.prof, crn: entry.crn, any }) : { v: '', short: '', long: '' }])), mark = write[entry.tag], ahead = !D.term.has(term) || term >= D.next;
  return { term, entry, g: entry.g ? canonical(entry.g, D) : null, title, o, u, hi: n.max, kind, ...(lang && { lang }),
    // mix: graded with some professors or in some years only, so its units are not sure to be graded
    open: !entry.g && kind === 'class' && !gm, // an own entry that names no listed class, so its grading is not known yet
    req, gm, ...(grade.v === 'some' && !gm ? { mix: grade.short } : kind === 'visit' ? { mix: 'Not known to be graded' } : asks && !gm && { mix: NOT_MARKED }), tag: entry.tag, settled: !!o && o.t === term && !!offeringOf(entry, term, D), intensive: inten,
    torts: req.includes('torts') || /^torts and regulation/i.test(title),
    crim: req.includes('crim') || /^criminal law and administration/i.test(title), clinic: kind === 'field' || /clinic|externship/i.test(title) || (o?.en === 'clinic' && !SIMULATION.test(title)), write, paper: ['saw', 'sp'].some((id) => ['yes', 'some'].includes(write[id].v)),
    no: mark?.v === 'no' && ahead ? entry.tag : null, may: mark?.v === 'some' && ahead, // the student marked it for a paper that cannot, or may not, be written in it
    ...(g?.yl && { year: g.yl.u ?? 2 * n.max }) }; // the units of both terms of a yearlong course
}
// ---- planned, but can one count on it? Every page that says "Planned" asks here.
/** Said of the one clinic that chooses its students months ahead (group.early). */
export const EARLY = 'Students are chosen before bidding';
/** How one gets into a course whose next class is not listed yet: what its latest class says, in the words of its own panel. '' when anyone may take it. */
export const accessOf = (g, en) => (en === 'permission' ? 'Needs the professor’s permission' : en === 'clinic' ? (g.early ? EARLY : g.how ?? 'May need an application') : '');
/** A term at another law school: who decides (Bulletin, Credit for Work Done at Another Law School). */
export const VISIT_IF = 'Counts only if the dean agrees';
/** What a planned course still depends on: {k, text} or null. k 'no': the catalog does not list it. 'section': it is not on next semester's schedule yet. 'run': it may not be offered then. 'in': a place is not free to take. text is for its card. late: a place next semester that nobody can apply for any more. */
export function dependsOn(e, term, state, D) {
  if (e?.kind === 'visit' && term >= D.next) return { k: 'in', text: VISIT_IF };
  if (!e?.g || term < D.next || (term === state.profile.start && !isTransfer(state))) return null; if (!D.group.has(e.g)) return { k: 'no', text: LOST }; // no term has it any more
  if (term === D.next && !offeringOf(e, term, D)) return sections(e.g, term, D).length ? { k: 'section', text: 'Choose a section' } : { k: 'no', text: canceled(e, term, D) ? LOST : notListed(term) };
  if (state.bids?.[term]?.status?.[e.crn] === 'wait') return { k: 'in', text: 'Waitlisted' };
  const o = listingOf(e, term, D); if (state.bids?.[term]?.status?.[e.crn] === 'in' || termOver(term)) return null; // the student has a seat, or it is too late to get one
  const began = startOf(state, e.g, term, D); if (began) { const a = began < D.next ? null : dependsOn(effectiveTerm(state, began, D).entries.find((x) => x.g && canonical(x.g, D) === canonical(e.g, D)), began, state, D); return a && { ...a, text: '', first: a.text }; } // the second term rests on the first, whose card says it
  if (term === D.next) { const w = o && wayOf(o, { D, state }); return w && w.k !== 'limited' ? { k: 'in', text: w.text, ...(['closed', 'only'].includes(w.k) && { late: true }) } : unsure(state, D).includes(o) ? { k: 'in', text: 'No confirmed seat yet' } : state.unsaid && o ? { k: 'in', text: 'This link does not say if they have a seat' } : null; } // as every other page says it
  const x = conflict(e.g, term, null, D, [], state), c = (x?.level === 'two' ? null : x) ?? unsureIn(e.g, term, D, state); if (c) return { k: 'run', text: c.short };
  const text = accessOf(D.group.get(e.g), o?.en); return text ? { k: 'in', text } : null;
}
/** A course marked for a paper, or that could be the ethics course, with too few units chosen for it: what it needs, beside the units on its card. '' when it has enough, or when other parts of the same paper make it up. */
export function tooFew(e, term, state, D) {
  const u = unitsOf(e, term, D), id = ['saw', 'sp'].includes(tagFor(e)) ? e.tag : (!e.tag || e.tag === 'pr') && e.g && u.hi >= R.pr && listingOf(e, term, D)?.req.includes('pr') ? 'pr' : ''; if (!id || u.max >= R[id]) return '';
  if (id !== 'pr' && termCodes(state, D).flatMap((t) => effectiveTerm(state, t, D).entries.filter((x) => x.tag === id || (e.g && x.g && !x.tag && D.group.get(canonical(e.g, D))?.yl && canonical(x.g, D) === canonical(e.g, D))).map((x) => unitsOf(x, t, D).v)).reduce((a, b) => a + b, 0) >= R[id]) return '';
  return `Needs ${R[id]} units to count for ${ONE_OF[id]}`;
}
const RISK = { no: 3, run: 2, in: 1 };
/** What a planned requirement rests on that is not settled: {text: "Planned, if you get in", long: which courses, for its window, named: the text names them}. {spare}: none is certain enough alone, but without any one of them there is still enough.
 *  null when enough is certain. backup: another course that could take the place of the one that counts. Each course of the list gets its own reason. */
function unsureText(i, state, D, backup) {
  if (i.status !== 'ontrack' || i.check || i.word) return null;
  const weak = (i.courses ?? []).filter((c) => c.on).map((c) => ({ c, ...dependsOn(effectiveTerm(state, c.term, D).entries[c.i], c.term, state, D) })).filter((x) => x.k), ifs = i.ask ? ['the professor agrees'] : [], all = i.have + i.planned;
  for (const x of weak) x.c.why ||= x.text;
  if (!i.ask && all - weak.reduce((n, { c }) => n + c.u, 0) >= i.need) return null;
  // Extra courses lessen the doubt. Both halves of a clinic, and both terms of a yearlong course, stand or fall together. What is not listed or closed is no extra.
  const by = new Map(), gone = (x) => x.k === 'no' || x.late; for (const x of weak) { const t = x.c.label ?? x.c.title, key = x.first ? [...by.keys()].findLast((k) => k.startsWith(t + '|')) : null, k = key ?? `${t}|${x.c.term}`, y = by.get(k) ?? { ...x, t: `${t} (${termLabel(x.c.term)})`, u: 0 }; y.u += x.c.u; by.set(k, y); }
  const l = [...by.values()], sure = all - l.reduce((n, x) => n + x.u, 0), live = l.filter((x) => !gone(x)), on = new Set(i.courses.filter((c) => c.on).map((c) => (c.label ?? c.title) + c.term)).size;
  if (!i.ask && live.length && (backup || sure + live.reduce((n, x) => n + x.u, 0) - Math.max(...live.map((x) => x.u)) >= i.need)) return { spare: true, long: backup ? `If it falls through, ${backup} counts instead.` : 'This is enough even if one of these courses falls through.' };
  // The one or two courses that make it enough, the surest first. They are named, because the others do not matter.
  const ready = live.every((x) => x.k !== 'section'), best = [...live].sort((a, b) => RISK[a.k] - RISK[b.k]), fits_ = (...x) => x.every(Boolean) && sure + x.reduce((n, y) => n + y.u, 0) >= i.need, one = best.find((x) => fits_(x)), two = !one && best.flatMap((x, k) => best.slice(k + 1).map((y) => [x, y])).find((x) => fits_(...x));
  const set = one ? [one] : two || [], say = (k, a, z) => { const l = set.filter((x) => x.k === k).map((x) => x.t); return l.length && `${a}${l.join(' and ')}${z(l.length)}`; }, names = ready && set.length > 0 && [say('run', '', (n) => (n > 1 ? ' run' : ' runs')), say('in', 'you get into ', () => '')].filter(Boolean), long = names && !i.ask ? `This ${set.every((x) => all - x.u < i.need) ? 'counts only' : 'is enough'} if ${names.join(' and ')}.` : '', as = (text) => ({ text, long });
  if (on > 1 && !i.ask && ready && sure + live.reduce((n, x) => n + x.u, 0) >= i.need) return names ? { text: `Planned, if ${names.join(' and ')}`, long, named: true } : { text: `Planned, but ${l.length} of these courses are not certain`, long: `${l.length} of these courses are not certain${sure ? `, and the others make ${un(sure)}` : ''}.` };
  const k = ['no', 'section', 'run', 'in'].find((k) => weak.some((x) => x.k === k)); if (k === 'no') return as(weak.find((x) => x.k === k).text || notListed(D.next)); if (k === 'section') return as('Choose a section');
  const late = k === 'in' ? weak.filter((x) => x.late) : []; if (late.length && i.have + i.planned - late.reduce((n, { c }) => n + c.u, 0) < i.need) { const t = late[0].text || late[0].first, others = i.courses.some((c) => c.on && (c.label ?? c.title) !== (late[0].c.label ?? late[0].c.title)); return others ? { text: `Planned, but ${late[0].c.label ?? late[0].c.title} is not certain`, long: `${t}.`, named: true } : as(t); } // the words of its card, because nobody gets in by applying now
  if (k) ifs.unshift(k === 'run' ? 'the course runs' : 'you get in'); return ifs.length ? as(`Planned, if ${ifs.join(' and ')}`) : null;
}
// Does a course itself count for a requirement? Clinic fieldwork without its seminar (`alone`) is not experiential.
const fits = (x, id) => ((x.tag === id && x.no !== id) || x.req.includes(id)) && !(id === 'exp' && x.alone);
const both = (x) => fits(x, 'pr') && fits(x, 'exp'), leadOf = (l) => l.find(both) ?? l[0]; // the half of a clinic that decides for both halves
// Which of the four one-per-course requirements each course counts for. A student's `tag` always wins. The others are placed so that the fewest
// of the two (PR, experiential) stay unmet, and then so that the fewest units are still needed. prior: {pr: already met, exp: (list) => earlier units}.
// The seminar and fieldwork of one clinic in one term (`set`) meet one requirement together, so they move together. weak(x): it is planned but not certain. Of two ways that meet as much, the one that needs the fewest such courses.
export function assign(list, next, { pr: prDone = false, exp: before = () => 0, weak = () => false } = {}) {
  const out = new Map(), free = [], give = (l, id) => { for (const x of l) out.set(x, id); };
  for (const x of list) {
    if (out.has(x) || free.some((l) => l.includes(x))) continue;
    const l = x.set ? list.filter((y) => x.set.has(y)) : [x], tag = leadOf(l).tag ?? l.find((y) => y.tag)?.tag, pr = l.some((y) => y.req.includes('pr'));
    if (tag) give(l, tag); else if (pr && l.some((y) => fits(y, 'exp'))) free.push(l); else if (pr) give(l, 'pr'); else if (l.some((y) => y.req.includes('exp'))) give(l, 'exp');
  }
  const base = (id) => [...out].filter(([x, v]) => v === id && fits(x, id)).map(([x]) => x), only = (l, id) => l.filter((x) => fits(x, id));
  const past = (x) => x.term < next, prA = base('pr'), expA = base('exp'), prOK = (l) => prDone || l.some((x) => x.u >= R.pr);
  // [unmet, units still needed, the same two counting only what is certain, no PR, the same two for finished terms only, units given up, term]: smaller is better, from the left.
  // So a course can change sides when another one is added, because that is the shorter way to finish. Whoever makes the change is told (`reopened` in components/reqs.js).
  const cost = (p, e, pick) => { const need = (l) => Math.max(0, R.exp - sum(l, safe) - before(l)), a = need(e), ok = prOK(p), sp = prOK(p.filter((x) => !weak(x))), se = need(e.filter((x) => !weak(x))), pp = prOK(p.filter(past)), pe = need(e.filter(past));
    return [+!ok + +(a > 0), (ok ? 0 : R.pr) + a, +!sp + +(se > 0), (sp ? 0 : R.pr) + se, +!ok, +!pp + +(pe > 0), (pp ? 0 : R.pr) + pe, pick ? sum(only(pick, 'exp')) : 0, +(pick?.[0].term ?? 0)]; };
  // One course of 2 units meets PR, so at most one shared course ever has to go there.
  let best = null;
  for (const pick of [null, ...free.filter((l) => only(l, 'pr').some((x) => x.u >= R.pr))]) {
    const c = cost(pick ? [...prA, ...only(pick, 'pr')] : prA, [...expA, ...free.filter((l) => l !== pick).flatMap((l) => only(l, 'exp'))], pick), d = best ? c.findIndex((v, i) => v !== best.c[i]) : -1;
    if (!best || (d >= 0 && c[d] < best.c[d])) best = { c, pick };
  }
  for (const l of free) give(l, l === best.pick ? 'pr' : 'exp');
  return out;
}
// Joins the seminar and the fieldwork of a clinic that one term holds.
function join(l, D) {
  for (const x of l) for (const c of x.o?.pair ?? []) {
    const g = D.offering.get(`${x.o.t}-${c}`)?.g, y = g && l.find((z) => z !== x && z.g === canonical(g, D)); if (!y || !/fieldwork/i.test(x.title + y.title)) continue;
    const set = new Set([...(x.set ?? [x]), ...(y.set ?? [y])]); for (const z of set) z.set = set;
  }
  return l;
}
export const termIn = (season, t) => (seasonOf(t) === season ? t : nextTermCode(t));
/** What the courses in "Want to take" are for: [[course as in resolve(), the one of ONE_OF it is used for, or undefined]]. The same rules as for courses with a term, on top of
 *  what those already meet (items: from audit). A paper counts only when the student said which requirement it is for. */
export function wantedFor(state, D, items) {
  const at = nextTermCode(D.next), room = roomOf(state, D), get = (id) => items.find((i) => i.id === id), exp = get('exp');
  const l = join(room.map((e) => ({ ...resolve(e, e.season === 'either' ? at : termIn(e.season, at), D, e.season === 'either'), alone: isFieldwork(e, at, D) && partners(e, at, D, room).length > 0 })).map((x) => (x.year ? { ...x, u: x.year, hi: x.year } : x)), D); // without a term yet, a yearlong course stands for both of its terms
  const jobs = assign(l, D.next, { pr: get('pr')?.status !== 'short', exp: () => (exp ? exp.have + exp.planned : Infinity) });
  return l.map((x) => [{ ...x, shaky: ['pr', 'exp', 'ccc'].filter((id) => x.g && x.req.includes(id) && D.group.has(x.g) && !steady(D.group.get(x.g), id)) }, jobs.get(x)]); // shaky: what it did not count for every time
}
// Is it certain that a course carries a mark such as `pr`? A later term has no listing yet, and some courses carried the mark only in some years.
/** Can a student rely on a course counting for `id` in a later term? Yes when every class of the last two terms in which it ran was designated for it. Older ones say little: YLS began to designate courses
 *  for cross-cultural competency in Spring 2024 and adds to them each year. */
export const steady = (g, id) => { const ran = [...new Set(g.off.map((o) => o.t))].sort().slice(-2); return g.off.every((o) => !ran.includes(o.t) || o.req.includes(id)); };
const certain = (x, id, D) => { if (!x.o) return false; const here = sections(x.g, x.term, D), g = D.group.get(x.g); return x.term > D.next && !here.length && g ? steady(g, id) : (x.settled ? [x.o] : here.length ? here : g?.off ?? [x.o]).every((o) => o.req.includes(id)); };

/** THE ONE ANSWER to "are its units sure, or does it repeat a course?": the earlier term, or null. A clinic, like a yearlong course, can be taken for more than one term. */
export const repeats = (o, state, D) => (/clinic|externship|fieldwork|^seminar in private law/i.test(o.title ?? '') /* the last has another subject each year (scripts/titles.mjs) */ || D.group.get(o.g)?.yl ? null : repeatOf(o, state, D));
// Listed twice in one term is a slip, so it counts once (`again`). In two terms the second may earn nothing (`rep`), so its units are not sure and the student is told to ask.
const markRepeats = (list, state, D) => { const seen = new Set(); for (const x of list) { if (!x.g || x.o?.yl || x.year || x.kind !== 'class') continue; const k = x.g + x.term, t = seen.has(k) || x.clinic ? null : repeats({ g: x.g, t: x.term, title: x.title }, state, D); if (seen.has(k)) x.again = x.term; else if (t && list.some((y) => y.term === t)) x.rep = t; seen.add(k); } };
/** Why a clinic or an externship adds no experiential units. g: it is in the catalog. */
// Work that is not a paper supervised at the Law School.
const WORDS = { 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven' };
const NO_PAPER = { /* the Bulletin names seminars and courses, research and writing under supervision, and the Intensive Semester */ language: 'Work outside the Law School cannot count', visit: 'Work at another law school cannot count', outside: 'Work outside the Law School cannot count', group: 'A reading group cannot count', reading: 'A supervised reading cannot count', student: 'Journal and competition work cannot count' };
/** What the student said a course counts for, unless the rules rule it out: a paper written outside the Law School, in a reading group or for a journal. */
export const tagFor = (e) => (e.kind === 'visit' || !e.g && ['saw', 'sp'].includes(e.tag) && NO_PAPER[kindOf(e, null, e.custom)] ? undefined : e.tag);

/** "4 of your next 5 units must be graded" in the words of a rule that little room is left for. */
export const riskText = (gap, rest) => (gap > rest ? `${more(gap)}, which is ${gap - rest} beyond your ${R.units}` : gap === rest ? (gap === 1 ? 'Your next unit must count' : `All of your next ${un(rest)} must count`) : `${gap} of your next ${un(rest)} must count`);

export const NONE_NOW = 'YLS tags no class for this now.';
const BY_UNITS = new Set(['exp', 'classroom', 'afterfirst', 'graded', 'graded2']);
// The four requirements of which one course can meet only one, as they read inside a sentence.
export const ONE_OF = { pr: 'professional responsibility', exp: 'experiential units', saw: 'Supervised Analytic Writing', sp: 'the Substantial Paper' };
// items: see docs/ARCHITECTURE.md. `courses` lists what counts, and what looks as if it should but does not:
// [{term, i, title, u, hi, on, why, to: requirements it could count for instead, tag}]. i is the place in the term's list. `check`: met, but something is left to ask the registrar.
// `step` is what to do next, in one or two plain sentences. Also `need_key`, the kind of course that would fix an unmet item, and `hi` on the unit total.
// The item writingdeadline also has `due`, the date in words, and `pen`, the next-to-last term.
// `word` replaces the status on the checklist ("May count", "Check") when a match is not certain.
// headline: {text, tone: 'ok'|'warn'} for a student near the end or with an empty past term, or null. blank: past terms with nothing in them.
// terms: `breaks` holds those of the warnings that are about a rule the term does not keep, so no verdict passes over them.
// notes: [{title, text}], rare rules that apply to this student and to no requirement.
/** The most units of supervised work that one professor may have in this term. Where no name is given, it may be the same one. */
const oneSupervisor = (l) => { const by = new Map(); let free = 0; for (const x of l) if (['research', 'reading'].includes(x.kind) && !x.intensive) { const p = [x.entry?.prof ?? x.o?.prof ?? []].flat()[0]?.trim().toLowerCase(); p ? by.set(p, (by.get(p) ?? 0) + x.u) : (free += x.u); } return free + Math.max(0, ...by.values()); };
export function audit(state, D) {
  const { off, added } = useClass(state.profile.start); setRange(R.min, R.max);
  const next = D.next, span = termsOf(state), start = state.profile.start, joint = !!state.profile.joint;
  const transfer = isTransfer(state), credit = state.profile.credit ?? {}, res = span.filter((t) => !isAway(state, t)); // res: terms in residence here
  const codes = termCodes(state, D), byTerm = new Map(codes.map((c) => [c, effectiveTerm(state, c, D).entries.map((e, i, l) => ({ ...resolve(e, c, D), i, alone: isFieldwork(e, c, D) && partners(e, c, D, l).length > 0 }))]));
  // Older classes had other first-term courses. An older version of the plan filled in today's five for everyone.
  const C = cohort(transfer ? null : start, D), firstOnes = start && !transfer ? effectiveTerm(state, start, D).entries : [], stale = !transfer && wrongFirst(start, firstOnes);
  // First-term courses are fixed, so credit them when the student has not listed them. Transfers took theirs at another school.
  const assumed = !!start && !transfer && !isAway(state, start) && (!byTerm.get(start)?.length || (stale && C.other === 'torts') || (!termOver(start) && (sum(byTerm.get(start)) < C.first || byTerm.get(start).every((x) => x.g && !x.req?.includes('first'))))); // until that term is over, the school's choice stands for it, whatever the student has added
  if (assumed) byTerm.set(start, [{ term: start, title: 'First-term required courses', u: C.first, hi: C.first, kind: 'class', req: [], gm: 3, assumed: true }]);
  // Fall 2024, and the student has not said yet which of the two it was: its units still count.
  else if (firstOnes.length && !stale && asksEither(start, firstOnes) && sum(byTerm.get(start)) + firstOf(start).u <= C.first) byTerm.get(start).push({ term: start, title: 'Criminal Law or Torts', u: firstOf(start).u, hi: firstOf(start).u, kind: 'class', req: ['first'], gm: 3 });
  const every = [...byTerm.values()].flat(); markRepeats(every, state, D);
  for (const x of every) if (x.year && ['saw', 'sp'].includes(x.tag) && x.u < R[x.tag]) for (const y of every) if (y !== x && y.year && !y.tag && y.g && canonical(y.g, D) === canonical(x.g, D)) y.tag = x.tag; // one paper over both terms: the mark on one half stands for the whole, unless that half has all the units the paper needs
  for (const l of byTerm.values()) join(l, D);
  // The site moves on only once the next list is out, so the term it still plans may be over: then its classes are taken, by the same rule as later (lib/store.js). unsaid: nobody knows the seats of a shared plan.
  const key = (e) => (e.g ? canonical(e.g, D) : `own:${e.custom}`), held = termOver(next) && !state.unsaid && new Set(tookIn(state, next, D).map(key));
  const all = every.filter((x) => !x.again), past = (x) => (x.term === next ? !!held && (!x.entry || held.has(key(x.entry))) : x.term < next && termOver(x.term)), begun = (x) => x.term < next || past(x), later = transfer ? all : start ? all.filter((x) => x.term > start) : all.filter((x) => !x.req.includes('first'));
  // Earlier credit. A transfer's comes from another school, so it adds to everything here. For anyone else it is the total so far
  // (through the term before `asOf`, when that is known), so it only adds what the listed courses do not already show.
  const early = (n, list) => { const c = Math.min(Number(n) || 0, transfer ? R.transfer : Infinity); return transfer ? c : Math.max(0, c - sum(list.filter((x) => x.term < (credit.asOf ?? next)), safe)); };
  // past: taken. begun: no longer planned, so it is taken or being taken now.
  const is_ = (x) => (past(x) ? 'Taken' : begun(x) ? 'Taking now' : 'Planned');
  const on = new Map(), rests = (x) => { if (past(x)) return null; if (!on.has(x)) on.set(x, dependsOn(x.entry, x.term, state, D)); return on.get(x); }, risk = (x) => { const d = past(x) ? null : dependsOn(x.entry, x.term, state, D); return d?.late ? 2.5 : RISK[d?.k] ?? 0; }; // what a planned course still depends on
  const jobs = assign(all, next, { pr: !!credit.pr || off.has('pr'), exp: (l) => (off.has('exp') ? Infinity : early(credit.exp, l)), weak: (x) => risk(x) > 0 }), job = (id) => all.filter((x) => jobs.get(x) === id && fits(x, id));
  const extra = {}, other1 = (l, x, id) => { const y = l.find((z) => z !== x && !x.set?.has(z) && z.title !== x.title && !begun(z) && risk(z) < 2.5 && certain(z, id, D)); return y && nm(y); }; // another planned course that could take its place
  const items = [], split = (l) => [sum(l.filter(past)), sum(l.filter((x) => !past(x)))];
  const FIX = { crim: 'crim', torts: 'torts', pr: 'pr', exp: 'exp', ccc: 'ccc', sp: 'writing' };
  const put = (id, title, need, have, planned, text, source = SOURCES.bulletin, status, fixable = true) => { const st = status ?? (have >= need ? 'done' : have + planned >= need ? 'ontrack' : 'short'); items.push({ id, title, need, have, planned, status: st, text: text.replace(/ {2,}/g, ' '), source, need_key: st === 'short' && fixable ? FIX[id] ?? null : null }); };
  const inOrder = (l) => [...l].sort((a, b) => (a.term < b.term ? -1 : a.term > b.term ? 1 : 0));
  const told = 'You marked this as done.';
  // One of several courses that could each meet a requirement: a finished one, then the surest, then the earliest. So a surer choice takes over by itself. may: it may not count
  const surest = (l, may) => (l.length < 2 ? l : l.map((x) => [x, +!past(x), past(x) ? 0 : +may(x), risk(x), +x.term]).sort(([, ...a], [, ...b]) => { const k = a.findIndex((v, n) => v !== b[n]); return k < 0 ? 0 : a[k] - b[k]; }).map(([x]) => x));
  const stays = (what) => `Stays in your plan. A surer ${what} counts instead`;
  const instead = (x, one, id) => { const why = !certain(x, id, D) && certain(one, id, D) ? (begun(x) ? 'We have no record that it counted' : 'It has counted in some years only') : risk(x) > risk(one) ? rests(x).text : ''; return why ? `${why}, so ${one.title} counts instead` : 'One course is enough'; }; // why another course has its place
  const mixed = (l) => l.map((x) => `${nm(x)} is ${low(x.mix)}, so its ${un(x.u)} may not count.`).join(' ');
  // mix: courses that are graded in some years or with some professors only. open: units whose grading is not known yet. They can close the gap, so we say how many of them must be graded.
  const goal = (id, title, need, list, what, extra = '', { source, plus = 0, open = 0, mix = [], over = false } = {}) => { const unknown = over ? 'that are not in our list' : 'without a chosen class';
    const x = sum(list.filter(past), safe), b = sum(list.filter((y) => !past(y)), safe), a = x + plus, t = a + b, gap = need - t;
    if (gap > 0 && open >= gap) { put(id, title, need, a, b, `${t} of ${need} ${what} so far. ${over ? `At least ${gap} of your ${un(open)} ${unknown} must have been graded.` : `Keep ${gap} of your ${un(open)} ${unknown} graded.`}${extra ? ' ' + extra : ''}`, source, 'ontrack'); items.at(-1).unsure = `Met only if ${gap === open ? '' : `${gap} of `}your ${un(open)} ${unknown} ${over ? (gap === 1 ? 'was' : 'were') : gap === 1 ? 'is' : 'are'} graded`; return; }
    if (gap > 0 && mix.length && open + sum(mix, safe) >= gap) { put(id, title, need, a, b, `${t} of ${need} ${what} are sure. ${mixed(mix)}${extra ? ' ' + extra : ''}`, source, 'ontrack'); items.at(-1).unsure = `Met only if ${and([...new Set(mix.map(nm))])} ${new Set(mix.map(nm)).size > 1 ? 'are' : 'is'} graded`; return; }
    put(id, title, need, a, b, `${t < need ? `${t} of ${need}` : t} ${what} ${a >= need && a === t ? 'taken' : a ? `taken or planned (${a} taken)` : over ? 'listed' : 'planned'}${t < need ? `. Add ${need - t} more.` : `, and ${need} ${need === 1 ? 'is' : 'are'} needed.`}${extra ? ' ' + extra : ''}`.replace(/ +/g, ' ').trim(), source);
    items.at(-1).step = `Add ${more(gap)}.${mix.length ? ' ' + mixed(mix) : ''}${extra ? ' ' + extra : ''}`;
  };
  const cap = (id, title, max, list, what, extra = '') => {
    const [a, b] = split(list), t = a + b;
    put(id, title, max, a, b, t > max ? `You have ${un(t)} of ${what}. Only ${max} count toward the ${R.units}, so ${un(t - max)} ${t - max === 1 ? 'does' : 'do'} not.` : `${t} of up to ${max} units of ${what} used.${extra ? ' ' + extra : ''}`, SOURCES.bulletin, t > max ? 'over' : 'info');
  };
  // Units over a cap do not count toward the 83.
  const groups = all.filter((x) => x.kind === 'group'), intensive = all.filter((x) => x.intensive), super_ = all.filter((x) => (x.kind === 'research' && !x.intensive) || x.kind === 'reading'), student = all.filter((x) => x.kind === 'student'), outside = all.filter((x) => x.kind === 'outside'), lang = outside.filter((x) => x.lang), visits = all.filter((x) => x.kind === 'visit'), there = [...new Set(visits.map((x) => x.term))], most = transfer ? 0 : R.visitTerms, extraTerms = Math.max(0, there.length - most);
  const capped = (f) => { const u = (l) => sum(l.filter(f), safe); return u(all) - (u(groups) + u(super_) - Math.min(R.research, Math.min(R.groups, u(groups)) + u(super_))) - Math.max(0, u(student) - R.student) - Math.max(0, u(outside) - Math.min(R.outside, u(outside) - u(lang) + Math.min(R.language, u(lang)))) - Math.max(0, u(visits) - R.visit) - Math.max(0, u(intensive) - R.intensive); };
  const before = early(credit.units, all), had = capped(past) + before, total = capped(() => true) + before, hi = total + sum(all, (x) => x.hi - safe(x)), rest = R.units - total;
  put('units', 'Total units', R.units, had, total - had, `${hi > total ? `${total}–${hi}` : total} of ${R.units} units taken or planned.${rest > 0 ? ` Add ${rest} more.` : ''}${assumed ? ` This counts the ${C.first} first-term units for you.` : ''}${before ? ' This counts your earlier credit.' : transfer && !credit.units ? ` Enter the units Yale accepted from your first school, at most ${R.transfer}, to complete this total.` : ''}${joint ? ` Up to ${R.outside} units from your other degree can count. Enter them in a term at your other school.` : ''}`);
  items[0].running = capped(begun) - capped(past); // of the planned units, those being taken now
  items[0].hi = hi; items[0].twice = names(all.filter((x) => x.rep)); // the courses whose units may not count
  items[0].lost = sum(all, safe) + before - total; // units over a limit: a term shows them, and the degree does not count them
  // Units from the other school of a joint degree cannot be scheduled classes. A running total that covers a term there may hold them, so they come off.
  const other_ = joint && span.some((t) => isAway(state, t) && t < (credit.asOf ?? next)) ? Math.min(before, Math.max(0, R.outside - sum(all.filter((x) => past(x) && x.title === JOINT)))) : 0; // what stands in its own term is already left out
  goal('classroom', 'Units in regular classes', R.classroom, all.filter((x) => x.kind === 'class'), 'units in regular classes', `Clinics count. Externship fieldwork, journals, and courses outside the Law School do not. The Bulletin does not say whether supervised research and reading groups count, so we leave them out.${other_ ? ` We also left out ${un(other_)} of your earlier credit, in case they come from your other degree, which cannot count here.` : before ? ' We count all of your earlier credit here.' : ''}`, { plus: before - other_ });
  if (start) {
    if (!transfer) goal('afterfirst', 'Units after the first term', C.after, later, 'units after the first term', `Of your ${R.units} units, ${C.after} must come after your first term.`, { plus: early(Math.max(0, (Number(credit.units) || 0) - C.first), later) });
    const gone = joint ? span.filter((t) => isAway(state, t)) : [], prior = transfer ? 2 : +(gone.length > 0), n = res.length + prior - extraTerms, full = (c) => past({ term: c }), took = res.filter(full).length - Math.max(0, there.filter(full).length - most) + (transfer ? 2 : +gone.some(full)); // an approved joint degree supplies one of the six terms
    const also = joint && !prior ? ' An approved joint degree can supply one of them.' : '', plan = joint && prior && !there.length ? `${res.length} at the Law School and 1 from your joint degree` : '';
    put('terms', `${WORDS[R.terms] ?? R.terms} terms in residence`, R.terms, took, n - took, transfer ? `We count two terms at your first school and ${res.length - extraTerms} at Yale. You must spend at least ${R.transferTerms} here.` : `Your plan covers ${n >= R.terms ? n : `${n} of ${R.terms}`} terms${plan && `: ${plan}`}.${plan ? (gone.length > 1 ? ' No other term away counts.' : '') : span.length > res.length ? ' Terms away do not count.' : ''}${also || (n >= R.terms ? '' : ' Check your graduation term.')}`);
    const f = byTerm.get(start), fu = sum(f);
    if (!transfer && f.length) put('first', 'First-term courses', C.first, past(f[0]) ? fu : 0, past(f[0]) ? 0 : fu, `${C.set} credit/fail.${assumed ? ` We count these ${C.first} units for you.` : fu < C.first ? ` Your plan lists ${fu} of ${C.first} units for that term.` : ''}`);
  }
  // The required course that is left after the first term. A student who started in Fall 2024 had taken one of the two, so either one later completes the pair.
  const one1 = byTerm.get(start) ?? [], had1 = (k) => !stale && one1.some((x) => x[k]), late1 = inOrder(all.filter((x) => x.term > start && (x.crim || x.torts)));
  const k1 = C.other !== 'either' ? C.other : had1('crim') ? 'torts' : had1('torts') ? 'crim' : late1.length ? (late1[0].crim ? 'crim' : 'torts') : 'either';
  const crim = C.other === 'crim' ? all.filter((x) => x.crim) : late1.filter((x) => x[k1]), cid = C.other === 'torts' ? 'torts' : 'crim', marked = cid === 'crim' && k1 !== 'torts' && credit.crim;
  const ck = marked || crim.filter(past).length ? 'done' : crim.length ? 'ontrack' : 'short', unsure1 = marked && C.other === 'either' && !had1('torts') && !late1.some((x) => x.torts);
  crim.splice(0, crim.length, ...surest(crim, () => false)); put(cid, { crim: 'Criminal Law and Administration', torts: 'Torts and Regulation', either: 'Criminal Law or Torts' }[k1], 1, +(ck === 'done'), +(ck === 'ontrack'), marked ? told + (unsure1 ? ` Students who started in ${termLabel(start)} need both Criminal Law and Torts, so check that you took both.` : '') : crim.length ? `${is_(crim[0])}: ${crim[0].title}, ${termLabel(crim[0].term)}.`
    : k1 === 'either' ? `Students who started in ${termLabel(start)} took either Criminal Law or Torts in the first term. Add the one you did not take, in any later term.` : k1 === 'torts' ? `${C.other === 'either' ? 'You' : 'Your class'} took Criminal Law in the first term. Take Torts and Regulation in any later term.` : C.known ? 'Not in your plan yet. Take it in any term after your first.' : 'Not in your plan yet. If you took it in your first term, add it there.', SOURCES.bulletin, ck);
  Object.assign(items.at(-1), k1 !== 'crim' && { fit: k1, ...(ck === 'short' && { need_key: 'torts' }) }, k1 === 'crim' && { name: 'Criminal Law' });
  const prAll = job('pr').filter((x) => x.u >= R.pr), okPr = (x) => certain(x, 'pr', D), pr = surest(prAll, (x) => !okPr(x))[0], prS = credit.pr ? 'done' : pr ? (past(pr) ? 'done' : 'ontrack') : 'short', maybe = !credit.pr && !!pr && !okPr(pr);
  // Why a match is only possible, and what settles it.
  const doubt = (x, id) => (!x.req.includes(id) ? ` YLS:Courses does not list it for this, so ask the registrar.` : sections(x.g, x.term, D).length ? ' Only some of its sections count, so choose one that does.' : begun(x) ? ` We have no record of it in ${termLabel(x.term)}, and it has counted in some years only.` : ` It has counted in some years only, so check again when ${termLabel(x.term)} is listed.`);
  put('pr', 'Professional responsibility', R.pr, prS === 'done' ? pr?.u ?? R.pr : 0, prS === 'ontrack' ? pr.u : 0, credit.pr ? told : pr ? `${is_(pr)}: ${nm(pr)}, ${termLabel(pr.term)}.${maybe ? doubt(pr, 'pr') : ''}${pr.req.includes('exp') ? ` ${pr.set ? 'The clinic (seminar and fieldwork together)' : 'It'} could count as experiential instead, but not as both.` : ''}` : 'Add one legal ethics course of at least ' + R.pr + ' units. Check separately that it meets your state bar’s rules.', SOURCES.bulletin, prS);
  if (pr) extra.pr = () => other1(prAll, pr, 'pr');
  if (maybe) items.at(-1).word = prS === 'done' ? 'Check' : 'May count';
  const expPlus = early(credit.exp, job('exp'));
  goal('exp', 'Experiential units', R.exp, job('exp'), 'experiential units', job('exp').length || expPlus ? '' : pr?.req.includes('exp') ? `${nm(pr)} counts for professional responsibility instead, because one course can meet only one of the two.` : 'These are courses where you practice legal work: clinics, simulations, and field placements.', { plus: expPlus });
  { const i = items.at(-1), l = job('exp').filter((x) => !x.rep), done = i.status === 'done', ok = (x) => certain(x, 'exp', D), odd = l.find((x) => !ok(x) && (!done || past(x))); // what the student marked and the catalog does not list is their word, as for professional responsibility
    if (odd && ['done', 'ontrack'].includes(i.status) && expPlus + sum(l.filter((x) => ok(x) && (!done || past(x)))) < R.exp) Object.assign(i, { word: done ? 'Check' : 'May count', odd: { title: odd.title, term: odd.term }, text: `${i.text} ${nm(odd)}:${doubt(odd, 'exp')}` }); }
  let clinicLate = () => false;
  if (!start || start >= '202303') {
    // Orientation is the first experience. The second comes from a course, a clinic, or an approved program, and by the first clinic or placement if there is one.
    // A clinic that is sure to be designated is itself the second experience. Whoever gets in has it, and whoever does not has no first clinic yet, so it sets no date for another course. `clinic` is the first one that does set it.
    const gives = (x) => [...(x.set ?? [x])].some((y) => y.req.includes('ccc') && certain(y, 'ccc', D)), clinics = inOrder(all.filter((x) => x.clinic)), clinic = clinics.find((x, i) => !gives(x) && !clinics.slice(0, i).some((y) => begun(y) && gives(y)));
    clinicLate = (x) => !!clinic && x.term > clinic.term; const cccAll = inOrder(all.filter((x) => x.req.includes('ccc'))), ccc = surest(cccAll.filter((x) => !clinicLate(x)), (x) => !certain(x, 'ccc', D))[0] ?? cccAll[0], late = !!ccc && clinicLate(ccc), gone = !!clinic && begun(clinic), at = (x) => `${nm(x)}, ${termLabel(x.term)}`;
    const s = credit.ccc || (ccc && past(ccc) && (!late || gone)) ? 'done' : ccc && (!late || gone) ? 'ontrack' : 'short', check = !credit.ccc && late && gone, possible = s === 'ontrack' && !check && !certain(ccc, 'ccc', D), what = 'You need a second experience on bias, racism, and working across cultures. Orientation is the first.';
    const lost = !credit.ccc && gone && (late || !ccc) && [...new Set(all.filter((x) => x.term <= clinic.term && x.i != null).flatMap((x) => { const { entries } = effectiveTerm(state, x.term, D); return partners(entries[x.i], x.term, D, entries); }).filter((o) => o.req.includes('ccc')).map((o) => o.title))][0]; // the other half of a clinic that may simply not be entered
    const ask = lost ? `${lost} counts for it, so add it if you took it.` : 'If that clinic or an approved program counted, mark it as done. Otherwise ask the registrar.';
    put('ccc', 'Cross-cultural competency', 2, s === 'done' ? 2 : 1, s === 'ontrack' ? 1 : 0, (credit.ccc ? told : check ? `Your second experience (${at(ccc)}) comes after your first clinic or placement (${at(clinic)}), and the rule asks for it before or during that one. ${ask}`
      : late ? `Your second experience (${at(ccc)}) comes too late. It is due by ${termLabel(clinic.term)}, with your first clinic or placement (${nm(clinic)}). Move it, add another one by then, or take the clinic later.`
        : ccc ? `Orientation is the first of two experiences. The second is ${at(ccc)}.${possible ? doubt(ccc, 'ccc') : ccc.g ? ' The catalog marks it for this requirement.' : ''}`
          : gone ? `${what} It comes before or during a first clinic or placement, and yours ${past(clinic) ? 'was' : 'is'} ${at(clinic)}. ${ask}` : `${what} Add a course that counts${clinic ? ` by ${termLabel(clinic.term)}, when you take your first clinic or placement (${nm(clinic)})` : ''}, or mark it as done if you attended an approved program.`), SOURCES.bulletin, s);
    if (ccc) extra.ccc = () => other1(cccAll.filter((x) => !clinicLate(x)), ccc, 'ccc');
    Object.assign(items.at(-1), { ...(check && { check }), ...(possible && { word: 'May count' }), ...(clinic && !gone && { by: clinic.term, byTitle: clinic.title }), ...(s === 'short' && gone && { missed: true }), sure: s === 'done' || (s === 'ontrack' && !possible && !risk(ccc)), uses: ccc }); // missed: nothing that is still ahead can meet it
  }
  // Writing. Only the student knows which paper is for which requirement, so nothing is assumed.
  const finish = (l, need, one) => { if (one && l.includes(one)) return l.map((x) => x.term).sort().at(-1); /* one paper is finished with its last part */ let n = 0; for (const x of [...l].sort((a, b) => (a.term < b.term ? -1 : 1))) if ((n += x.u) >= need) return x.term; return null; };
  const sawAll = inOrder(job('saw')), sawOK = sawAll.filter((x) => x.gm !== 3 && !NO_PAPER[x.kind]), spAll = job('sp').filter((x) => !NO_PAPER[x.kind]), sp1 = surest(spAll.filter((x) => x.u >= R.sp), (x) => x.may)[0], same = (a, b) => a === b || (a.g ? a.g === b.g && !!D.group.get(a.g)?.yl : !b.g && !!a.entry?.custom && a.entry.custom === b.entry?.custom && a.kind === b.kind && a.term !== b.term), /* one paper over both terms of a yearlong course, or of research that the student continues */ sp = sp1 ? spAll.filter((x) => same(x, sp1)) : spAll, notSp = job('sp').filter((x) => NO_PAPER[x.kind]);
  // Only one SAW is allowed. A marked course that is big enough on its own is the one; smaller ones may be parts of one paper.
  const one = surest(sawOK.filter((x) => x.u >= R.saw), (x) => x.may)[0], saw = credit.saw ? [] : one ? sawOK.filter((x) => same(x, one)) : sawOK, extraSaw = sawOK.filter((x) => !saw.includes(x));
  const papers = [...new Map(all.filter((x) => x.paper && !jobs.get(x) && x.kind === 'class' && !x.req.includes('first')).map((x) => [x.title, x])).values()], hint = papers.length ? ` You have ${papers.length === 1 ? 'a paper course that' : `${papers.length} paper courses that`} may qualify: ${names(papers.slice(0, 3))}. Ask the professor, then open it in your plan and set “Counts for”.` : '';
  const mark = ' Once a professor agrees, open the paper in your plan and set “Counts for”.';
  const write = (id, title, need, l, what, note, source) => {
    if (credit[id]) return put(id, title, need, need, 0, `${told}${id === 'saw' && extraSaw.length ? ` Only one is allowed, so ${names(extraSaw)} cannot be another.` : ''}`, source);
    const [x, y] = split(l), a = Math.min(x, need), b = Math.min(y, need - a), t = a + b;
    put(id, title, need, a, b, t >= need ? a >= need ? `Taken: ${names(l)}. ${note} Confirm that it was certified${id === 'saw' ? ' with a grade of Pass or higher' : ', with a Pass or higher if it was graded'}.` : `${l.every(begun) ? 'Taking now' : 'Planned'}: ${names(l)}. ${note} It counts only if the professor agrees, so ask before you rely on it. It must be certified${id === 'saw' ? ' with a grade of Pass or higher' : ', with a Pass or higher if it is graded'}.` : t ? `${t} of ${need} units marked. Add ${need - t} more. ${note}` : `Nothing marked yet. ${what}${note}`, source);
    const sure = sum(l.filter((x) => !x.may)), maybe = l.filter((x) => x.may), lost = all.filter((x) => x.no === id); // a course whose professor may give only an exam
    if (t >= need && a < need && sure < need && maybe.length) { items.at(-1).word = 'May count'; items.at(-1).text = `Planned: ${names(l)}. ${maybe[0].write[id].long} It also counts only if the professor agrees.`; }
    if (lost.length) items.at(-1).text = `${names(lost)} does not count. ${lost[0].write[id].long} ${items.at(-1).text}`;
    if (!t) items.at(-1).step = `${what}${note}`;
    if (t >= need && a < need) items.at(-1).ask = true; // planned, but it counts only if the professor agrees
  };
  const parts = (l) => (new Set(l.map((x) => x.title)).size > 1 ? ' You marked more than one course, which works only if they are parts of the same paper.' : '');
  const twin = extraSaw.filter((x) => !x.may || saw[0]?.may); // as sure as the one that counts, so the student should know
  write('saw', 'Supervised Analytic Writing', R.saw, saw, `${PAPERS.saw} A course with a paper does not meet this by itself: a professor must agree to supervise and approve yours.${mark}`, `${twin.length ? ` Only one paper counts, so ${names(twin)} does not count here.` : ''}${sawAll.length > sawOK.length ? ' Work that is ungraded, outside the Law School or at another one cannot count.' : ''}${parts(saw)}`, SOURCES.writing);
  const could = papers.filter((x) => !past(x) && ['saw', 'sp'].some((id) => x.write[id].v === 'yes')).length;
  write('sp', 'Substantial Paper', R.sp, sp, `${PAPERS.sp}${hint || mark}`, `${notSp.length ? ` ${names(notSp)} cannot count, because reading groups, supervised readings, journals, competitions, and work outside the Law School do not.` : ''}${parts(sp)}`, SOURCES.writing);
  const pen = start ? (joint ? res[3] : res.at(-2)) : null;
  if (pen) {
    const y = +pen.slice(0, 4), fall_ = seasonOf(pen) === 'fall', said = !fall_ || !!came.certify[pen], dueDay = came.certify[pen] ?? `${y}-08-01`, passed = (fall_ ? dueDay : lastDay(`${y - 1}03`)) < yaleDay(), due = fall_ ? (said ? '' : 'about ') + date(dueDay, { month: 'long', day: 'numeric', year: 'numeric' }) : examsEnd(y - 1) ?? `the last day of Fall ${y - 1} exams`;
    // A date moves only when what moves it is sure: the other paper is free of this one only once a paper in time is in a class that surely runs, that one can enter, and that has a paper. What every paper still needs is a professor who agrees.
    const firm = (x) => !x.may && !risk(x), by = (ok) => ({ saw: credit.saw ? '0' : finish(saw.filter(ok), R.saw, one), sp: credit.sp ? '0' : finish(sp.filter(ok), R.sp, sp1) }), ends = by(() => true), firms = by(firm), low = (e) => Object.values(e).filter((t) => t && t !== '0').sort()[0], end = low(ends), sure = credit.saw || credit.sp || (low(firms) ?? '9') < pen;
    const s = credit.saw || credit.sp ? 'done' : end && end < pen ? (past({ term: end }) ? 'done' : 'ontrack') : 'short', lead = end && (ends.saw === end ? saw : sp).findLast((x) => x.term === end); // lead: the course whose paper is finished first
    put('writingdeadline', 'First writing requirement on time', 1, +(s === 'done'), +(s === 'ontrack'), credit.saw || credit.sp ? told : `Finish one of the two papers, with a final grade, by ${due}${s === 'done' || passed ? '' : `, or you cannot register for ${termLabel(pen)}, your ${joint ? 'fourth term here' : 'next-to-last term'}`}.${s === 'short' ? (end ? ` Your plan finishes the first in ${termLabel(end)}, which is too late.` : '') : ` Your plan finishes one in ${termLabel(end)}${s === 'ontrack' && !sure ? `, but it is not certain that ${lead.title} can be it` : ''}.`}${said || s === 'done' || passed || credit.saw || credit.sp ? '' : ` August 1 is the usual day. Yale’s calendar has not given one for ${y}, so check with the registrar.`}`, SOURCES.writing, s);
    if (s === 'ontrack' && !sure) items.at(-1).word = 'May count';
    Object.assign(items.at(-1), { due, passed, pen, end, could, sure: s === 'done' || (s === 'ontrack' && !!sure), ...(lead && { lead: { title: lead.title, term: lead.term, i: lead.i } }), ...(s === 'ontrack' && { ask: true }), ends: firms });
    const mine = s === 'ontrack' && items.find((i) => ['saw', 'sp'].includes(i.id) && i.status === 'ontrack' && ends[i.id] === end); if (mine) mine.text += ` Its final grade must be in by ${due}, or you cannot register for ${termLabel(pen)}.`; // pen: the term one may not register for until the first paper is done. ends: when each paper is finished, by what is sure
  }
  const least = (x) => (x.intensive && x.u > R.intensiveGraded ? { ...x, u: R.intensiveGraded, hi: R.intensiveGraded } : x), graded = later.filter((x) => x.gm === 1 || x.gm === 2).map(least), opt = sum(graded.filter((x) => x.gm === 2));
  // Units over a limit are no units of the degree, so they are no graded ones of it either.
  const isG = (x) => later.includes(x) && (x.gm === 1 || x.gm === 2), beyond = (f) => sum(all.filter(f), safe) - capped(f), overOf = (f, n) => { const x = n > 0 && all.find((y) => isG(y) && f(y)); return x ? [{ term: x.term, u: -n, hi: -n, gm: 1 }] : []; }, overHad = beyond((x) => isG(x) && past(x)), overG = [...overOf(past, overHad), ...overOf((x) => !past(x), beyond(isG) - overHad)];
  const openU = (l) => sum(l.filter((x) => x.open)), mixIn = (l) => l.filter((x) => x.mix);
  goal('graded', transfer ? 'Graded units' : 'Graded units after the first term', R.graded, [...graded, ...overG], 'graded units', transfer && !credit.graded ? 'Ask the registrar how many graded units carry over from your first school.' : `${transfer ? '' : `Of the units after your first term, ${R.graded} must be graded, not credit/fail.`}${opt ? ` ${un(opt)} may be taken graded or credit/fail. We count them as graded.` : ''}`.trim(), { plus: early(credit.graded, graded), open: openU(later), mix: mixIn(later) });
  // How many more units may be credit/fail: of the units the rule looks at, with those still to come, all but 51. Units without a chosen class are still free, and what may turn out credit/fail is counted as such. Nobody can say while earlier units are entered without their graded part.
  { const i = items.at(-1), a = items.find((x) => x.id === (transfer ? 'units' : 'afterfirst')); if (a && (!credit.units || credit.graded) && (!transfer || credit.units)) { const all_ = a.have + a.planned - (transfer ? 0 : beyond((x) => later.includes(x))), of = all_ + Math.max(0, rest), blank_ = openU(later), cf = all_ - i.have - i.planned - blank_; Object.assign(i, { of, cf, blank: blank_, old: openU(later.filter(begun)), opt, optIn: [...new Set(graded.filter((x) => x.gm === 2).map(nm))], second: !transfer && res[1] >= next, pick: later.filter((x) => !begun(x) && / with /.test(x.mix ?? '')).map((x) => ({ name: nm(x), u: x.u, as: low(x.mix) })), guess: [...new Set(later.filter((x) => !x.g && x.kind === 'visit').map(nm))], unmarked: [...new Set(later.filter((x) => x.mix === NOT_MARKED).map(nm))], free: of - R.graded - cf }); if (i.status === 'ontrack' && blank_ && /without a chosen class|not in our list/.test(i.unsure)) { i.unsure = `Met if no more than ${un(i.free)} ${i.free === 1 ? 'is' : 'are'} credit/fail`; i.text = `${i.have + i.planned} graded units so far, and ${i.need} are needed. ${i.unsure}.`; } } else if (a) i.unknown = true; }
  const second = start && !transfer ? res[1] : null, g2 = second ? graded.filter((x) => x.term === second) : [];
  const gone2 = second < next || (!!second && termOver(second)), covered = (c) => inTotal(state, c, D); // that term is inside the student's running total, so its own list may be partial
  if (second && !(covered(second) && !byTerm.get(second)?.length)) goal('graded2', 'Graded units in the second term', R.graded2, g2, `graded units for ${termLabel(second)}`, '', { open: openU(byTerm.get(second) ?? []), mix: mixIn(byTerm.get(second) ?? []), over: gone2 }); if (items.at(-1).id === 'graded2') Object.assign(items.at(-1), { ...(items.at(-1).unsure && byTerm.get(second).some((x) => x.mix === NOT_MARKED) && { ifGraded: true }), term: second, over: gone2, name: `Graded units in ${termLabel(second)}` }); // over: only what was taken then can count
  if (gone2 && items.at(-1).id === 'graded2') items.at(-1).step = `You listed ${sum(g2)} graded units for ${termLabel(second)}, and the rule is ${R.graded2}. Add any course that is missing.`;
  const rr = [...groups, ...super_];
  cap('research', 'Supervised research and reading', R.research, rr, 'supervised research, supervised reading, and reading groups', `At most ${R.researchTerm} of research and reading in one term.`);
  cap('groups', 'Reading groups', R.groups, groups, 'reading groups', `They also use up the ${R.research} units for research and reading.`);
  cap('student', 'Ungraded student-directed work', R.student, student, 'ungraded student-directed programs, such as journals and moot court');
  cap('outside', 'Courses outside the Law School', R.outside, outside, 'courses outside the Law School', `${joint ? `With ${R.outside} units of joint-degree credit, no other outside courses count. ` : ''}No more than ${R.language} of the ${R.outside} may be foreign language study.`);
  { const du = sum(all.filter(directed), safe), used = Math.min(R.groups, sum(groups, safe)) + sum(super_, safe), lost = Math.max(0, used + du - R.research) - Math.max(0, used - R.research), r = items.find((i) => i.id === 'research'), c = items.find((i) => i.id === 'classroom');
    if (lost && r.status === 'info') Object.assign(r, { unsure: `${lost} over if directed research counts too`, text: `${r.text} ${MAY_BE}: then ${un(lost)} would be over the limit.`, ...(total >= R.units && total - lost < R.units && { check: true }) });
    if (du && c.have + c.planned >= c.need && c.have + c.planned - du < c.need) Object.assign(c, { unsure: 'Met only if directed research counts here', text: `${c.text} ${MAY_BE}: then it would not count here.`, check: true }); }
  if (lang.length) cap('language', 'Foreign language study', R.language, lang, 'foreign language study');
  if (visits.length) cap('visit', 'Units from another law school', R.visit, visits, 'work at another law school', visitRule());

  // Which courses count for what, and why the others do not.
  const twice = every.filter((x) => x.again), lateOnes = twice.filter((x) => later.some((y) => y.term === x.term) || x.term > (start ?? ''));
  const cccOn = items.find((i) => i.id === 'ccc' && i.status !== 'short')?.uses, twofold = (id, x) => { const k = id === 'ccc' ? jobs.get(x) : x === cccOn && !credit.ccc && 'ccc'; return k && fits(x, k) ? `Also counts for ${k === 'ccc' ? 'cross-cultural competency' : ONE_OF[k]}. One course may meet both` : ''; }; // the one overlap that the rules allow
  const row = (id, x, why = '') => { const now = jobs.get(x), can = [x.req.includes('pr') && x.u >= R.pr && 'pr', x.req.includes('exp') && !x.alone && 'exp'].filter(Boolean);
    const whole = x.set && ['pr', 'ccc'].includes(id) ? [...x.set] : [x]; return { term: x.term, i: x.i, title: x.title, ...(x.set && { label: nm(x), both: whole.length > 1 }), u: BY_UNITS.has(id) ? safe(x) : sum(whole), hi: sum(whole, (y) => y.hi), on: !why, why: why || (x.tag === id && ['pr', 'exp'].includes(id) && !x.req.includes(id) ? 'You chose this. YLS:Courses does not list it for this.' : x.may && x.tag === id ? x.write[id].short : x.rep ? `Repeats ${termLabel(x.rep)}. Ask the registrar whether its units count` : ['pr', 'exp', 'ccc'].includes(id) ? twofold(id, x) : ''), tag: x.tag, to: x.i == null || x.again || !ONE_OF[id] || (x.set && x !== leadOf([...x.set])) ? [] : !why ? can.filter((k) => k !== id) : now !== id && can.includes(id) ? [id] : [] }; };
  const again = () => 'Listed twice, so it counts once', other = (x) => (fits(x, jobs.get(x)) ? `Counts for ${ONE_OF[jobs.get(x)]} instead` : `Its other half counts for ${ONE_OF[jobs.get(x)]}, and a clinic meets one requirement a term`);
  const show = (id, on, off = [], rep = () => false) => { const it = items.find((i) => i.id === id); if (it) it.courses = [...inOrder(on).map((x) => row(id, x)), ...inOrder(off.map(([x]) => x)).map((x) => row(id, x, off.find(([y]) => y === x)[1])), ...twice.filter(rep).map((x) => row(id, x, again(x)))]; };
  const is = (k) => (x) => x.req.includes(k), cccOf = items.find((i) => i.id === 'ccc');
  show(cid, marked ? [] : crim.slice(0, 1), [], (x) => k1 !== 'either' && x[k1]);
  show('pr', pr && !credit.pr ? [pr] : [], all.filter((x) => (is('pr')(x) || x.tag === 'pr') && (x !== pr || credit.pr)).map((x) => [x, x.u < R.pr ? (x.hi >= R.pr ? `Choose at least ${R.pr} units for it to count` : `Only ${un(x.u)}, and this needs ${R.pr}`) : jobs.get(x) !== 'pr' ? other(x) : credit.pr ? 'You marked this as done' : instead(x, pr, 'pr')]), is('pr'));
  const unlisted = (x) => x.clinic && !x.tag && !x.req.includes('exp') && !x.o?.unk?.includes('exp') && !x.req.some((r) => r.startsWith('x-')) && ![...(x.set ?? [])].some(is('exp')); // a student expects every clinic to count
  show('exp', job('exp'), all.filter((x) => unlisted(x) || ((is('exp')(x) || x.tag === 'exp') && (x.alone || jobs.get(x) !== 'exp'))).map((x) => [x, unlisted(x) ? (x.g ? NO_EXP + ', by the catalog' : 'Open it in your plan and set “Counts for”') : x.alone ? 'Clinic fieldwork counts only with its seminar in the same term' : other(x)]), is('exp'));
  if (cccOf) { const u = cccOf.uses; delete cccOf.uses; show('ccc', u && !credit.ccc && (cccOf.status !== 'short') ? [u] : [], u && cccOf.status === 'short' ? [[u, 'After your first clinic or placement']] : u && !credit.ccc ? all.filter((x) => x !== u && x.req.includes('ccc') && !u.set?.has(x)).map((x) => [x, clinicLate(x) ? 'After your first clinic or placement' : instead(x, u, 'ccc')]) : []); }
  const cannot = (id) => all.filter((x) => x.no === id).map((x) => [x, x.write[id].short]);
  show('saw', saw, [...cannot('saw'), ...sawAll.filter((x) => !saw.includes(x)).map((x) => [x, ['outside', 'visit'].includes(x.kind) ? NO_PAPER[x.kind] : x.gm === 3 ? 'Ungraded work cannot count' : credit.saw ? 'You marked this as done, and only one counts' : x.may && !saw[0]?.may ? stays('paper') : 'Only one can count'])]);
  show('sp', credit.sp ? [] : sp, [...cannot('sp'), ...job('sp').filter((x) => credit.sp || !sp.includes(x)).map((x) => [x, credit.sp ? 'You marked this as done' : NO_PAPER[x.kind] ?? (x.may && !sp[0].may ? stays('paper') : 'One paper is enough')])]);
  const ungraded = (l) => l.filter((x) => !(x.gm === 1 || x.gm === 2)).map((x) => [x, x.open ? (begun(x) ? 'Not in our list, so we do not know whether it was graded' : 'Not known until you choose a class') : x.gm === 3 ? 'Credit/fail' : x.mix ? `${x.mix}, so it may not count` : 'We do not know how it is graded, so we count it as credit/fail']);
  show('graded', graded, ungraded(later), (x) => lateOnes.includes(x)); if (second) show('graded2', g2, ungraded(later.filter((x) => x.term === second)), (x) => x.term === second);
  show('classroom', all.filter((x) => x.kind === 'class'), all.filter((x) => x.kind !== 'class').map((x) => [x, ['research', 'reading', 'group'].includes(x.kind) ? 'The Bulletin does not say whether this counts, so we leave it out' : `${KINDS[x.kind]} does not count here`]), () => true); show('afterfirst', later, [], (x) => lateOnes.includes(x));
  show('research', rr); show('groups', groups); show('student', student); show('outside', outside); if (lang.length) show('language', lang); if (visits.length) show('visit', visits);
  // Near enough to be missed: of the units still to come, all but one or two must count for it. Nobody else has to think about these two rules.
  for (const [id, open] of [['graded', openU(later) + sum(mixIn(later))], ['classroom', 0]]) { const i = items.find((x) => x.id === id), gap = i.need - i.have - i.planned - open; const known = id === 'graded' ? !(credit.units || transfer) || credit.graded : !transfer || credit.units; /* earlier credit that was entered without its graded part says nothing */ if (known && start && gap > 0 && rest > 0 && rest - gap < 3) Object.assign(i, { risk: rest - gap, step: `${riskText(gap, rest)}. ${i.step}` }); }

  // What a class does not have to do leaves the list, and what is new for it joins (lib/degree.js). A new one that names its courses is counted by their titles; any other is told in the notes.
  for (const x of added.filter((y) => y.titles)) {
    const l = inOrder(all.filter((y) => x.titles.some((t) => same_(t, y.title)))), of = (y) => (x.by === 'units' ? safe(y) : 1), a = sum(l.filter(past), of), b = sum(l.filter((y) => !past(y)), of), what = x.by === 'units' ? 'units' : x.need === 1 ? 'course' : 'courses';
    put(x.id, x.title, x.need, a, b, `${x.text} ${l.length ? `${a >= x.need ? 'Taken' : 'In your plan'}: ${names(l)}.` : 'Not in your plan yet.'}`, { label: 'YLS', url: x.source }); Object.assign(items.at(-1), { what, titles: x.titles, added: true }); show(x.id, l);
  }
  for (let i = items.length - 1; i >= 0; i--) if (off.has(items[i].id) || ((off.has('saw') || off.has('sp')) && items[i].id === 'writingdeadline')) items.splice(i, 1);

  const terms = codes.map((code) => {
    const l = byTerm.get(code), lo = sum(l), hi = sum(l, (x) => x.hi), w = [], breaks = [], no = (t) => { w.push(t); breaks.push(t); }, k = (...ks) => sum(l.filter((x) => ks.includes(x.kind) && !x.intensive));
    if (isAway(state, code)) return { code, lo: 0, hi: 0, away: true, warnings: state.plan[code]?.length > creditThere(state, code).length ? [`You marked ${termLabel(code)} as a term away, so the courses in it do not count.`] : w };
    for (const x of l) if (x.again) w.push(`${x.title} is listed twice. It counts once.`); else if (x.rep) w.push(`You already have ${x.title} in ${termLabel(x.rep)}. Its units may not count, so ask the registrar.`);
    for (const x of l) if (twin.includes(x)) w.push(`Only one Supervised Analytic Writing paper counts${saw[0] ? `, the one in ${termLabel(saw[0].term)}` : ''}. ${x.title === 'Supervised Analytic Writing' ? 'The other one' : x.title} still earns its units.`);
    if (!l.length) { if (code < next && !covered(code)) w.push(`No courses entered for ${termLabel(code)}, so its units are missing from your totals.`); return { code, lo, hi, warnings: w }; }
    if (code === start && !transfer) { if (lo !== C.first) w.push(`The first term is normally ${C.first} units. You have ${lo} listed.`); return { code, lo, hi, warnings: w }; }
    if (hi < R.min && !covered(code)) w.push(`${un(hi)} is under the ${R.min}-unit minimum. Add ${R.min - hi} more.`);
    if (lo > R.max) no(`${un(lo)} is over the ${R.max}-unit maximum. Drop ${lo - R.max}, or ask the registrar.`);
    const asked = (what, max) => { const u = k(...what), more_ = sum(l.filter((x) => what.includes(directed(x)))); if (u && u <= max && more_ && u + more_ > max) no(`${MAY_BE}. With it you have ${un(u + more_)}, and ${max} of supervised ${what.join(' and ')} are allowed in a term.`); };
    if (k('research', 'reading') > R.researchTerm) no(`At most ${R.researchTerm} units of supervised research and reading are allowed in a term.${l.some((x) => x.kind === 'research' && !x.intensive && x.u > R.researchTerm) ? ' If this is an approved Intensive Semester, put “Intensive Semester” in its title.' : ''}`);
    else if (oneSupervisor(l) > R.oneProf && code >= next) no(`More than ${R.oneProf} units of supervised research and reading with one professor in a term needs the registrar’s permission.`);
    const isrp = sum(l.filter((x) => x.intensive)), nth = res.indexOf(code) + (transfer ? 3 : 1); // which term of law school this is
    if (isrp && (nth < 4 || nth > 5 || code === res.at(-1))) no('An Intensive Semester can be taken only in the fourth or fifth term, and never in the last.');
    if (isrp > R.intensive) no(`An Intensive Semester earns at most ${R.intensive} units.`);
    if (isrp && intensive.some((x) => x.term < code)) no('Only one Intensive Semester is allowed.');
    if (k('reading') > R.readingTerm) no(`At most ${R.readingTerm} units of supervised reading are allowed in a term.`);
    const n = breaks.length; asked(['reading'], R.readingTerm); if (breaks.length === n) asked(['research', 'reading'], R.researchTerm);
    const out = l.filter((x) => x.kind === 'outside'); if (out.length > 1) no('Ordinarily only one course outside the Law School is allowed in a term. Ask the registrar about a second.');
    else if (out[0]?.u > R.oneOutside) no(`${un(out[0].u)} are more than one course, and ordinarily only one course outside the Law School is allowed in a term.`);
    if (there.includes(code)) {
      if (l.some((x) => x.kind !== 'visit')) no('You cannot be enrolled here and at another school in the same term. Move your other courses.');
      if (there.indexOf(code) >= most) no(transfer ? `A transfer needs ${R.transferTerms} terms at Yale, so this one does not count as one.` : 'Only one year at another law school counts, so this term does not.');
    }
    if (code === second && sum(g2) + openU(l) + sum(mixIn(l)) < R.graded2) w.push(`The second term needs at least ${R.graded2} graded units. You have ${sum(g2)}.`);
    return { code, lo, hi, warnings: w, breaks };
  });
  for (const i of items) if (i.id === cid || ['pr', 'exp', 'ccc', 'saw', 'sp'].includes(i.id)) { const t = unsureText(i, state, D, extra[i.id]?.()); if (!t) continue; if (t.spare) i.spare = true; else Object.assign(i, { unsure: t.text, ...(t.named && { named: true }) }); if (t.long) i.text += ` ${t.long}`; }
  for (const i of items) { const l = i.status === 'ontrack' ? (i.courses ?? []).filter((c) => c.on && !past(c)) : []; if (l.length && l.every(begun)) i.now = true; } // nothing is left to plan for it: it is being taken
  for (const i of items) if (['pr', 'exp', 'ccc'].includes(i.id) && i.status === 'short') i.newLabel = all.find((x) => x.term === next && x.o?.unk?.includes(i.id) && (i.id !== 'exp' || x.o.u >= i.need - i.have - i.planned))?.title; // on the schedule under a label that we cannot read
  // Nobody is sent to look for a class that counts for something when the newest list has none that does.
  for (const i of items) if (['pr', 'exp', 'ccc'].includes(i.id) && i.status === 'short' && !i.missed && !filling(next, D) && !(D.byTerm.get(next) ?? []).some((o) => o.req.includes(i.id) || o.unk?.includes(i.id))) Object.assign(i, { untagged: true, need_key: null, text: `${i.text} ${NONE_NOW}` });
  const blank = notEntered(state, D);
  const nearEnd = res.length > 2 && res.filter((t) => t >= next).length <= 2, notes = [
    nearEnd && { title: 'Incomplete work', text: 'No degree is awarded while any work on your record is incomplete.' },
    intensive.length > 0 && { title: 'Intensive Semester', text: `It earns up to ${R.intensive} units. At least ${R.intensiveGraded} of them are graded, so we count ${R.intensiveGraded}. Ask the registrar whether they also use up the ${R.research} units for research and reading.` },
    ...added.filter((x) => !x.titles).map((x) => ({ title: x.title, text: `${x.text} This is new for your class, and this site cannot check it. Ask the registrar what counts.`, url: x.source, fresh: true })),
  ].filter(Boolean);
  const open = blank.length > 0 && blank.every((t) => askedIn(state, t, D).length); // all that is missing is an answer
  return { items, terms, blank, open, notes, headline: finalWord({ may: sum(blank, (t) => { const l = askedIn(state, t, D); const a = sum(l, (e) => unitsOf(e, t, D).max), u = sum(byTerm.get(t) ?? [], (x) => x.hi); return a + u >= R.min ? a : R.max - u; /* under 12 there was more that nobody has entered */ }), items, terms, all, res, next, byTerm, blank, open, start, transfer, second: second && !covered(second) ? second : null, seats: res.at(-1) === next ? unsure(state, D) : [], listed: (id) => res.at(-1) !== next || (D.byTerm.get(next) ?? []).some((o) => o.req.includes(id)) }) };
}

/** THE ONE ANSWER to "how many graded units do I still have to add?". i: the graded units of audit(). Units whose grading is not known yet count as graded here, as in "9 credit/fail left", so the two always make up what is still to come. */
export const gradedGap = (i) => (i?.status !== 'short' || i.unknown ? 0 : Math.max(0, i.need - i.have - i.planned - (i.blank ?? 0)));
/** "14 more units (at least 5 graded)": units still to come, and how many of them must be graded, as one fact. '' when nothing is missing. */
export const unitsToCome = (gap, graded) => (gap > 0 ? `${more(gap)}${!graded ? '' : graded >= gap ? `${graded > gap ? `, and ${graded} graded` : gap === 1 ? ', graded' : ', all graded'}` : ` (at least ${graded} graded)`}` : graded > 0 ? `${graded} more graded ${graded === 1 ? 'unit' : 'units'}` : '');
// What still blocks graduation, in one plain line, for a student with one or two terms left. Null for everyone else.
const SHORT_NAME = { crim: 'Criminal Law and Administration', torts: 'Torts and Regulation', pr: 'a professional responsibility course', saw: 'the Supervised Analytic Writing paper', sp: 'the Substantial Paper', ccc: 'the second cross-cultural experience' };
function finalWord({ may /* the most units that the terms in blank can hold */, items, terms, all, res, next, byTerm, blank, open, start, transfer, second, seats, listed }) { const said = open ? 'confirmed' : 'entered';
  const left = res.filter((t) => t >= next && !addOver(t)), it = (id) => items.find((i) => i.id === id), gap = (id) => { const x = it(id); if (id === 'graded') return gradedGap(x); return x?.status === 'short' && !x.unknown ? x.need - x.have - x.planned : 0; };
  const old = noVerdict(start), units = (t) => sum(byTerm.get(t) ?? []), most = (t) => sum(byTerm.get(t) ?? [], (x) => x.hi), wd = it('writingdeadline');
  const g2 = second && (second < next || termOver(second)) && !blank.includes(second) && gap('graded2') ? ` ${termLabel(second)} shows ${it('graded2').have} graded units, and the rule is ${R.graded2}. Add what is missing, or ask the registrar.` : '';
  const need = gap('exp') + (gap('pr') && R.pr) + (gap('saw') && R.saw) + (gap('sp') && R.sp) + (gap('crim') && 3) + (gap('torts') && 3) + (gap('ccc') && 2);
  const vary = [...byTerm.values()].flat().filter((x) => x.term < next && !x.again && x.hi > x.u), spare = sum(vary, (x) => x.hi - x.u); // finished classes whose units the student has not chosen yet
  if (blank.length) { // a verdict on what is there, for a student who has not entered every finished term: could full terms still close every gap?
    const missing = and(blank.map(termLabel)); if (!res.some((t) => t < next && (transfer || t !== start) && !blank.includes(t))) return { tone: 'warn', text: `${open ? 'Confirm' : 'Add'} ${blank.every((t) => termOver(t)) ? 'what you took' : 'your classes'} in ${missing} to see where you stand.` };
    const lack = Math.max(Math.max(gap('units'), gap('classroom'), gap('graded'), gap('afterfirst')) - may - spare, need - (gap('saw') && R.saw) - (gap('sp') && R.sp) - may /* a paper can be written in a class that is there */, need - R.max * blank.length) - left.reduce((n, t) => n + Math.max(0, R.max - units(t)), 0);
    if (lack > 0) return { tone: 'warn', text: `${missing} ${blank.length > 1 ? 'are' : 'is'} not ${said}. Even ${left.length ? `with ${R.max} units in every open term` : 'so'}, you would be ${un(lack)} short.` };
    if (g2) return { tone: 'warn', text: `${g2.trim()} ${missing} ${blank.length > 1 ? 'are' : 'is'} also not ${said}.` };
    if (wd?.status === 'short' && (wd.end || wd.passed)) return { tone: 'warn', text: `${old ? `${missing} ${blank.length > 1 ? 'are' : 'is'} not ${said}.` : `On track for units so far, with ${missing} not ${said} yet.`} ${wd.end ? `Your first paper comes after its deadline, ${wd.due}, unless you add an earlier one.` : 'Mark your first paper too.'}` };
    return old ? { tone: 'warn', text: `${missing} ${blank.length > 1 ? 'are' : 'is'} not ${said}.` } : { tone: 'ok', text: `On track so far, with ${missing} not ${said} yet.` };
  }
  if (!start || res.length < 2 || left.length > 2 || left.length === res.length) return null;
  const last = termLabel(res.at(-1));
  const miss = [unitsToCome(gap('units'), gap('graded')), !gap('units') && gap('classroom') && `${more(gap('classroom'))} in regular classes`, gap('exp') && `${gap('exp')} more experiential ${gap('exp') === 1 ? 'unit' : 'units'}`, !gap('units') && !gap('classroom') && gap('afterfirst') && `${more(gap('afterfirst'))} after the first term`, ...Object.keys(SHORT_NAME).map((id) => gap(id) && (it(id).fit ? { torts: SHORT_NAME.torts, either: 'the second of Criminal Law and Torts' }[it(id).fit] : SHORT_NAME[id])), gap('terms') && `${gap('terms')} more ${gap('terms') === 1 ? 'term' : 'terms'} in residence`, ...items.filter((i) => i.added && gap(i.id)).map((i) => `${i.title} (${gap(i.id)} more ${i.what.replace(/s$/, gap(i.id) === 1 ? '' : 's')})`)].filter(Boolean);
  const late = wd?.status !== 'short' ? '' : wd.passed ? ` The first of your two papers was due by ${wd.due}, so ask the registrar about it.` : ` The first of your two papers is due by ${wd.due}, and nothing in your plan meets that yet.`;
  const reps = names(all.filter((x) => x.rep)), tied = reps && ['units', 'classroom', 'graded', 'exp', 'afterfirst'].some(gap) ? ` We left out units that may not count twice (${reps}), so ask the registrar about them.` : '';
  const ask = `${it('ccc')?.check ? ' Also ask the registrar about the timing of your second cross-cultural experience.' : ''}${it('pr')?.word ? ' Check that your professional responsibility course counts.' : ''}${it('exp')?.word === 'Check' ? ' Check that your experiential units count.' : ''}${it('research')?.check || it('classroom')?.check ? ` ${MAY_BE}.` : ''}`;
  const broken = terms.filter((t) => t.code >= next && !termOver(t.code) && t.breaks?.length).map((t) => ` ${termLabel(t.code)}: ${t.breaks.join(' ')}`).join(''); // what the rules do not allow in a term that is still to come
  const wait = (byTerm.get(next) ?? []).filter((x) => seats.includes(x.o)), lost = (id, l) => l.length && it(id) && it(id).need - it(id).have - it(id).planned + sum(l) > 0, seat = wait.length && (units(next) - sum(wait) < R.min || lost('units', wait) || lost('classroom', wait.filter((x) => x.kind === 'class')) || lost('graded', wait.filter((x) => x.gm === 1 || x.gm === 2))) ? [`your seat in ${and(wait.map((x) => x.title))}`] : []; // in the last term nothing makes up for a class the student does not get
  const visit = all.find((x) => x.kind === 'visit' && x.term >= next), weak = items.filter((i) => i.id !== 'writingdeadline' && i.status === 'ontrack' && !i.check && (i.unsure || i.word)).map((i) => i.name ?? i.title).concat(visit ? [`${termLabel(visit.term)} at another law school, which needs the dean’s permission`] : []).concat(seat, !miss.length && it('graded')?.unknown && it('graded').status === 'short' ? ['how many of your finished units were graded'] : []), shaky = weak.length ? ` Not certain yet: ${and(weak)}.` : ''; // planned, but it rests on a seat, a professor or a course that may not run
  const thin = res.filter((t) => t >= next && !termOver(t) && t !== start && units(t) < R.min), says = (t) => `${termLabel(t)} has ${units(t) < most(t) ? `${units(t)} to ${un(most(t))}` : un(units(t))}`; // every term needs 12, also the last
  if (!miss.length && old) { const text = `${thin.length ? `${and(thin.map(says))}. Every term needs at least ${R.min}, including the last.` : ''}${broken}${g2}${late}${ask}${shaky}`.trim(); return text ? { tone: 'warn', text } : null; } // what these rules ask is there, but they may not be this student's rules
  if (!miss.length) return broken || late || ask || g2 || thin.length || shaky ? { tone: 'warn', text: `Your courses cover the degree by ${last}${thin.length ? `, but ${and(thin.map(says))}. Every term needs at least ${R.min}, including the last` : ''}.${broken}${g2}${late}${ask}${shaky}` } : { tone: 'ok', text: termOver(res.at(-1)) ? `Your courses cover the degree.` : `Nothing blocks graduation in ${last}, as long as you finish what is planned and leave no work incomplete.` };
  if (!left.length) return { tone: 'warn', text: termOver(res.at(-1)) ? `Your last term, ${last}, is over, but this still shows ${and(miss)} missing. Check your graduation term, or add what you took.${tied}` : `You are in your last term, ${last}, and this still shows ${and(miss)} missing. Ask the registrar, or add what you are taking.${tied}${shaky}` };
  // Room: up to 16 units a term. A full term can still take a requirement when a class in it is replaced, but it adds no units.
  const here = left.map((t) => byTerm.get(t) ?? []), space = (f) => here.reduce((n, l) => n + Math.max(0, R.max - sum(l, f)), 0), room = space((x) => x.u), tight = space((x) => x.hi), slots = here.flat().filter((x) => x.open).reduce((n, x) => n + x.u, 0);
  const lack = Math.max(0, Math.max(gap('units'), gap('classroom'), gap('graded'), gap('afterfirst')) - spare), courses = need;
  const when = left.length === 1 ? `in ${termLabel(left[0])}, your last term` : 'in your last two terms', full = left.length === 1 ? `${termLabel(left[0])} already has ${un(sum(here[0]))}` : 'Your last two terms are already full';
  const depends = tight < room ? ` It depends on the units you choose for ${and([...new Set(here.flat().filter((x) => x.hi > x.u).map((x) => x.title))])}.` : '';
  const first = spare && gap('units') ? ` Choosing the units you took in past classes can supply up to ${spare} of them.` : '';
  // A required course with no class in the last term: room for its units is no comfort
  const none = ['crim', 'torts'].filter((id) => gap(id) && !({ either: ['crim', 'torts'], torts: ['torts'] }[it(id).fit] ?? [id]).some(listed)).map((id) => ({ torts: SHORT_NAME.torts, either: 'the second of Criminal Law and Torts' }[it(id).fit] ?? SHORT_NAME[id]));
  const fit = gap('terms') ? 'More courses cannot replace a term in residence, so check your graduation term or ask the registrar.'
    : lack > room ? (room ? `This does not fit ${when}: there is room for only ${more(room)} under the ${R.max}-unit limit. Ask the registrar about your options.` : `${full}, and ${R.max} is the most a term allows, so more units do not fit. Ask the registrar about your options.`)
      : none.length ? `${and(none)} ${none.length > 1 ? 'are' : 'is'} not in the ${last} list so far, so ask the registrar now.`.replace(/^t/, 'T')
      : courses <= room + slots ? `This can fit ${when}${room ? `: there is room for ${tight < room ? `${tight} to ${more(room)}` : more(room)}` : ''}${slots ? `${room ? ', plus' : ', in the'} ${un(slots)} with no class chosen yet` : ''}.${depends}`
        : room ? `There is room for only ${more(room)} ${when}, so replace a class you do not need with one that counts.` : `${full}, so replace a class you do not need with one that counts.`;
  const end = res.at(-1), short_ = left.includes(end) && units(end) + Math.max(gap('units'), need) < R.min ? ` Your last term also needs at least ${R.min} units.` : '';
  const lead = `To graduate in ${last} you still need ${and(miss)}.${first} ${fit}`, more_ = `${short_}${tied}${g2}${late}${shaky}`.trim(); // lead: enough to see where one stands. more: the details
  return { tone: 'warn', over: lack > room, text: `To graduate in ${last} you still need ${and(miss)}.${first} ${fit}${short_}${tied}${g2}${late}${shaky}`, lead, more: more_ };
}

/** What is due now, apart from what the degree needs by graduation: { second, items, met } from an audit. items: only what has to be done next semester. What can wait, or is planned for later, stays with the degree.
 *  second: next semester is the student's second term, whose rule is the graded units. Otherwise the first paper, when no term here comes between next semester and its date, or the date has passed;
 *  and the second cross-cultural experience when a first clinic is next semester. Both stay until what is planned for them is sure. Nothing while a finished term is empty, and nothing apart in the last term, when everything is due.
 *  met: the classes of the second term keep its rules, and nothing else speaks against them (sound() in lib/catches.js). text: that, or that they are too many units, in the words of every page. */
export function dueNow(state, D, { items, blank, terms = [] } = audit(state, D)) {
  const next = D.next, res = termsOf(state).filter((t) => !isAway(state, t)), last = res.at(-1), it = (id) => items.find((i) => i.id === id), none = { second: false, items: [], met: false, text: '' };
  if (blank.length || !last || last <= next || isAway(state, next) || termOver(next)) return none;
  const g2 = it('graded2'), second = g2?.term === next, ccc = it('ccc'), wd = it('writingdeadline'), out = second ? [g2] : [], open = (i) => i && i.status !== 'done' && !i.sure;
  const req = it('crim') ?? it('torts'), c = second && req?.status === 'ontrack' && req.courses?.find((x) => x.on && x.term === next); if (c && dependsOn(effectiveTerm(state, next, D).entries[c.i], next, state, D)?.k === 'section') out.push(req); // planned for next semester, and a section is still to be chosen
  if (open(ccc) && ccc.by === next) out.push(ccc);
  if (!second && open(wd) && wd.pen <= res.find((t) => t > next)) out.push(wd);
  const { lo = 0, hi = 0 } = terms.find((t) => t.code === next) ?? {}, ok = second && !noVerdict(state.profile.start) && out.every((i) => i.status !== 'short') && lo >= R.min && sound(state, D); // never beside a page that says what is wrong with them
  return { second, items: out, met: !!ok, text: ok ? `${ok === 'if' ? 'If you get in, your' : 'Your'} classes meet the rules for this term${g2.ifGraded ? ', if your research is graded' : ''}.` : second && lo < R.min && hi >= R.min ? `You have ${lo} to ${hi} units. Choose enough to reach ${R.min}.` : second && lo > R.max ? `${un(lo)}, over the maximum of ${R.max}.` : '' };
}
/** The rule one meets by adding a clinic, said before it is added: "First clinic: take a cross-cultural course by the same term". '' when it is not the first, supplies the experience itself, or a course by that term does.
 *  gids: both halves of it. term: when it would be taken, or nothing when that is open. */
export function clinicRule(gids, term, state, D) {
  const { start, credit } = state.profile; if ((start && start < '202303') || credit?.ccc || degreeFor(start).off.has('ccc')) return ''; const t = term ?? '999903', l = gids.map((g) => resolve({ g }, term ?? nextTermCode(D.next), D)), ccc = (x) => x.req.includes('ccc');
  if (!l.some((x) => x.clinic) || l.every((x) => /^advanced /i.test(x.title)) || l.some(ccc)) return '';
  for (const c of termCodes(state, D)) if (c <= t) for (const e of effectiveTerm(state, c, D).entries) { if (gids.includes(e.g) && (c === t || !term)) continue; const x = resolve(e, c, D); if (ccc(x) || x.clinic) return ''; }
  return `First ${l.some((x) => /externship/i.test(x.title)) ? 'externship' : 'clinic'}: take a cross-cultural course by the same term`;
}

// What to look for when choosing courses for D.next: the keys, most pressing first. Empty before the student's second term.
export function gaps(state, D) {
  const res = termsOf(state).filter((t) => !isAway(state, t)), at = res.indexOf(D.next), transfer = isTransfer(state); if (at < 0 || (at === 0 && !transfer)) return [];
  const { items } = audit(state, D), get = (id) => items.find((i) => i.id === id), short = (id) => get(id)?.status === 'short', first = short('torts') || (short('crim') && get('crim').fit) ? 'torts' : short('crim') && 'crim';
  return (at === 1 && !transfer ? [first, short('graded2') && 'graded'] : [first, (short('saw') || short('sp')) && 'writing', short('pr') && !get('pr').untagged && 'pr', short('exp') && !get('exp').untagged && 'exp', get('ccc')?.need_key && 'ccc']).filter(Boolean).map((key) => ({ key }));
}
export { effectiveTerm, takenMap } from './planops.js';
