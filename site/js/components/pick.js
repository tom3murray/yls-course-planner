// The one place to add a course to the plan. Opened from a degree requirement or from "Want to take", it asks which course, never when: the course
// goes on "Want to take", in the semester that suits it, and its row then offers the other places, one press each. A requirement that is due next semester (`now`) lists that semester's classes, and adds to the schedule. Opened from a term, it adds to that term. Loaded when first opened from views/plan.js.
import { h, icon, toast, announce, mountIn } from '../lib/dom.js';
import { termLabel, seasonOf, surnames, meets, nextTermCode, andList, lastName } from '../lib/format.js';
import * as P from '../lib/planops.js';
import { edit, entriesOf } from '../lib/nextterm.js';
import { recordOf, regularity, runsWords, seasonChance, yearWords } from '../lib/regular.js';
import { clinicRule, EARLY, paperRecord, resolve, steady, termIn, RULES, SOURCES, ONE_OF } from '../lib/requirements.js';
import { comparable, sizeIn, sizeRange, whoIn, workFor } from '../lib/usual.js';
import { NO_EXP, catchesOf, courseCatches, nextCatch, noExp } from '../lib/catches.js';
import { missingPre, preNote, sameIn, sameWords, siblingOf } from '../lib/relations.js';
import { isBlackLetter } from '../lib/blackletter.js';
import { loadDesc } from '../lib/data.js';
import { descNode } from '../lib/desc.js';
import { clashesWith } from '../lib/schedule.js';
import { norm } from '../lib/search.js';
import { answerTo } from '../lib/answers.js';
import { lastWords, loadSizes, sizesLoaded } from '../lib/sizes.js';
import { typicalSize } from '../lib/longfilters.js';
import { KIND_LINE, ownMatches, UNDECIDED } from '../lib/own.js';
import { teachers } from '../lib/profhist.js';
import { gradeWords } from '../lib/grading.js';
import { evenly } from '../lib/rules.js';
import { historyGrid } from './history.js';
import { cardLine, sayEnrolled } from './addplan.js';
import { SAYS, explain } from './term.js';
import { ALSO, bothOf, countsFor, reopened, nameOf, progress, reqsView, courseList, missing, oneClinic, fitsFor, gapText, covered, linedUp, clinicKey, openTerms, inTime, reach, lateText, lineOf, PAPER_IDS } from './reqs.js';
import { AGAIN, subscribe } from '../lib/store.js';
export { bothOf, FITS } from './reqs.js';
let seen = null; subscribe(() => { seen = null; }); // the checklist, worked out once after each change

const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const WANT = P.ROOM, SEASON = { fall: 'Fall', spring: 'Spring', either: 'Fall or spring' };
// The course a requirement is about, by title, comes before others that also happen to count.
const ABOUT = { pr: /professional responsib|ethics|legal profession\b/i, crim: /^(criminal law|torts and)/i, torts: /^torts and/i, ccc: /cross-cultural|\brac(e|ism|ial)\b/i };
const PAPER = { saw: 'Supervised Analytic Writing', sp: 'Substantial Paper' };
// One plain line for a student who has never heard the word. The rules and their sources are in docs/REQUIREMENTS.md.
const WHAT = { ...SAYS,
  saw: 'A graded research paper of at least 3 units, closely supervised by one professor. Ask first: it counts only if the professor agrees, and many want two terms for it.', sp: 'A second paper, of at least 2 units, graded or credit/fail. Ask first: it counts only if the professor agrees.',
  graded2: 'Everyone takes at least 9 graded units in the second term. Credit/fail classes do not count.' };
const LONG = { pr: 'Professional responsibility (ethics)' }; // the name students use for it
const last = (g) => g.off.at(-1), isAdv = (g) => /^advanced /i.test(g.title), isField = (g) => /fieldwork/i.test(g.title);
const isClinic = (g) => last(g).en === 'clinic' || /\bclinic\b|fieldwork/i.test(g.title) || (last(g).en === 'permission' && last(g).req.includes('exp'));

/** One line per course. A clinic's seminar and fieldwork are one line, and its advanced version waits until the first one is taken.
 *  gs: groups to show, in order. keepAdvanced: the student searched for it. taken(g id): already taken. need: a requirement id, for the order. only: this half alone. */
export function lines(gs, D, { need = '', keepAdvanced = false, taken = () => false, only = false } = {}) {
  const by = new Map(), every = new Map(), put = (m, k, g) => (m.has(k) ? m.get(k).push(g) : m.set(k, [g]));
  for (const g of D.groups) if (g.off?.length && isClinic(g)) put(every, clinicKey(g.title) + isAdv(g), g);
  for (const g of gs) put(by, isClinic(g) ? clinicKey(g.title) + (keepAdvanced && isAdv(g) ? '|adv' : '') : g.id, g);
  return [...by.values()].flatMap((all) => {
    const first = all.filter((g) => !isAdv(g)), l = first.length && !(all.length > first.length && first.some((g) => taken(g.id))) ? first : all.filter(isAdv), adv = isClinic(l[0]) && isAdv(l[0]);
    const lead = [...l].sort((a, b) => isField(a) - isField(b) || last(b).t.localeCompare(last(a).t) || regularity(b, D).years - regularity(a, D).years)[0];
    const other = isClinic(lead) && !only ? (every.get(clinicKey(lead.title) + isAdv(lead)) ?? []).filter((g) => g !== lead && isField(g) !== isField(lead) && last(g).t === last(lead).t) : [];
    const halves = other.length === 1 ? [lead, other[0]].sort((a, b) => isField(a) - isField(b)) : [lead];
    const one = /\b(fieldwork|seminar)$/i.test(lead.title) ? halves[0] : lead, hist = one.was ? { ...one, off: recordOf(one, D) } : one, r = regularity(hist, D); // the record that every page counts (lib/regular.js): a clinic's is its seminar's, whichever half was searched for; a track of a divided fieldwork has its own, with what came before
    const about = ABOUT[need]?.test(lead.title) || (need === 'pr' && last(lead).req.includes('nybar')), narrow = need !== 'exp' && (P.NARROW.test(lead.title) || (need === 'pr' && last(lead).req.includes('exp')));
    const line = { g: lead, hist, halves, title: halves.length > 1 ? lead.title.replace(/:? *\b(fieldwork|seminar)$/i, '') : lead.title, r, regular: r.regular, adv, listed: last(lead).t === D.next,
      rank: [adv ? 3 : about ? 0 : narrow ? 2 : 1, -(P.standing(lead, D) + (P.NARROW.test(lead.title) ? 0.5 : 0))] };
    // Searched for by name, a half that has no line with the other one stands on its own: the seminar and the fieldwork of an advanced clinic may last have run in different terms. One that was divided goes on in its parts.
    const alone = keepAdvanced && l.length > 1 && !only ? l.filter((g) => !halves.includes(g) && !D.groups.some((x) => x.was === g.id)) : []; return [line, ...alone.flatMap((g) => lines([g], D, { need, keepAdvanced, taken, only: true }))];
  });
}
export const inOrder = (l) => [...l].sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.title.localeCompare(b.title));

/** The order of suggestions for a term or for "Want to take", higher first: how many students take the course and how often it runs, above all in this semester. The basic law courses come before advanced ones,
 *  one-unit courses and those that need permission or another course first. What the degree still needs moves up, and in the last term it comes first. season: '' for any. left: how many terms are left, this one among them. */
export function worth({ g }, { D, state, season, term, left, counts = [], had = [] }) {
  const o = last(g), one = counts.some((i) => ['crim', 'torts', 'pr'].includes(i.id)), fc = season ? g.fc?.[season] ?? 0 : Math.max(g.fc?.fall ?? 0, g.fc?.spring ?? 0);
  return P.standing(g, D) + 0.3 * fc + (isBlackLetter(g, state).v ? 0.1 : 0) - (isAdv(g) ? 0.2 : 0) - ((o.u2 ?? o.u) < 2 ? 0.2 : 0) - (o.en === 'permission' ? 0.2 : 0) - (siblingOf(g.id, had, D) ? 0.4 : 0) - (term && missingPre({ g: g.id, t: term }, state, D).length ? 0.3 : 0)
    + (!counts.length ? 0 : (one ? [1.2, 0.6, 0.2] : [0.5, 0.3, 0.05])[Math.min(Math.max(left, 1), 3) - 1]);
}
/** The professors one can hope for in a later semester, when nobody can say which of them it will be: [] when one is likely, or when there are more than four and no answer would mean much. */
export function hopefuls(g, term, D) { const s = seasonOf(term); if (term <= D.next || g.yl || isClinic(g) || whoIn(g, s, D, term)?.kind !== 'unclear') return []; const l = teachers({ off: comparable(g, s, D) }, D); return l.length > 1 && l.length < 5 ? l.map((x) => x.name) : []; }

/** Does a term fit a line? null, or what does not in a few words: {course: true, short: "Usually spring only"}, or {short: "Carter teaches it in spring"}. hope: the professor hoped for; else the one who has taught it most. */
export function misfit({ g, r }, term, D, hope) {
  const s = seasonOf(term), c = P.conflict(g.id, term, null, D); if (['off', 'two'].includes(c?.level)) return { short: c.short }; if (c) return c.level !== 'year' && seasonChance(r[s].ran, r[s].of) >= P.WEAK ? null : { course: true, short: c.short }; // a renamed clinic has the record of its older names
  const [a, b] = teachers(g, D), prof = hope ?? (a?.times > 1 && a.times > (b?.times ?? 0) ? a.name : null), p = prof && P.conflict(g.id, term, prof, D); return p ? { short: p.short } : null;
}
/** How many enroll in its classes of these semesters: "45 to 82 enrolled", by the one rule in lib/usual.js. hist: the record of a renamed clinic. */
const sizeOfAll = (hist, seasons, D) => { const t = sizeRange(seasons.flatMap((x) => comparable(hist, x, D)), D); return !t || /enrolled/.test(t) ? t : t + ' enrolled'; };
/** "Counted in 1 of its last 4 classes", for a course that YLS has not designated each time lately. '' when it is steady, or when the requirement is not a designation. */
const someCount = (halves, need) => { const l = ['ccc', 'pr', 'exp'].includes(need) ? halves.filter((g) => g.off.some((o) => o.req.includes(need))) : []; if (!l.length || l.some((g) => steady(g, need))) return ''; const { off } = l[0]; return `Counted in ${off.filter((o) => o.req.includes(need)).length} of its last ${off.length} classes`; };
const WAYS = ['only', 'closed', 'permission'], OTHER = { pr: 'exp', exp: 'pr' }; // one course meets only one of these two
/** A paper is easier to agree on in a small class: 0 for up to 15 students, 1 for up to 30 or not known, 2 for more. */
export const roomy = (g, season, D) => { const n = typicalSize(g, season, D); return n == null ? 1 : n <= 15 ? 0 : n <= 30 ? 1 : 2; };
/** Why a course that matches a search is not offered for `need`, in a few words. f: resolve() of it. '' need: a term or the list. next: only that term's classes are offered, and it has none. */
export function whyNot(g, f, need, { next = '' } = {}) {
  if (next) return `Not listed in ${next}`; if (last(g).req.includes('first') && !['crim', 'torts'].includes(need)) return 'First-year class, assigned by the school';
  if (['graded', 'graded2'].includes(need)) return f.mix ?? (f.gm === 3 ? 'Credit/fail' : 'Not graded'); if (need === 'classroom') return 'Not a scheduled class'; if (!PAPER_IDS.includes(need)) return `Does not count for ${ALSO[need]}`;
  const w = f.write[need]; return w.v === 'no' ? w.short : w.v === '' ? 'The catalog does not say that it has a paper, so ask the professor' : f.gm === 3 ? 'Credit/fail' : (f.year ?? f.hi) < RULES[need] ? `Under ${RULES[need]} units` : 'Does not count for this paper';
}
const access = (g) => (last(g).en === 'clinic' && g.early ? EARLY : {  permission: 'Needs the professor’s permission', clinic: 'May need an application' }[last(g).en] ?? '');

// x: {term} from a term or from the list "Want to take" (term ROOM), or {need: requirement id, now: it is due next semester}. ctx comes from views/plan.js.
export async function openPick(x, { D, store, search, open, list, ROOM, whole, change, openCustom, sayHits, say, move, mark, nextOpen, reopen, openCard }) {
  await Promise.race([loadSizes(), new Promise((ok) => setTimeout(ok, 600))]); // enrollment decides the order, so a list that is drawn early would jump
  seen = null; const need = x.need, term = x.term ?? ROOM, toWant = term === ROOM, season = toWant ? '' : seasonOf(term), asPaper = PAPER_IDS.includes(need);
  const view = () => (seen ??= reqsView(store.get(), D)), itemOf = (v = view()) => lineOf(v, need), item = need && itemOf(), fits = need ? fitsFor(item, need) : () => true;
  const ahead = openTerms(store.get(), D), only = !!x.now || (asPaper && ahead.length === 1 && ahead[0] === D.next); // due next semester, or that is the last one: its own classes, straight to the schedule
  const classes = (g) => P.sections(g, D.next, D).filter((o) => !x.now || (!o.hid && fits(resolve({ g, crn: o.crn }, D.next, D)))), clashing = (o) => { const has = list(D.next).map((e) => e.g !== o.g && D.offering.get(`${D.next}-${e.crn}`)).filter(Boolean); return clashesWith(o, has); };
  const each = (l) => (!x.now ? l : l.flatMap((v) => { const c = classes(v.g.id); return v.halves.length > 1 || c.length < 2 ? [v] : c.map((sec) => ({ ...v, sec })); })); // two sections of a course are two rows
  const at = only ? D.next : toWant ? nextTermCode(D.next) : term, facts = (g) => resolve({ g }, at, D, toWant && !only), where = () => P.whereIn(store.get(), D);
  const pool = D.groups.filter((g) => g.off?.length && (['crim', 'torts'].includes(need) || !last(g).req.includes('first')) && fits(facts(g.id)) && (!only || classes(g.id).length > 0));
  // A paper that comes after the date of the first one can still be the second, so it is offered apart and says so. Anything else that cannot run in time is not offered.
  const fit = () => itemOf() ?? item, first = () => (asPaper ? ahead.filter((t) => inTime(fit(), t)) : ahead), split = () => asPaper && first().length > 0 && first().length < ahead.length;
  const hard = () => (asPaper ? ahead : ahead.filter((t) => inTime(fit(), t))), out = (v) => !!need && !reach(v.hist, hard(), D, v.r), late = (v) => split() && reach(v.hist, first(), D, v.r) < (v.regular ? 2 : 1);
  const outText = () => { const i = fit(), l = hard(); return !asPaper && i.by ? lateText(i) : l.length === 1 ? `Not ${D.term.has(l[0]) ? 'listed for' : 'expected in'} ${termLabel(l[0])}${ahead.length === 1 ? ', your last term' : ''}` : 'Not expected in the terms you have left'; };
  const shared = (k) => !!OTHER[need] && ['pr', 'exp'].every((id) => facts(k.id).req.includes(id)); // the student chose it here, so here it counts
  const enough = (g) => { if (D.group.get(g)?.yl) return {}; const u = P.unitsOf({ g }, at, D), n = RULES[need]; return [...PAPER_IDS, 'pr'].includes(need) && fits(facts(g)) && n > u.lo && n <= u.hi ? { u: n } : {}; }; // a class of 2 to 3 units counts only when it is taken for enough of them
  // on: where the course stands now, or a term or semester it could go to. Without one, what the record says of either semester
  const paperOf = (v, on = {}) => (asPaper ? paperRecord(v.g.id, need, D, { term: only ? at : on.term ?? (['fall', 'spring'].includes(on.season) ? termIn(on.season, at) : undefined), prof: hopes.get(v.g.id), crn: v.sec?.crn ?? on.crn }) : {}), unsure = (v) => !!someCount(v.halves, need) || paperOf(v).v === 'some' || (['ccc', 'pr'].includes(need) && !!access(v.g));
  const wasWanted = new Set(P.roomOf(store.get(), D).map((e) => e.g)); // the order stays as it was when the dialog opened
  let shown = 30, close, unfolded = null; const folds = new Set(); // unfolded: the course whose history stands under its row, one at a time
  const hopes = new Map(P.roomOf(store.get(), D).map((e) => [e.g, e.prof])), fits_ = new Map(), fitOf = (v) => { if (toWant) return null; const k = v.g.id; if (!fits_.has(k)) fits_.set(k, misfit(v, term, D, hopes.get(k))); return fits_.get(k); };
  const intro = h('div.stack'), have = h('div'), body = h('div.pick-body'), total = h('strong.pick-total', toWant && !need ? null : { role: 'status' });
  let added = null; const q = h('input.input', { type: 'search', placeholder: 'Course, topic or professor', 'aria-label': 'Search courses', autocomplete: 'off', autofocus: !need, onInput: () => { shown = 30; readTexts(); unfolded = null; hold(() => sayHits(q, draw())); },
    onKeydown: (e) => { if (e.key === 'Escape' && added === q.value) q.value = ''; if (e.key !== 'Enter') return; if (need) { e.preventDefault(); return q.value.trim() && body.querySelector('.pick-name')?.focus(); } // here Enter only leads to what was found. Nothing is added without its button // the search that led to a course is over, so Escape closes the window
       e.preventDefault(); if (q.value.trim()) { body.querySelector('li')?.querySelector('[data-add]')?.click(); added = q.value; q.focus(); q.select(); } } });

  const box = h('div.pick-q', q), elsewhere = h('p.pick-other', btn('.link', 'Add research or other work', () => { close(); openCustom(term); }), !toWant && term > D.next && btn('.link', 'No year yet?', () => { close(); reopen({ term: ROOM, text: q.value }); }));
  function hold(fn) { // new results start right under the search field, which stays where it is however few they are
    const d = q.closest('dialog'); body.style.minHeight = d?.scrollTop > 0 ? d.clientHeight + 'px' : ''; fn(); const over = box.getBoundingClientRect().bottom - body.getBoundingClientRect().top; if (d && over > 0) d.scrollTop -= over;
  }
  let pressed = -1e4; // the second half of a double click neither folds the history again nor adds the course that stands there by now
  body.addEventListener('click', (e) => { if (e.detail > 1 && performance.now() - pressed < 600) { e.preventDefault(); e.stopPropagation(); } }, true);
  function unfold(id, li) { // one history at a time. The row that was pressed stays under the finger, and opens where all of it can be seen
    const d = li.closest('dialog'), y = li.getBoundingClientRect().top, was = unfolded; unfolded = was === id ? null : id; pressed = performance.now();
    for (const f of rows) if (f.id === was || f.id === id) f.history(); d.scrollTop += li.getBoundingClientRect().top - y; if (unfolded) li.scrollIntoView({ block: 'nearest' });
  }
  body.addEventListener('keydown', (e) => { // Escape goes back to the list first
    const f = e.key === 'Escape' && unfolded && rows.find((x) => x.id === unfolded && x.li.isConnected); if (!f) return; e.preventDefault(); e.stopPropagation(); unfold(f.id, f.li); f.title.focus({ preventScroll: true });
  });

  // ---- where a course goes. x: { is(entry), entry, g?, crn? }, one for each half of a clinic. to: 'fall', 'spring', 'either', a term, or null to take it out. What the student noted about it goes along.
  const undone = new Map(); // the course just added -> what that opened again, said in its row until the next press
  const mine = new Set(), home = new Map(), places = toWant ? ahead : [term]; // mine: what was chosen while this window is open. home: where it was before, when it goes to the schedule from here
  const place = (l, to, besides) => store.update('plan', P.bothTerms(D, (s) => {
    for (const x of l) {
      let was = null; const take = (y) => { const i = y.findIndex(x.is); if (i >= 0) [was] = y.splice(i, 1); };
      if (x.g) was = P.leaveRoom(s, x.g, D); else P.editRoom(s, D, take); for (const t of places) if (entriesOf(s, t, D).some(x.is)) edit(s, t, D, take);
      const { crn, live, again, season: _, ...e } = { ...x.entry, ...was }; if (!to) continue;
      if (/^\d/.test(to)) edit(s, to, D, (y) => { y.push({ ...e, ...(e.g && P.makeEntry(e.g, to, D)), ...(x.crn && { crn: x.crn }), start: 1 }); }); else P.editRoom(s, D, (y) => P.putIn(y, e, to));
    }
    besides?.(s);
  }, edit));
  // Electives not chosen yet make room for a class that is added here, and get their units back when it is taken out again in the same window.
  const took = new Map(), isBlock = (e) => !e.g && e.custom === UNDECIDED, holds = !need && !toWant && term > D.next;
  const held = () => (holds && list(term).find(isBlock)?.u) || 0, giveBack = (g, n) => (s) => edit(s, term, D, (y) => { took.delete(g); const e = y.find(isBlock); if (e) e.u += n; else y.push({ g: null, custom: UNDECIDED, kind: 'class', u: n }); }), redo = () => body.querySelector('.pick-block')?.replaceWith(block());
  // The row of a chosen course says where it goes and offers the other places: any year of its semester, each year, the other semester.
  const early = need && first().length ? first() : ahead, IN = { fall: 'Any fall', spring: 'Any spring' };
  function choices(title, now, { ran = () => true, listed = () => true, clash = () => null, next = () => null, terms = early, secs = [], best = 'either' }, go) { // secs: the classes of next semester, when there is a choice between them
    const shut = () => (secs.length > 1 ? secs.every((o) => next(o.crn)?.closed) : next()?.closed); // nobody can apply any more for next semester: it comes last, and says so
    const on = now.crn && secs.length > 1 ? `${now.term}|${now.crn}` : now.term ?? now.season, s = now.term ? seasonOf(now.term) : now.season, seasons = ['fall', 'spring'].filter((k) => ran(k)), other = seasons.filter((k) => k !== s);
    const chips = (l) => l.flatMap((t) => (t === D.next && secs.length > 1 && secs.length < 5 ? secs.map((o) => [`${t}|${o.crn}`, `${termLabel(t)}, ${surnames(o.prof) || `section ${o.sec}`}`]) : [[t, termLabel(t)]]));
    const runs = (t) => ran(seasonOf(t)) && (t !== D.next || (nextOpen && listed(t))), good = (l) => l.filter((t) => t === now.term || (runs(t) && (best === 'either' || seasonOf(t) === best || !clash(t)))), some = good(terms).length ? terms : terms.filter(runs); // for a requirement every term stands there at once: one press
    const gone = need ? good(ahead.filter((t) => !terms.includes(t))).filter((t) => t !== now.term) : [], why = gone.length > 0 && h('p.small.muted.pick-why', `${andList(gone.map(termLabel))} ${gone.length > 1 ? 'come' : 'comes'} too late${asPaper ? ' for your first paper' : ''}. ${asPaper ? `One of the two is due by ${fit().due}` : `This is needed by ${termLabel(fit().by)}, with your first clinic`}.`);
    const last = (l) => [...l.filter((t) => t !== D.next || !shut()), ...l.filter((t) => t === D.next && shut())], l = need ? [[now.season ?? best, 'No term yet'], ...chips(last(good(some).length ? good(some) : some))] : s === 'either' ? [['either', SEASON.either], ...seasons.map((k) => [k, SEASON[k]])] : [[s, IN[s]], ...chips(last(terms.filter((t) => seasonOf(t) === s && (t !== D.next || (nextOpen && listed(t)))))), ...other.map((k) => [k, SEASON[k]])];
    return h('div.plan-when.pick-when', { role: 'group', 'aria-label': `When to take ${title}` }, l.map(([k, text]) => { const [t, crn] = k.split('|'), n = t === D.next && next(crn), c = clash(t); return btn('', [(c || n) && icon('warn'), h('span', text, c && h('span.sr-only', `. ${c.short}`), n && [h('span.sr-only', '. '), h('span.small', n.short)])], () => { if (k !== on) go(k); }, { 'aria-pressed': String(k === on), 'data-k': k }); }), why);
  }
  const seasonIn = (g, r) => { const e = P.roomOf(store.get(), D).find((y) => y.g === g.id); return e?.season ?? store.get().prefs?.season?.[g.id] ?? r.season; };
  function finish(msg, undo) { // a course the student has already is the paper: back to the checklist, whose line now says so. The second half of a double click must not press what lies below
    close(); const stop = (e) => { if (e.detail > 1) { e.preventDefault(); e.stopPropagation(); } }; addEventListener('click', stop, true); setTimeout(() => removeEventListener('click', stop, true), 600);
    toast(msg, { label: 'Undo', onClick: undo });
  }
  let used = new Map(), rows = []; const uses = () => new Map(view().wanted.map(([x, job]) => [x.g, job])), usedElse = (g) => ONE_OF[need] && used.get(g) !== need && used.get(g); // a course on the list that is used for another requirement
  const status = (g, r) => { // where the course is: {text, done, want, season, term}
    if (!toWant && list(term).some((e) => e.g === g.id)) return { text: 'Added', done: true, here: true };
    const w = where()(g.id); if (!w) return {}; if (w.room) return { text: `${WANT}${usedElse(g.id) ? `. Counts for ${ONE_OF[usedElse(g.id)]}` : ''}`, done: toWant && !x.now, want: true, here: toWant && !x.now, season: seasonIn(g, r ?? regularity(g, D)) };
    if (x.now && !w.taken && w.term !== D.next) return { text: `In ${termLabel(w.term)}` };
    return { text: w.taken ? `Taken in ${termLabel(w.term)}` : `In ${P.spanLabel(g.id, w.term, D)}`, done: toWant && !w.taken, here: toWant && !w.taken && mine.has(g.id), term: w.term, crn: w.term === D.next && list(D.next).find((e) => e.g === g.id)?.crn };
  };
  const open0 = view().rows.filter((i) => i.status !== 'done' && !i.missed); // what is not done when the window comes up: a course keeps what it counts for when it is added, or when something else is planned for it
  const unmet = need && need !== 'graded2' ? [] : view().rows.filter((i) => ['crim', 'torts', 'pr', 'exp', 'ccc'].includes(i.id) && i.status === 'short' && !i.missed); // as it was when the window opened, so that no line loses it by being added
  function line(v) {
    const { g, halves, title, r, hist } = v, id = g.id + (v.sec?.crn ?? ''), cutAt = title.lastIndexOf(' ') + 1, li = h('li', { onClick: (e) => { const on = e.target.closest('.pick-name'); if (e.target.closest('.btn,a,.pick-hist') || (!on && String(getSelection()))) return; unfold(id, li); name.focus({ preventScroll: true }); } }),
      name = h('button.pick-name', { type: 'button' }, title.slice(0, cutAt), h('span', title.slice(cutAt), icon('down'))), record = h('div.pick-hist'), secs = v.sec ? [v.sec] : only ? classes(g.id) : [],
      about = h('div.pick-about'), tell = () => { const o = hist.off.findLast((x) => x.g === g.id && seasonOf(x.t) === season) ?? last(g); if (about.dataset.on) return; about.dataset.on = 1; loadDesc(o.t).then((m) => { // what the course is, in its latest professor's words: the first lines, and the rest on demand
        if (!m[o.crn]) return; const text = descNode(m[o.crn]), all = btn('.link', 'Read all', () => { text.classList.remove('is-cut'); text.tabIndex = -1; text.focus({ preventScroll: true }); all.remove(); }); text.classList.add('is-cut');
        mountIn(about, text, h('div.pick-whose', all, h('span.muted.small', [surnames(o.prof), termLabel(o.t)].filter(Boolean).join(', ')))); requestAnimationFrame(() => { if (text.scrollHeight <= text.clientHeight + 2) { text.classList.remove('is-cut'); all.remove(); } });
      }, () => { delete about.dataset.on; }); },
      history = () => { const on = unfolded === id; name.setAttribute('aria-expanded', String(on)); record.hidden = !on; mountIn(record, on && [about, historyGrid(hist, D)]); if (on) tell(); if (on && !sizesLoaded()) loadSizes().then((ok) => ok && li.isConnected && history()); }, us = halves.map((k) => P.unitsOf({ g: k.id, crn: v.sec?.crn }, at, D)), sum = (l, k) => l.reduce((n, u) => n + u[k], 0), counted = us.filter((_, i) => fits(facts(halves[i].id)));
    const recent = !only && !g.yl && halves.length === 1 ? g.off.filter((o) => o.t >= D.terms.at(-2).code && o.u != null && (toWant || seasonOf(o.t) === season)) : [], lo = Math.min(sum(us, 'lo'), ...recent.map((o) => o.u)), hi = Math.max(sum(us, 'hi'), ...recent.map((o) => o.u2 ?? o.u)); // a section for other units is a choice too
    const units = (halves.length > 1 ? 'seminar and fieldwork, ' : '') + (g.yl?.u ? P.rangeText(g.yl.u) : P.rangeText(lo, hi)) + (g.yl ? (g.yl.u ? ' over two terms' : ' in each of two terms') : '') + (need === 'exp' && counted.length < us.length ? `, ${sum(counted, 'lo')} of them experiential` : '');
    const tooLate = () => (!need ? '' : out(v) ? outText() : q.value.trim() && late(v) ? lateText(fit()) : ''); // in the list, the heading says it
    const also = (on) => { // one class can meet this and a requirement that is still open
      if (!need || need === 'graded2' || out(v)) return ''; const or = halves.some(shared) && open0.some((i) => i.id === OTHER[need]) ? `Counts here or for ${ONE_OF[OTHER[need]]}, not both` : '', open = open0.map((i) => view().rows.find((x) => x.id === i.id) ?? i).filter((i) => (need === 'ccc' ? ['pr', 'exp'] : ['ccc']).includes(i.id) && halves.some((k) => fitsFor(i)(facts(k.id))) && (on.term ? inTime(i, on.term) : reach(hist, ahead.filter((t) => inTime(i, t)), D, r)));
      return [or, open.length && `${open.every((i) => halves.some((k) => fitsFor(i)(facts(k.id)) && steady(k, i.id))) ? 'Also counts' : 'May also count'} for ${bothOf(open)}`].filter(Boolean).join('. '); };
    const group = !need && facts(g.id).kind === 'group';
    const spare = () => { const n = group ? Math.max(0, Math.min(...['groups', 'research'].map((id) => { const i = view().items.find((y) => y.id === id); return i.need - i.have - i.planned; }))) : 99; return us[0].lo <= n ? '' : n ? `Only ${count(n, 'more unit')} of reading groups can count` : 'No more reading groups can count'; };
    const counts = () => { return need && need !== 'graded2' ? '' : countsFor(halves.map((k) => facts(k.id)), open0, D); };
    // named: the buttons below name every professor with their numbers, so the line names nobody until one is chosen. Without a requirement: how often it runs, in both semesters, so that a course that moved to the other one does not look extinct, units, exam or paper, and then the line that its card in the plan will have.
    const facts1 = (e, named) => { const who = cardLine(e ?? { g: g.id, season: r.season }, toWant ? 'room' : term, D, { bare: true }); return h('span.small', h('span', [g.yl?.from ? yearWords(g) : runsWords(hist, D), units, workFor(g, D, toWant ? { season: (e ?? r).season, prof: e?.prof } : { term, prof: e?.prof, crn: e?.crn }).text].filter(Boolean).join(', ')), who && !named && [h('span.pick-dot', '. '), h('span', who)]); };
    const line1 = () => [...(only ? [secs.length > 1 ? `${secs.length} sections` : [surnames(secs[0].prof), secs[0].m.length && meets(secs[0].m)].filter(Boolean).join(', ')] : [g.yl?.from ? yearWords(g) : runsWords(hist, D)]), units, only ? secs.length === 1 && secs[0].prof.length > 0 && lastWords(secs[0], D) : sizeOfAll(hist, toWant ? ['fall', 'spring'] : [season], D).replace(r.fall.ran + r.spring.ran === 1 ? / in \w+ \d+$/ : '', ''), gradeWords(g.id, D, { ...(only ? { term: D.next } : { season }), crn: v.sec?.crn })].filter(Boolean).join(', ');
    const soon = () => only || (!toWant && term === D.next), catches = () => (!soon() ? [] : v.sec ? catchesOf(v.sec, { D, state: store.get() }) : courseCatches(g.id, { D, state: store.get() })); // next semester: what every page says of its classes
    const inNext = (on) => on.term === D.next && (toWant || term === D.next || !!g.yl); // in the window of a later term, next semester's class says nothing of that term, but for the second half of a yearlong one
    const way_ = (on) => (inNext(on) || (need && !v.regular && v.listed) ? courseCatches(g.id, { D }).find((x) => WAYS.includes(x.k)) : null); // it stands in next semester, or next semester is the one time it is listed
    const paint = (focus) => {
      const on = status(g, r); if (v.sec && on.here && !list(D.next).some((e) => e.g === g.id && e.crn === v.sec.crn)) Object.assign(on, { here: false, done: false, text: '' }); // the other section is the one chosen
      const again = () => { const box = li.closest('dialog'), y = li.getBoundingClientRect().top; refresh(); paint(true); box.scrollTop += li.getBoundingClientRect().top - y; // the row stays where it was pressed, and its choices open below it, in sight: where the foot of the window would hide them, the list goes up by as much
        const open = li.querySelector('.pick-when'), foot = box.querySelector('.plan-pickfoot'), over = open && foot ? open.getBoundingClientRect().bottom + 12 - foot.getBoundingClientRect().top : 0; if (over > 0) box.scrollTop += Math.min(over, Math.max(0, li.getBoundingClientRect().top - q.getBoundingClientRect().bottom - 8)); };
      const l = halves.map((k) => ({ g: k.id, is: (e) => e.g === k.id, entry: { g: k.id, ...((asPaper || (halves.some(shared) && facts(k.id).req.includes(need))) && { tag: need }), ...enough(k.id) }, ...(v.sec && { crn: v.sec.crn }) })), told = (to) => (/^\d/.test(to) ? P.spanLabel(g.id, to, D) : `${WANT}, ${P.anyOf(to)}`);
      const go = (to, word = 'Moved') => { mine.add(g.id); const [t, crn] = (to ?? '').split('|'); to = t || null; if (crn) l[0].crn = crn; else if (!v.sec) delete l[0].crn; const was = view().items; undone.clear(); const u = held(); place(word === 'Added' ? l.filter((_, i) => !status(halves[i]).done) : l, to); if (u > held()) took.set(g.id, u - held()); redo(); const lost = reopened(was, view().items); if (lost) undone.set(g.id, lost.replace(/\.$/, '')); again(); announce(`${word} ${title} to ${told(to)}. ${lost}`.trim()); };
      const add = () => { pressed = performance.now(); if (x.now && !home.has(g.id)) { const w = where()(g.id); home.set(g.id, w?.room ? w.season : w?.term > D.next ? w.term : null); } go(only ? D.next : toWant ? r.season : term, 'Added'); };
      const remove = () => { pressed = performance.now(); undone.clear(); mine.delete(g.id); place(l, x.now ? home.get(g.id) : !toWant && wasWanted.has(g.id) ? r.season : null, took.get(g.id) ? giveBack(g.id, took.get(g.id)) : null); redo(); again(); announce(`Removed ${title}.`); }; // what came from the list, or from a later term, goes back there
      const alone = () => { const s = store.get(); return g.yl ? P.withoutIt(s, g.id, D) : s; }; // every term is judged as a start
      const claim = () => { for (const k of halves) { const i = list(ROOM).findIndex((e) => e.g === k.id); if (i >= 0 && facts(k.id).req.includes(need)) change(ROOM, i, (e) => { e.tag = need; }); } again(); announce(`${title} counts for ${ONE_OF[need]}.`); };
      const act = on.want && halves.some(shared) && usedElse(g.id) === OTHER[need] ? btn('', 'Count it here', claim, { 'aria-label': `Count ${title} here` }) : on.here ? btn('', 'Remove', remove, { 'aria-label': `Remove ${title}` }) : on.done || (need && out(v)) ? null : btn('', 'Add', add, { 'data-add': true, 'aria-label': `Add ${title}` });
      const now = !need && on.here ? (toWant ? P.roomOf(store.get(), D) : list(term)).find((e) => e.g === g.id) : null, hope = !need && !toWant && on.here ? hopefuls(g, term, D) : [];
      const now_ = on.here ? '' : catches().filter((x) => !WAYS.includes(x.k) && !['noexp', 'yl', 'nodrop', 'pair'].includes(x.k)).map((x) => x.text).join('. '), pre = !on.here && !soon() ? preNote({ g: g.id, t: toWant ? '999903' : term }, store.get(), D) : '', same = need ? '' : sameWords(g.id, store.get(), D), c = !toWant ? fitOf(v) : on.here && P.conflict(g.id, on.term ?? on.season, hopes.get(g.id), D), twice = need && on.term >= D.next ? (!asPaper && !inTime(fit(), on.term) ? lateText(fit()) : '') : !on.here && on.term && on.term !== term && !g.yl && !AGAIN.test(g.title) ? 'You have it already, so ask the registrar whether a second time counts' : '', warn = undone.get(g.id) ?? (now_ ? now_ : same ? same : c ? c.short : pre ? pre : !on.here && spare() ? spare() : on.term === D.next && on.here && !v.sec && !on.crn && P.sections(g.id, D.next, D).length > 1 ? `Choose a section on your ${termLabel(D.next)} schedule` : twice || tooLate());
      const when = toWant && !only && on.here && choices(title, on, { ran: (k) => hist.off.some((o) => seasonOf(o.t) === k), listed: () => P.sections(g.id, D.next, D).length > 0, clash: (k) => { const c = P.conflict(g.id, k, hopes.get(g.id), D, [], alone()), w = !c && k !== 'either' && paperOf(v, /^\d/.test(k) ? { term: k } : { season: k }); return c ?? (w?.v === 'no' ? { short: w.short } : null); }, next: (crn) => P.sections(g.id, D.next, D).length > 0 && nextCatch(g.id, { D, crn }), terms: late(v) ? ahead : early, secs: P.sections(g.id, D.next, D), best: r.season }, (k) => { go(k); li.querySelector(`[data-k="${k}"]`)?.focus(); });
      const whom = hope.length > 0 && h('div.plan-when.pick-when', { role: 'group', 'aria-label': `Professor you hope for in ${title}` }, ['', ...hope].map((p, i) => btn('', p ? [lastName(p), i === 1 ? sayEnrolled(sizeIn(g, [p], season, D).short) : sizeIn(g, [p], season, D).short, gradeWords(g.id, D, { term, prof: p })].filter(Boolean).join(', ') : 'Any professor', () => {
        store.update('plan', (s) => edit(s, term, D, (l) => { const e = l.find((x) => x.g === g.id); if (e) p ? (e.prof = p) : delete e.prof; })); p ? hopes.set(g.id, p) : hopes.delete(g.id); fits_.delete(g.id); paint(); [...li.querySelectorAll('.pick-when .btn')].find((b) => b.dataset.k === p)?.focus(); announce(p ? `Hoping for ${p}.` : 'Any professor.');
      }, { 'aria-pressed': String((now?.prof ?? '') === p), 'data-k': p })));
      mountIn(li, h('div.grow', h('strong', name), on.text && (toWant || !on.want || q.value.trim()) && [' ', h('span.tag' + (on.here || on.want ? '.pick-in' : ''), (on.here || on.want) && icon('check'), on.text)],
        need ? h('span.small', line1()) : facts1(now, hope.length > 0 && !now.prof), v.quote && h('span.small.muted', v.quote[0], h('strong', v.quote[1]), v.quote[2]), counts() && h('span.small.pick-counts', counts()), h('span.muted.small', [paperOf(v, on.here ? on : {}).short, someCount(halves, need), also(on), (way_(on) ?? catches().find((x) => WAYS.includes(x.k)))?.text ?? (soon() || inNext(on) ? '' : access(v.sec ? { ...g, off: [v.sec] } : g)), !soon() && !on.here && clinicRule(halves.map((k) => k.id), toWant ? null : term, store.get(), D), halves.every((k) => noExp(last(k))) && !need && NO_EXP, !on.here && halves.length < 2 && !/fieldwork/i.test(title) && P.partners({ g: g.id }, at, D, []).length > 0 && 'Taken together with its fieldwork'].filter(Boolean).join('. ')), warn && h('span.small.pick-misfit', warn)), act, when || whom, record);
      if (focus) (li.querySelector(':scope>.btn') ?? name).focus();
    };
    paint(); history(); rows.push(Object.assign(() => li.isConnected && paint(), { id, li, title: name, history })); return li;
  }
  // Electives the student has not chosen yet: one block of units in a term, so that the totals are right from the start. It is the same kind of entry as a class that is not in the list.
  function block() {
    const l = list(term), e = l.find(isBlock), lo = P.totalUnits(l, term, D) - (e?.u ?? 0), room_ = Math.max(e?.u ?? 1, P.HIGH - lo), { units } = view(), open_ = ahead.filter((t) => t >= D.next && P.maxUnits(list(t), t, D) < P.LOW), gap = units.need - units.have - units.planned, share = open_.includes(term) ? Math.ceil(evenly(open_.map((t) => ({ lo: P.totalUnits(list(t), t, D) })), gap)) - lo : open_.length ? 1 : gap;
    const first_ = Math.min(room_, Math.max(1, P.LOW - lo, share)), all_ = lo + first_, why = gap <= 0 ? '' : first_ === share ? (open_.length > 1 ? ` ${first_}${lo ? ` makes ${all_}` : ''} this term${lo ? ',' : ' is'} the pace that reaches ${units.need}.` : ` ${first_} ${first_ === 1 ? 'reaches' : 'reach'} ${units.need}.`) : first_ === P.LOW - lo ? ` ${first_} makes ${all_}, the least a term may have.` : ''; // the number that stands there has its reason
    const sel = h('select.input', { 'aria-label': 'Units of electives not chosen yet', onChange: () => { if (e) set(+sel.value); } }, Array.from({ length: room_ }, (_, k) => h('option', { value: String(k + 1), selected: k + 1 === (e?.u ?? first_) }, count(k + 1, 'unit'))));
    const set = (u) => { pressed = performance.now(); store.update('plan', (s) => edit(s, term, D, (y) => { const i = y.findIndex(isBlock); if (!u) y.splice(i, 1); else if (i >= 0) y[i].u = u; else y.push({ g: null, custom: UNDECIDED, kind: 'class', u }); })); const li = body.querySelector('.pick-block'), next_ = block(); li.replaceWith(next_); refresh(); next_.querySelector(u && e ? 'select' : '.btn').focus(); announce(u ? `${count(u, 'unit')} of electives in ${termLabel(term)}.` : 'Removed.'); };
    return h('li.pick-block', h('div.grow', h('strong', UNDECIDED), e && [' ', h('span.tag.pick-in', icon('check'), 'Added')], h('span.small', `Hold units until you choose.${e ? '' : why}`)), sel, e ? btn('', 'Remove', () => set(0), { 'aria-label': 'Remove electives not chosen yet' }) : btn('', 'Add', () => set(+sel.value), { 'aria-label': 'Add electives not chosen yet' }));
  }
  const had = [...P.takenMap(store.get(), D).keys()], from = toWant ? ahead : ahead.filter((t) => t >= term), points = new Map(); // as they were when the window opened, so that no row jumps when one is added
  const ordered = (l) => { if (need) return inOrder(l); const at = (v) => { const k = v.g.id; if (!points.has(k)) points.set(k, worth(v, { D, state: store.get(), season, term: toWant ? '' : term, left: from.length, had, counts: unmet.filter((i) => v.halves.some((x) => fitsFor(i)(facts(x.id)) && (!['pr', 'exp', 'ccc'].includes(i.id) || steady(x, i.id)))) })); return points.get(k); }; return [...l].sort((a, b) => a.rank[0] - b.rank[0] || at(b) - at(a) || a.title.localeCompare(b.title)); };
  const part = (title, l) => l.length > 0 && [title && h('h3', title), h('ul.plan-pick', l.map(line))];
  const fold = (key, title, l) => l.length > 0 && h('details.pick-fold', { open: folds.has(key), onToggle: (e) => { const d = e.currentTarget; d.open ? folds.add(key) : folds.delete(key); if (d.open && !d.querySelector('ul')) d.append(h('ul.plan-pick', l.map(line))); } }, h('summary', h('span', `${title} (${l.length})`), icon('down')), folds.has(key) && h('ul.plan-pick', l.map(line)));

  // What the descriptions say, as in Courses: read a moment after the typing stops, where titles may not be enough.
  const texts = { q: '', hits: [], wait: false }; let readT;
  function readTexts() {
    const text = q.value.trim(); clearTimeout(readT); Object.assign(texts, { q: text, hits: [], wait: !!text && (answerTo(text, D)?.reads ?? true) && !navigator.connection?.saveData && search.wantsDesc(text) }); if (!texts.wait) return;
    readT = setTimeout(() => search.searchDesc(D.terms.map((t) => t.code), text).catch(() => []).then((l) => { if (texts.q !== text || !body.isConnected) return; const by = new Map(); for (const x of l) if (!by.has(x.o.g)) by.set(x.o.g, x); Object.assign(texts, { hits: [...by.values()], wait: false }); if (!body.contains(document.activeElement) && !unfolded) sayHits(q, draw()); }), 300);
  }
  const suits = (v) => toWant || ((v.r.season === season || (v.r.season === 'either' && v.r[season].ran > 0)) && !fitOf(v)?.course); // does it run in this semester?
  // What the student has chosen: the courses that share a subject with it come first when there is something to go by.
  const chosen = need ? [] : [...new Set([...Object.keys(store.get().plan), D.next].flatMap((t) => list(t)).concat(P.roomOf(store.get(), D)).map((e) => e.g))].filter((g) => D.group.has(g) && !last(D.group.get(g)).req.includes('first')); let near = null;
  const related = (l) => { if (!chosen.length) return []; near ??= search.alike(chosen); const at = (v) => near(v.g.id), top = Math.max(...l.map(at)); return top > 0 ? l.map((v) => [v, at(v) / top + points.get(v.g.id)]).filter(([v]) => at(v) > top / 4).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([v]) => v) : []; };
  function draw() {
    rows = []; if (need) used = uses(); const text = q.value.trim(), w = where(), pick = (l) => l.filter((v) => !out(v) || w(v.g.id)), opt = { need, taken: (g) => { const y = w(g); return !!y && (y.taken || (!toWant && y.term < term)); } };
    let n = 0, says = ''; const more = (l) => l.length > shown && h('p', btn('', 'Show more', (e) => { const was = shown, lists = () => [...body.querySelectorAll('.plan-pick')], at = lists().indexOf(e.currentTarget.closest('p').previousElementSibling?.querySelector?.('.plan-pick') ?? e.currentTarget.closest('p').previousElementSibling); shown += 60; draw(); lists()[at]?.children[was]?.querySelector('.btn')?.focus(); }));
    if (text) { // everything that matches is in the open, and what is rarely offered still stands apart
      const ok = new Set(pool), found = search.groups(text, season) ?? [], own = need ? [] : ownMatches(text), ask = !own.length && answerTo(text, D), l = each(lines(found.filter((g) => ok.has(g)), D, { ...opt, keepAdvanced: true })), shownToo = new Set(l.flatMap((v) => (isClinic(v.g) ? [clinicKey(v.g.title)] : []))), not = new Map(), loose = search.loose(text), bySeason = (l) => [...l.filter(suits), ...l.filter((v) => !suits(v))], exact = (v) => norm(v.title) === norm(text) || norm(v.g.title) === norm(text), all = bySeason(l.filter((v) => !loose.has(v.g))), sure = [...all.filter(exact), ...all.filter((v) => !exact(v))], reg = sure.filter((v) => v.regular || v.listed || exact(v)), rare = sure.filter((v) => !reg.includes(v)), far = bySeason(l.filter((v) => loose.has(v.g)).sort((a, b) => (b.regular || b.listed) - (a.regular || a.listed)));
      const has = new Set(found), quoted = texts.q === text ? texts.hits.filter((x) => D.group.get(x.o.g) && ok.has(D.group.get(x.o.g)) && !has.has(D.group.get(x.o.g))) : [], told = bySeason(each(lines(quoted.map((x) => D.group.get(x.o.g)), D, { ...opt, keepAdvanced: true })).filter((v) => !l.some((y) => y.title === v.title)).map((v) => ({ ...v, quote: quoted.find((x) => v.halves.some((h) => h.id === x.o.g))?.quote() }))); n = l.length + own.length + told.length; if (ask && !n) says = `${ask.title}. ${ask.text}`;
      elsewhere.hidden = own.length > 0; // its row says the same
      for (const g of found) if (!ok.has(g) && !(isClinic(g) && shownToo.has(clinicKey(g.title)))) { const f = facts(g.id), why = whyNot(g, f, need, { next: only && !P.sections(g.id, D.next, D).length ? termLabel(D.next) : '' }); const k = isClinic(g) ? clinicKey(g.title) + isAdv(g) : g.id; if (!not.has(why)) not.set(why, new Map()); if (!not.get(why).has(k)) not.get(why).set(k, P.clinicName(g.title)); } // nothing that matches is left out in silence
      mountIn(body, ask && h('ul.plan-pick', h('li', h('div.grow', h('strong', ask.title), h('span.small', ask.text)), h('a.btn', { href: ask.href, ...(/^http/.test(ask.href) && { target: '_blank', rel: 'noopener' }), 'aria-label': `Open ${ask.title}`, onClick: () => /^http/.test(ask.href) || close() }, 'Open'))), own.length > 0 && h('ul.plan-pick', own.map((x) => h('li', h('div.grow', h('strong', x.title), h('span.small', KIND_LINE(x.kind))), btn('', x.kind === 'away' ? 'Choose' : 'Add', () => { close(); openCustom(term, x); }, { 'data-add': true, 'aria-haspopup': 'dialog', 'aria-label': x.kind === 'away' ? 'Choose a term away' : `Add ${x.title}` })))),
        part('', reg.slice(0, shown)), more(reg), part('Not offered regularly', rare.slice(0, shown)), more(rare), part(`Related to “${text}”`, far.slice(0, shown)), more(far), part('Mentioned in the description', told.slice(0, 15)), !n && !not.size && !(ask && !texts.wait) && h('p.pick-none', texts.wait && texts.q === text ? 'No title matches. Reading the course descriptions.' : 'No course matches. Try fewer letters.'),
        not.size > 0 && [h('h3', n ? 'Also matches, but not offered here' : 'Matches, but not offered here'), [...not].map(([why, m]) => { const t = [...m.values()]; return h('p.small.pick-not', h('strong', why), `: ${(t.length > 5 ? [...t.slice(0, 4), `${t.length - 4} more`] : t).join('; ')}.`); })]);
    } else {
      elsewhere.hidden = false; const wanted = (v) => !toWant && wasWanted.has(v.g.id), l = ordered(pick(lines(pool.filter((g) => { const y = w(g.id); if (!need && !y && sameIn(g.id, store.get(), D)) return false; return !y || mine.has(g.id) || (y.room && !(asPaper && wasWanted.has(g.id) && used.get(g.id) !== need)) || (!toWant && y.term === term) || (x.now && !y.taken && y.term !== D.next); }), D, opt))); n = l.length; if (asPaper) { const at = new Map(l.map((v) => [v, roomy(v.hist, only ? seasonOf(D.next) : '', D)])); l.sort((a, b) => at.get(a) - at.get(b)); }
      const shut = (v) => +!!nextCatch(v.g.id, { D, crn: v.sec?.crn })?.closed, all = l.filter((v) => !wanted(v)), tooLate = all.filter(late), rest = all.filter((v) => !tooLate.includes(v)), regular = (v) => v.regular && (!need || reach(v.hist, hard(), D, v.r) > 1), listed = toWant && nextOpen ? rest.filter((v) => !regular(v) && v.listed).sort((a, b) => shut(a) - shut(b)) : [], rare = rest.filter((v) => !regular(v) && !listed.includes(v)), reg = rest.filter(regular).sort((a, b) => unsure(a) - unsure(b)); // the surer ones first
      if (only) { const no = (v) => { const c = v.sec ? [v.sec] : classes(v.g.id); return c.every((o) => clashing(o).length); }, first_ = need === 'graded2' && unmet.find((i) => ['crim', 'torts'].includes(i.id)), two = (v) => !!first_ && fitsFor(first_)(facts(v.g.id)), rows_ = each(l).map((v) => [v, (no(v) || shut(v)) * 2 - two(v)]).sort((a, b) => a[1] - b[1]).map(([v]) => v), N = termLabel(D.next); // what clashes comes last, and what also meets the term's other rule comes first
        mountIn(body, part(asPaper ? `${N} classes with a paper, small ones first` : need === 'graded2' ? `Graded classes in ${N}` : `${N} classes`, rows_.slice(0, shown)), more(rows_), x.now && need !== 'graded2' && h('p', btn('.link', 'Take it in a later term', () => { close(); reopen({ need }); }))); q.hidden = l.length < 9; refresh(); return n; }
      const rank = (v) => { const x = fitOf(v); return !x ? 0 : x.course ? 2 : 1; }, like = need ? [] : related(reg.filter((v) => suits(v) && !chosen.includes(v.g.id) && !siblingOf(v.g.id, chosen, D))), here = reg.filter((v) => suits(v) && !like.includes(v)), other = reg.filter((v) => !suits(v)), name = season === 'fall' ? 'spring' : 'fall';
      if (need) here.sort((a, b) => wasWanted.has(b.g.id) - wasWanted.has(a.g.id)); // what is chosen comes first
      const main = [part(asPaper ? 'Paper courses offered regularly, small ones first' : toWant ? 'Offered regularly' : `Usually offered in ${season}`, here.slice(0, shown)), more(here)];
      mountIn(body, part(WANT, l.filter(wanted).sort((a, b) => rank(a) - rank(b) || suits(b) - suits(a))), holds && h('ul.plan-pick', block()), part('Related to what you chose', like), main,
        fold('listed', `Not offered regularly, but listed for ${termLabel(D.next)}`, need ? listed : []), fold('late', 'Too late for your first paper', [...tooLate.filter((v) => v.regular), ...tooLate.filter((v) => !v.regular)]), fold('other', `Usually offered in ${name}`, other), fold('rare', 'Not offered regularly', !need ? [...listed, ...rare] : rare));
    }
    q.hidden = !!need && !text && n < 9; refresh(); return says || n;
  }
  function refresh() {
    const tell = (text, mark) => { if (total.textContent !== text) mountIn(total, text); total.dataset.is = mark ?? ''; };
    if (!need) { if (toWant) return; const l = list(term), lo = P.totalUnits(l, term, D), hi = P.maxUnits(l, term, D); return tell(!l.length ? `No courses yet, ${P.LOW} to ${P.HIGH} units a term` : lo > P.HIGH ? `${P.rangeText(lo, hi)}, over the maximum of ${P.HIGH}` : `${P.rangeText(lo, hi).replace(/ units?$/, '')} of ${P.LOW} to ${P.HIGH} units`, lo > P.HIGH && 'over'); }
    const v = view(), i = itemOf(v) ?? item, on = (i.courses ?? []).filter((c) => c.on), off = (i.courses ?? []).filter((c) => !c.on), moves = off.length > 0 || on.some((c) => c.to?.length), up = i.lined ?? [], ok = i.status !== 'short' && !i.word, wait = ok && !i.unsure ? [] : linedUp(v.wanted, i);
    const was = JSON.stringify([...used]); used = uses(); if (JSON.stringify([...used]) !== was) for (const f of rows) f(); // one more course can change what another is used for
    const again = () => { draw(); ready(); (intro.querySelector('button') ?? close_())?.focus(); };
    tell(i.status !== 'short' && wait.length ? 'Choose a term, and your new choice counts' : ok ? i.unsure ?? 'This requirement is lined up' : covered(i) ? up.every((x) => x.may) ? `${P.clinicName(up[0].title)} may count. Not in a term yet` : 'Chosen, but not in a term yet' : i.word === 'Possible' ? `${progress(i)}. It did not count every time` : need === 'ccc' && i.by && i.courses?.length ? `Still needed by ${termLabel(i.by)}` : `Still needed: ${(up.length && gapText(i)) || (missing(i) || nameOf(i)).replace(/^One/, 'one')}`, ok && !i.unsure && 'ok');
    mountIn(intro, WHAT[need] && h('p', need === 'graded2' ? explain(WHAT[need]) : WHAT[need], asPaper && [' ', h('a', { href: SOURCES.writing.url, target: '_blank', rel: 'noopener' }, 'The registrar’s rules')]), i.sub && !i.help && h('p.pick-due', h('strong', `${i.sub}.`), asPaper && i.pen > D.next && ` Without a final grade for the first you cannot register for ${termLabel(i.pen)}.`), // what it is, then by when i.help && h('p.pick-up', i.help),
      moves ? courseList(i, (c, to) => { move(c, to); again(); }, (c) => c.i != null && c.term >= D.next && !rulesOnly && (() => { close(); openCard(c.term, c.i); })) : on.length > 0 && on.length < 7 && h('p', `${i.word === 'Possible' ? 'In your plan' : 'Counted'}: ${oneClinic(on).map((c) => `${c.label ?? c.title} (${termLabel(c.term)}, ${P.rangeText(c.u, c.hi)})`).join('; ')}.`), mark(need, i, again));
  }
  const rulesOnly = ['graded', 'graded2', 'classroom', 'afterfirst'].includes(need), close_ = () => intro.closest('dialog')?.querySelector('.dialog-head button');

  function ready() { // a paper is written for a professor, not chosen from a catalog: first the courses the student has, then a paper of its own
    if (!asPaper) return; const v = view(), s = store.get(), taken = (t, i, e) => ['pr', 'exp', 'saw', 'sp'].find((k) => k !== need && (t === ROOM ? v.wanted[i]?.[1] === k : (e.tag === k && !PAPER_IDS.includes(k)) || v.rows.find((r) => r.id === k)?.courses?.some((c) => c.on && c.term === t && c.i === i)));
    const mine = [...Object.entries(whole().plan), [ROOM, P.roomOf(s, D)]].flatMap(([t, l]) => l.map((e, i) => ({ t, i, e, r: t === ROOM ? resolve(e, termIn(e.season, at), D, e.season === 'either') : resolve(e, t, D) }))).filter(({ t, e, r }) => e.g && e.tag !== need && fits(r) && !(t !== ROOM && P.startOf(s, e.g, t, D))).map((x) => ({ ...x, late: x.t === ROOM ? late({ hist: D.group.get(x.e.g) }) : !inTime(fit(), x.t) })).sort((a, b) => a.late - b.late || (a.t < b.t ? -1 : 1));
    const u = RULES[need], isOwn = (e) => !e.g && e.tag === need, kept = P.roomOf(s, D).find(isOwn), its = (fn) => { const t = [ROOM, ...ahead].find((y) => list(y).some(isOwn)); if (t) change(t, list(t).findIndex(isOwn), fn); }, own = kept ? { season: kept.season } : { term: ahead.find((t) => list(t).some(isOwn)) }, x = [{ is: isOwn, entry: { g: null, custom: PAPER[need], kind: 'research', u, tag: need } }], title = 'a paper without a course';
    const put = (to, word) => { pressed = performance.now(); place(x, to); refresh(); ready(); announce(to ? `${word} ${title} to ${/^\d/.test(to) ? termLabel(to) : `${WANT}, ${P.anyOf(to)}`}.` : `Removed ${title}.`); (have.querySelector(`[data-k="${to}"]`) ?? have.querySelector('.pick-own>.btn')).focus(); };
    const alone = h('li.pick-own', h('div.grow', h('strong', 'A paper without a course'), (kept || own.term) && [' ', h('span.tag.pick-in', icon('check'), kept ? WANT : `In ${termLabel(own.term)}`)], h('span.small', `Supervised research, ${count(u, 'unit')}`)),
      kept || own.term ? btn('', 'Remove', () => put(null), { 'aria-label': `Remove ${title}` }) : btn('', 'Add', () => put(only ? D.next : 'either', 'Added'), { 'aria-label': 'Add A paper without a course' }), !only && (kept || own.term) && choices(title, own, {}, (k) => put(k, 'Moved')),
      (kept || own.term) && h('label.pick-prof', 'Supervising professor', h('input.input', { value: (kept ?? list(own.term).find(isOwn)).prof ?? '', maxlength: 80, autocomplete: 'off', onChange: (ev) => { const p = ev.target.value.trim(); its((e) => { p ? (e.prof = p) : delete e.prof; }); } })));
    mountIn(have, h('h3', mine.length ? 'Choose one of your classes, or write it on its own' : 'Write it on its own, or in one of the courses below'), h('ul.plan-pick.plan-have', mine.map(({ t, i, e, r, late }) => { const to = taken(t, i, e), paper = PAPER_IDS.includes(to); return h('li', h('div.grow', h('strong', r.title), h('span.muted.small', `${t === ROOM ? WANT : termLabel(t)}, ${r.year ? P.yearUnits(D.group.get(r.g), D) : P.rangeText(r.u, r.hi)}, ${r.write[need].short ? r.write[need].short.replace(/^./, (c) => c.toLowerCase()) : 'has a paper'}${to ? `. Counts for ${ONE_OF[to]}${paper ? ', and one paper meets one requirement' : ' now, and can meet only one'}` : ''}`), late && !paper && h('span.small.pick-misfit', lateText(fit()))), !paper && btn('', 'Count it', () => {
      const undo = change(t, i, (e) => { e.tag = need; if (e.u == null) Object.assign(e, enough(e.g)); }); finish(`${r.title} counts as your ${PAPER[need]}${t === ROOM || t >= D.next ? ', if the professor agrees' : ''}.`, undo); }, { 'aria-label': `Count ${r.title}` })); }), alone));
  }
  if (x.text) q.value = x.text; draw(); ready();
  close = open(need ? LONG[need] ?? nameOf(item) : `Add to ${toWant ? P.ROOM : termLabel(term)}`, h('div.stack', need && intro, have, box, !need && elsewhere, body,
    h('div.plan-pickfoot', total, btn('.primary', 'Done', () => close()))), { wide: true });
}
