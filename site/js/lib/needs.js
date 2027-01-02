// The one quiet line on the Schedule page: the year while it is not known, then what is due this term, and only then what the degree needs over the years. Pure, no DOM.
import { audit, dueNow, gradedGap, unitsToCome } from './requirements.js';
import { confirmed, listed } from './waiting.js';
import { missingIn, termOver } from './dates.js';
import { addOver } from './bids.js';
import { nameAll } from './old.js';
import { classChoices, clinicName, effectiveTerm, filling, halfOf, isAway, isTucked, lacksTerm, offeringOf, readNext, sections, titleOf, totalUnits, maxUnits, HIGH } from './planops.js';
import { idle, termsOf } from './store.js';
import { sound } from './catches.js';
import { counts } from './filters.js';
import { seasonOf, andList, termLabel } from './format.js';
import { RULES } from './degree.js';

const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`, NAME = { crim: 'Criminal Law', torts: 'Torts', pr: 'professional responsibility (ethics)', ccc: 'cross-cultural competency', saw: 'Supervised Analytic Writing', sp: 'Substantial Paper' };
const PLAN = { before: '', text: 'See My plan', href: '#/plan' };
/** The line in parts: [{before, text?, key?, href?}], where a part with a key or an href is a link (key: a list of its own on the Courses tab, #/next/key). [] when there is nothing to say.
 *  A part {ask} is the question for the year, which the page shows as buttons. met: good news, which stands only while nothing speaks against the schedule.
 *  It counts with audit(), like My plan, its windows and a shared plan. A student who has not said their year, but has classes, is also told what a 1L needs. */
export function openNeeds(state, D) { const off = idle(state, D.next); if (off) return off; if (termOver(D.next)) return []; // nothing of it can be changed, and My plan says what the degree still needs
  state = listed(state, D); const a = loose(state, D), b = seated(state, D).filter((x) => !a.length || !x.met); return a.length && b[0]?.before ? [...a, { ...b[0], before: ` ${b[0].before}` }, ...b.slice(1)] : [...a, ...b]; }
// What is still needed, by one rule: once the student has said where they have a seat, only confirmed seats count. Where that changes the answer, it first says how many units those make.
function seated(state, D) {
  const c = confirmed(state, D), l = degree(c?.state ?? state, D); if (!c || (!c.short && JSON.stringify(l) === JSON.stringify(degree(state, D)))) return l;
  return [{ before: `${c.text} ` }, ...l.filter((x) => !x.met)];
}
/** The same in one text, for My plan. '' while no seat is unsure. */
export const seatNeeds = (state, D) => { state = listed(state, D); const l = confirmed(state, D) ? seated(state, D) : []; return l.some((x) => x.met) ? '' : l.map((x) => x.before + (x.text ?? '')).join('').trim(); };
/** Names and units for what no list has any more, so that this page counts as My plan does. Call before openNeeds(). */
export const nameLost = ({ plan, sched }, D) => nameAll(D, Object.values(plan).flat().map((e) => !e.custom && e.g), Object.keys({ ...plan, ...sched }));
// What My plan holds for this term and the schedule cannot show, so that the two never disagree in silence: a course without a section, and one that is not listed after all.
function loose(state, D) {
  const l = readNext(state, D).filter((e) => e.g && !offeringOf(e, D.next, D)), pick = l.filter((e) => sections(e.g, D.next, D).length), lost = l.filter((e) => !D.group.has(e.g) && !e.crn), gone = l.filter((e) => D.group.has(e.g) && !pick.includes(e)), it = (x) => (x.length > 1 ? 'them' : 'it');
  const own = readNext(state, D).filter((e) => !e.g), extra = totalUnits(own, D.next, D), lo = totalUnits(pick, D.next, D), hi = maxUnits(pick, D.next, D), out = pick.map((e, i) => ({ before: i ? ' and of ' : 'Choose a section of ', text: titleOf(e, D), href: `#/course/${encodeURIComponent(e.g)}` })); if (pick.length) out.push({ before: `. My plan already counts ${pick.length > 1 ? 'their' : 'its'} ${lo === hi ? n(lo, 'unit') : `${lo} to ${hi} units`}.` });
  if (extra && totalUnits(readNext(state, D), D.next, D) > HIGH) out.push({ before: `${pick.length ? ' ' : ''}My plan also counts ${n(extra, 'unit')} of ${andList(own.map((e) => titleOf(e, D)))}.` });
  if (gone.length) out.push({ before: `${pick.length ? ' ' : ''}${andList(gone.map((e) => titleOf(e, D)))} ${gone.length > 1 ? 'are' : 'is'} ${{ yet: 'not listed yet.', sofar: 'not in the list so far. ', never: 'not offered this term. ' }[missingIn(D.next)]}` }, ...(filling(D.next, D) ? [] : [{ before: '', text: `Move ${it(gone)} in My plan`, href: '#/plan' }, { before: '.' }]));
  if (lost.length) out.push({ before: `${out.length ? ' ' : ''}${andList(lost.map((e) => titleOf(e, D)))} ${lost.length > 1 ? 'are' : 'is'} no longer in the catalog. ` }, { before: '', text: `Remove ${it(lost)} in My plan`, href: '#/plan' }, { before: '.' });
  const t = termsOf(state).filter((x) => x < D.next).at(-1), goes = (t ? effectiveTerm(state, t, D).entries : []).filter((e, _, all) => e.g && !isTucked(e, all, D) && lacksTerm(state, e.g, t, D) === D.next && sections(e.g, D.next, D).length); // begun in the term before, and its second one is not on the schedule
  if (goes.length) out.push(...goes.map((e, i) => ({ before: i ? (i === goes.length - 1 ? ' and ' : ', ') : out.length ? ' ' : '', text: halfOf(e.g, D) ? clinicName(titleOf(e, D)) : titleOf(e, D), href: `#/course/${encodeURIComponent(e.g)}` })), { before: goes.length > 1 ? ` are yearlong. Add their second term, ${termLabel(D.next)}.` : ` is yearlong. Add its second term, ${termLabel(D.next)}.` });
  return out;
}
/** How a list of what is missing this term ends: once nothing can be added any more, with the one who can still help. */
const tail = (D) => (addOver(D.next) ? '. Ask the registrar, or add what you are taking.' : '.');
const row = (l, lead, end) => l.map((x, i) => ({ ...x, before: i ? (i === l.length - 1 ? ' and ' : ', ') : lead })).concat(l.length ? { before: end } : []);
// "cross-cultural competency (...), due with your first clinic": the rule that makes it due now stands with it.
const withClinic = (i) => ` (a course on working across cultures), due with your first ${/externship/i.test(i.byTitle ?? '') ? 'externship' : 'clinic'} this term`;
function degree(state, D) {
  const shut = addOver(D.next), has = (k) => !shut && D.byTerm.get(D.next).some((o) => !o.hid && !o.req.includes('first') && counts(o, k)), writing = shut ? { href: '#/plan' } : { key: 'writing' }, link = (k, text = NAME[k], fit = '') => (fit ? { text: fit === 'either' ? 'the one of Criminal Law and Torts that you have not taken' : NAME.torts, href: '#/plan', on: (fit === 'either' && has('crim')) || (!shut && D.byTerm.get(D.next).some((o) => !o.hid && !o.req.includes('first') && /^torts-and/.test(o.g))) } : { text, ...(has(k) && { key: k }) }); // fit: which of the two first-term courses is left (lib/requirements.js). Courses has no filter for that, My plan does
  if (!state.profile?.start) {
    const ask = (l) => [...l, { before: l.length ? ' ' : '', ask: l.length ? 'Your year:' : 'See what you must take:' }];
    if (seasonOf(D.next) !== 'spring' || !state.sched?.[D.next]?.list[state.sched[D.next].active]?.picks.length) return ask([]); // in the fall a 1L chooses nothing
    const [{ start, grad }] = classChoices(D.next), l = term({ ...state, profile: { ...state.profile, start, grad } }, D, 'A 1L still needs ', link); return ask(l?.length && !l[0].met ? l : []);
  }
  const span = termsOf(state); if (!span.includes(D.next)) return []; // not here next semester
  const a = audit(state, D); if (a.blank.length) return [{ before: 'To see what you still need, ', text: `${a.open ? 'confirm' : 'add'} what you took`, href: '#/plan' }, { before: ' in your finished terms.' }];
  const own = term(state, D, 'You still need ', link, a); if (own) return own;
  const open = new Map(a.items.filter((i) => i.status === 'short').map((i) => [i.id, i])), ccc0 = open.get('ccc') /* missed: no class that is still ahead can meet it */, gap = (id) => { const i = open.get(id); return i ? i.need - i.have - i.planned : 0; }, exp = open.has('exp') && link('exp', `${n(gap('exp'), 'unit')} of hands-on (experiential) work`), papers = ['saw', 'sp'].filter((k) => open.has(k)), paper = papers.length > 0 && { ...writing, text: papers.length > 1 ? 'two papers' : NAME[papers[0]] }, req = ['crim', 'torts', 'pr'].filter((k) => open.has(k)).map((k) => link(k, NAME[k], open.get(k).fit));
  if (a.headline && span.filter((t) => !isAway(state, t)).at(-1) === D.next) { // the last semester: everything that is missing, the units too, and whether it still fits
    const u = unitsToCome(Math.max(0, gap('units')), gradedGap(open.get('graded'))), l = [u && { text: u }, gap('units') <= 0 && gap('classroom') > 0 && { text: `${n(gap('classroom'), 'more unit')} in regular classes` }, ...req, exp, ccc0 && (ccc0.missed ? { text: NAME.ccc } : link('ccc')), paper, ...a.items.filter((i) => i.added && i.status === 'short').map((i) => ({ text: i.title, href: '#/plan' }))].filter(Boolean);
    return l.length ? [...row(l, 'To graduate this term you still need ', a.headline.over ? `. That is more than fits under the ${RULES.max}-unit limit. ` : tail(D)), ...(a.headline.over ? [PLAN] : [])] : a.headline.tone === 'ok' && sound(state, D) === true ? [{ ...PLAN, before: 'Nothing blocks graduation this term. ', met: true }] : [];
  }
  const now = dueNow(state, D, a).items, paperDue = now.find((i) => i.id === 'writingdeadline'), due = !paperDue?.passed && paperDue, missed = paperDue?.passed && paperDue.status === 'short' && paperDue.pen >= D.next && !addOver(paperDue.pen) && paperDue, ccc = now.find((i) => i.id === 'ccc' && i.status === 'short');
  const out = [...(ccc ? [{ before: 'You still need ', ...link('ccc') }, { before: `${withClinic(ccc)}.` }] : []), ...(due ? [{ before: `${ccc ? ' ' : ''}Finish `, ...writing, text: 'one of your two papers' }, { before: ` by ${due.due}.` }] : []),
    ...(missed ? [{ before: `${ccc ? ' ' : ''}One of your `, ...writing, text: 'two papers' }, { before: ` was due by ${missed.due}. Without it you cannot register for ${termLabel(missed.pen)}, so ask the registrar.` }] : [])];
  if (shut) return out; // what can wait is planned in My plan, and no class of this term can be added for it
  return [...out, ...row([...req, exp, !ccc && ccc0 && !ccc0.missed && link('ccc')].filter((x) => x?.key || x?.on).concat(paper && !due && !missed ? paper : []), out.length ? ' Your degree also needs ' : 'Your degree still needs ', '.')];
}
// For a student whose second term is next: its own rules, and once they are met that it is so. null for anyone else.
function term(state, D, lead, link, a = audit(state, D)) {
  const { second, items, met, text } = dueNow(state, D, a); if (!second) return null; const later = !addOver(D.next) && a.items.find((i) => ['crim', 'torts'].includes(i.id) && i.status === 'short'); if (met && !later) return [{ ...PLAN, before: `${text} `, met: true }];
  const open = items.filter((i) => i.status === 'short'), g = open.find((i) => i.id === 'graded2'), ccc = open.find((i) => i.id === 'ccc');
  const l = [g && { text: `${n(g.need - g.have - g.planned, g.have + g.planned ? 'more graded unit' : 'graded unit')} (not credit/fail)` }, ccc && link('ccc')].filter(Boolean);
  if (!l.length) return later ? [{ before: lead, ...link(later.id, NAME[later.id], later.fit) }, { before: ', now or later.' }] : [];
  return [...row(l, lead, `${ccc ? withClinic(ccc) : ' this term'}${later ? '' : tail(D)}`), ...(later ? [{ before: ', and ', ...link(later.id, NAME[later.id], later.fit) }, { before: ' now or later.' }] : [])];
}
