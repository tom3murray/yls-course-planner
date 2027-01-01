// The one place to add a course to the plan. Opened from a degree requirement or from "Want to take", it asks which course, never when: the course
// goes on "Want to take", in the semester that suits it. Opened from a term, it adds to that term. Loaded when first opened from views/plan.js.
import { h, icon, toast, announce, mountIn } from '../lib/dom.js';
import { termLabel, seasonOf, lastName, andList, nextTermCode } from '../lib/format.js';
import * as P from '../lib/planops.js';
import { regularity, regularWords, seasonChance } from '../lib/regular.js';
import { resolve, steady, RULES, PAPERS, ONE_OF } from '../lib/requirements.js';
import { whoIn } from '../lib/usual.js';
import { loadSizes, sizesLoaded } from '../lib/sizes.js';
import { teachers } from '../lib/profhist.js';
import { historyGrid } from './history.js';
import { sayEnrolled } from './addplan.js';
import { nameOf, progress, reqsView, courseList, missing, fitsFor, gapText, covered, clinicKey, openTerms, inTime, reach, lateText, PAPER_IDS } from './reqs.js';
import { subscribe } from '../lib/store.js';
export { FITS } from './reqs.js';
let seen = null; subscribe(() => { seen = null; }); // the checklist, worked out once after each change

const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const WANT = 'Want to take', SEASON = { fall: 'Fall', spring: 'Spring', either: 'either semester' };
// The course a requirement is about, by title, comes before others that also happen to count.
const ABOUT = { pr: /professional responsib|ethics|legal profession\b/i, crim: /^(criminal law|torts and)/i, torts: /^torts and/i, ccc: /cross-cultural|\brac(e|ism|ial)\b/i };
const PAPER = { saw: ['Supervised Analytic Writing', PAPERS.saw], sp: ['Substantial Paper', PAPERS.sp] };
const ALSO = { ...ONE_OF, ccc: 'cross-cultural competency' };
const LONG = { pr: 'Professional responsibility (ethics)' }; // the name students use for it
const last = (g) => g.off.at(-1), isAdv = (g) => /^advanced /i.test(g.title), isField = (g) => /fieldwork/i.test(g.title);
const isClinic = (g) => last(g).en === 'clinic' || /\bclinic\b|fieldwork/i.test(g.title) || (last(g).en === 'permission' && last(g).req.includes('exp'));

/** One line per course. A clinic's seminar and fieldwork are one line, and its advanced version waits until the first one is taken.
 *  gs: groups to show, in order. keepAdvanced: the student searched for it. taken(g id): already taken. need: a requirement id, for the order. */
export function lines(gs, D, { need = '', keepAdvanced = false, taken = () => false } = {}) {
  const by = new Map(), every = new Map(), put = (m, k, g) => (m.has(k) ? m.get(k).push(g) : m.set(k, [g]));
  for (const g of D.groups) if (g.off?.length && isClinic(g)) put(every, clinicKey(g.title) + isAdv(g), g);
  for (const g of gs) put(by, isClinic(g) ? clinicKey(g.title) + (keepAdvanced && isAdv(g) ? '|adv' : '') : g.id, g);
  return [...by.values()].map((all) => {
    const first = all.filter((g) => !isAdv(g)), l = first.length && !(all.length > first.length && first.some((g) => taken(g.id))) ? first : all.filter(isAdv), adv = isClinic(l[0]) && isAdv(l[0]);
    const lead = [...l].sort((a, b) => isField(a) - isField(b) || last(b).t.localeCompare(last(a).t) || regularity(b, D).years - regularity(a, D).years)[0];
    const other = isClinic(lead) ? (every.get(clinicKey(lead.title) + isAdv(lead)) ?? []).filter((g) => g !== lead && isField(g) !== isField(lead) && last(g).t === last(lead).t) : [];
    const halves = other.length === 1 ? [lead, other[0]].sort((a, b) => isField(a) - isField(b)) : [lead];
    // A clinic that was renamed or split keeps its record: the terms of everything under its name.
    const kin = isClinic(lead) ? every.get(clinicKey(lead.title) + isAdv(lead)) : [lead], hist = kin.length > 1 ? { ...lead, off: kin.flatMap((g) => g.off).sort((a, b) => a.t.localeCompare(b.t)) } : lead, r = regularity(hist, D);
    const about = ABOUT[need]?.test(lead.title) || (need === 'pr' && last(lead).req.includes('nybar')), narrow = need !== 'exp' && (P.NARROW.test(lead.title) || (need === 'pr' && last(lead).req.includes('exp')));
    return { g: lead, hist, halves, title: halves.length > 1 ? lead.title.replace(/:? *\b(fieldwork|seminar)$/i, '') : lead.title, r, regular: r.regular, adv, listed: last(lead).t === D.next,
      rank: [adv ? 3 : about ? 0 : narrow ? 2 : 1, -(P.standing(lead, D) + (P.NARROW.test(lead.title) ? 0.5 : 0))] };
  });
}
export const inOrder = (l) => [...l].sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.title.localeCompare(b.title));

/** Does a term fit a line? null, or what does not in a few words: {course: true, short: "Usually spring only"}, or {short: "Carter teaches it in spring"}. hope: the professor hoped for; else the one who has taught it most. */
export function misfit({ g, r }, term, D, hope) {
  const s = seasonOf(term), c = P.conflict(g.id, term, null, D); if (c) return seasonChance(r[s].ran, r[s].of) >= P.WEAK ? null : { course: true, short: c.short }; // a renamed clinic has the record of its older names
  const [a, b] = teachers(g, D), prof = hope ?? (a?.times > 1 && a.times > (b?.times ?? 0) ? a.name : null), p = prof && P.conflict(g.id, term, prof, D); return p ? { short: p.short } : null;
}
/** Who teaches it and how many enroll, by semester: ["Fall: Gideon Yaffe, 45 to 82 enrolled", "Spring: …"], from the one rule in lib/usual.js. hist: the record of a renamed clinic, for a semester that its newest name has not run in. */
export function bySemester(g, D, hist = g) {
  const say = (s) => {
    const w = whoIn(g, s, D) ?? whoIn(hist, s, D); if (!w) return ''; const names = (x) => (x.names.length > 3 ? `${lastName(x.names[0])} and ${x.names.length - 1} others` : andList(x.names.length === 1 && w.people.length === 1 ? x.names : x.names.map(lastName)));
    const who = w.kind === 'many' ? 'several professors' : w.people.length ? (w.word ? `${w.word.toLowerCase()} ${w.people.map((x) => (x.names.length > 1 ? names(x) : lastName(x.names[0])))}` : w.people.map(names).join(w.kind === 'unclear' ? ' or ' : '; ')) : 'professor not known';
    if (w.kind === 'listed' && w.people.length > 1) return `${termLabel(D.next)}: ${sayEnrolled(w.people.map((x) => [names(x), x.short].filter(Boolean).join(', ')).join('; '))}`; // classes to choose between next semester, each with its own size. Named by its term, since a later year is another matter
    return `${s === 'fall' ? 'Fall' : 'Spring'}: ${[who, w.size].filter(Boolean).join(', ')}`;
  };
  return ['fall', 'spring'].map(say).filter(Boolean);
}
/** "Counted for this in 1 of its last 4 classes", for a course that YLS has not designated each time lately. '' when it is steady, or when the requirement is not a designation. */
const someCount = (halves, need) => { const l = ['ccc', 'pr', 'exp'].includes(need) ? halves.filter((g) => g.off.some((o) => o.req.includes(need))) : []; if (!l.length || l.some((g) => steady(g, need))) return ''; const { off } = l[0]; return `Counted for this in ${off.filter((o) => o.req.includes(need)).length} of its last ${off.length} classes`; };
const access = (g) => ({ permission: 'Needs the instructor’s permission', clinic: 'May need an application' })[last(g).en] ?? '';

// x: {term} from a term or from the list "Want to take" (term ROOM), or {need: requirement id}. ctx comes from views/plan.js.
export async function openPick(x, { D, store, search, open, list, ROOM, whole, dropIn, change, openCustom, sayHits, say, move, mark, nextOpen }) {
  await Promise.race([loadSizes(), new Promise((ok) => setTimeout(ok, 600))]); // enrollment decides the order, so a list that is drawn early would jump
  seen = null; const need = x.need, term = x.term ?? ROOM, toWant = term === ROOM, season = toWant ? '' : seasonOf(term), asPaper = PAPER_IDS.includes(need);
  const view = () => (seen ??= reqsView(store.get(), D)), itemOf = (v = view()) => [...v.rows, ...v.totals, ...v.settled].find((i) => i.id === need), item = need && itemOf(), fits = need ? fitsFor(item, need) : () => true;
  const at = toWant ? nextTermCode(D.next) : term, facts = (g) => resolve({ g }, at, D), where = () => P.whereIn(store.get(), D);
  const pool = D.groups.filter((g) => g.off?.length && (['crim', 'torts'].includes(need) || !last(g).req.includes('first')) && fits(facts(g.id)));
  // A paper that comes after the date of the first one can still be the second, so it is offered apart and says so. Anything else that cannot run in time is not offered.
  const ahead = openTerms(store.get(), D), fit = () => itemOf() ?? item, first = () => (asPaper ? ahead.filter((t) => inTime(fit(), t)) : ahead), split = () => asPaper && first().length > 0 && first().length < ahead.length;
  const hard = () => (asPaper ? ahead : ahead.filter((t) => inTime(fit(), t))), out = (v) => !!need && !reach(v.hist, hard(), D, v.r), late = (v) => split() && reach(v.hist, first(), D, v.r) < (v.regular ? 2 : 1);
  const outText = () => { const i = fit(), l = hard(); return !asPaper && i.by ? lateText(i) : l.length === 1 ? `Not ${D.term.has(l[0]) ? 'listed for' : 'expected in'} ${termLabel(l[0])}${ahead.length === 1 ? ', your last term' : ''}` : 'Not expected in the terms you have left'; };
  const enough = (g) => { const u = P.unitsOf({ g }, at, D), n = RULES[need]; return [...PAPER_IDS, 'pr'].includes(need) && fits(facts(g)) && n > u.lo && n <= u.hi ? { u: n } : {}; }; // a class of 2 to 3 units counts only when it is taken for enough of them
  const wasWanted = new Set(P.roomOf(store.get(), D).map((e) => e.g)); // the order stays as it was when the dialog opened
  let shown = 30, close, unfolded = null; const folds = new Set(); // unfolded: the course whose history stands under its row, one at a time
  const hopes = new Map(P.roomOf(store.get(), D).map((e) => [e.g, e.prof])), fits_ = new Map(), fitOf = (v) => { if (toWant) return null; const k = v.g.id; if (!fits_.has(k)) fits_.set(k, misfit(v, term, D, hopes.get(k))); return fits_.get(k); };
  const intro = h('div.stack'), have = h('div'), where_ = h('p.pick-up', { role: 'status' }), body = h('div.pick-body'), total = h('strong.pick-total', toWant ? null : { role: 'status' });
  const q = h('input.input', { type: 'search', placeholder: 'Course or professor', 'aria-label': 'Search courses', autocomplete: 'off', autofocus: !need, onInput: () => { shown = 30; unfolded = null; hold(() => sayHits(q, draw())); },
    onKeydown: (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (q.value.trim()) { body.querySelector('[data-add]')?.click(); q.value = ''; draw(); q.focus(); } } });

  const box = h('div.pick-q', q);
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

  // A course without a term, in the state that "Want to take" reads: state.interest, the order in prefs.room, the semester in prefs.season.
  const addToWant = (entries, when) => store.update('plan', (s) => {
    P.editRoom(s, D, (l) => { for (const e of entries) { const i = e.g ? l.findIndex((y) => y.g === e.g) : -1; i < 0 ? l.push({ ...e, season: when }) : Object.assign(l[i], e); } });
    if (when) { const p = (s.prefs.season = { ...s.prefs.season }); for (const e of entries) if (e.g) p[e.g] = when; }
  });
  const seasonIn = (g, r) => { const e = P.roomOf(store.get(), D).find((y) => y.g === g.id); return e?.season ?? store.get().prefs?.season?.[g.id] ?? r.season; };
  const isMet = () => { const i = itemOf(); return !i || i.status !== 'short' || covered(i); };
  function finish(msg, undo) { // the requirement has what it needs: back to the checklist, whose line now says so. The second half of a double click must not press what lies below
    close(); const stop = (e) => { if (e.detail > 1) { e.preventDefault(); e.stopPropagation(); } }; addEventListener('click', stop, true); setTimeout(() => removeEventListener('click', stop, true), 600);
    toast(msg, { label: 'Undo', onClick: undo });
  }
  let used = new Map(), rows = []; const uses = () => new Map(view().wanted.map(([x, job]) => [x.g, job])), usedElse = (g) => ONE_OF[need] && used.get(g) !== need && used.get(g); // a course on the list that is used for another requirement
  const status = (g, r) => { // where the course is: {text, done, want}
    if (!toWant && list(term).some((e) => e.g === g.id)) return { text: 'Added', done: true };
    const w = where()(g.id); if (!w) return {}; if (w.room) return { text: `In ${WANT}, ${SEASON[seasonIn(g, r ?? regularity(g, D))]}${usedElse(g.id) ? `. Counts for ${ONE_OF[usedElse(g.id)]}` : ''}`, done: toWant, want: true };
    return { text: `${w.taken ? 'Taken in' : 'In'} ${termLabel(w.term)}`, done: toWant && !w.taken };
  };
  function line(v) {
    const { g, halves, title, r, hist } = v, li = h('li', { onClick: (e) => { const on = e.target.closest('.pick-name'); if (e.target.closest('.btn,a,.pick-hist') || (!on && String(getSelection()))) return; unfold(g.id, li); name.focus({ preventScroll: true }); } }),
      name = h('button.pick-name', { type: 'button' }, title, icon('down')), record = h('div.pick-hist'), bad = fitOf(v), said = bySemester(g, D, hist), here = said.filter((t) => !toWant && t.startsWith(season === 'fall' ? 'Fall' : 'Spring')), // a term asks about its own semester; the history has the other
      history = () => { const on = unfolded === g.id; name.setAttribute('aria-expanded', String(on)); record.hidden = !on; mountIn(record, on && historyGrid(hist, D)); if (on && !sizesLoaded()) loadSizes().then((ok) => ok && li.isConnected && history()); }, us = halves.map((k) => P.unitsOf({ g: k.id }, at, D)), sum = (l, k) => l.reduce((n, u) => n + u[k], 0), counted = us.filter((_, i) => fits(facts(halves[i].id)));
    const units = (halves.length > 1 ? 'seminar and fieldwork, ' : '') + P.rangeText(sum(us, 'lo'), sum(us, 'hi')) + (need === 'exp' && counted.length < us.length ? `, ${sum(counted, 'lo')} of them experiential` : '');
    const tooLate = () => (!need ? '' : out(v) ? outText() : q.value.trim() && late(v) ? lateText(fit()) : ''); // in the list, the heading says it
    const also = () => { // one class can meet this and a requirement that is still open
      if (!need || out(v)) return ''; const open = view().rows.filter((i) => (need === 'ccc' ? ['pr', 'exp'] : ['ccc']).includes(i.id) && i.status === 'short' && !i.missed && (!covered(i) || P.roomOf(store.get(), D).some((e) => e.g === g.id)) && halves.some((k) => fitsFor(i)(facts(k.id))) && reach(hist, ahead.filter((t) => inTime(i, t)), D, r));
      return open.length ? `Also counts for ${open.map((i) => ALSO[i.id]).join(' or ')}` : ''; };
    const paint = (focus) => {
      const on = status(g, r), again = () => { const box = li.closest('dialog'), below = li.nextElementSibling ?? li, y = below.getBoundingClientRect().top; refresh(); paint(true); box.scrollTop += below.getBoundingClientRect().top - y; }; // the rows below stay under the finger
      const add = () => {
        const entries = halves.filter((k) => !status(k).done).map((k) => ({ g: k.id, ...(asPaper && { tag: need }), ...enough(k.id) })), met = need && isMet();
        const undo = toWant ? addToWant(entries, r.season) : store.update('plan', (s) => { for (const e of entries) dropIn(term, { ...P.makeEntry(e.g, term, D), ...e })(s); });
        if (need && !met && isMet()) return finish(`Added ${title} to ${WANT}.`, undo);
        again(); if (toWant) return announce(`Added ${title} to ${WANT}, ${SEASON[r.season]}.`); // the line says so itself, and has Remove
        const c = P.conflict(g.id, term, store.get().plan[term]?.find((e) => e.g === g.id)?.prof, D); toast(`Added ${title} to ${termLabel(term)}.${c ? ` ${c.short}.` : ''}`, { label: 'Undo', onClick: () => { undo(); draw(); } });
      };
      const remove = () => {
        store.update('plan', (s) => { for (const k of halves) P.leaveRoom(s, k.id, D); }); again(); announce(`Removed ${title}.`);
      };
      const act = toWant && on.want ? btn('', 'Remove', remove, { 'aria-label': `Remove ${title}` }) : on.done ? (toWant ? null : btn('.plan-added', [icon('check'), 'Added'], null, { 'aria-disabled': 'true', 'aria-label': `Added ${title}` })) : need && out(v) ? null : btn('', 'Add', add, { 'data-add': true, 'aria-label': `Add ${title}` });
      mountIn(li, h('div.grow', h('strong', name), on.text && on.text !== 'Added' && (toWant || !on.want || q.value.trim()) && [' ', h('span.tag' + (on.want ? '.pick-in' : ''), on.want && icon('check'), on.text)],
        h('span.small', `${regularWords(hist, D)}, ${units}`), h('span.muted.small', [someCount(halves, need), ...(here.length ? here : said), access(g), also()].filter(Boolean).map((t) => h('span.pick-fact', t))), (bad || tooLate()) && h('span.small.pick-misfit', bad?.short ?? tooLate())), act, record);
      if (focus) (li.querySelector(':scope>.btn') ?? name).focus();
    };
    paint(); history(); rows.push(Object.assign(() => li.isConnected && paint(), { id: g.id, li, title: name, history })); return li;
  }
  const part = (title, l) => l.length > 0 && [title && h('h3', title), h('ul.plan-pick', l.map(line))];
  const fold = (key, title, l) => l.length > 0 && h('details.pick-fold', { open: folds.has(key), onToggle: (e) => { const d = e.currentTarget; d.open ? folds.add(key) : folds.delete(key); if (d.open && !d.querySelector('ul')) d.append(h('ul.plan-pick', l.map(line))); } }, h('summary', h('span', `${title} (${l.length})`), icon('down')), folds.has(key) && h('ul.plan-pick', l.map(line)));

  function draw() {
    rows = []; if (need) used = uses(); const text = q.value.trim(), w = where(), pick = (l) => l.filter((v) => !out(v) || w(v.g.id)), opt = { need, taken: (g) => !!w(g)?.taken };
    let n = 0; const more = (l) => l.length > shown && h('p', btn('', 'Show more', () => { const was = shown; shown += 60; draw(); body.querySelectorAll('.plan-pick>li')[was]?.querySelector('.btn')?.focus(); }));
    if (text) { // everything that matches is in the open, and what is rarely offered still stands apart
      const ok = new Set(pool), l = lines((search.groups(text) ?? []).filter((g) => ok.has(g)), D, { ...opt, keepAdvanced: /\badv/i.test(text) }), reg = l.filter((v) => v.regular || v.listed), rare = l.filter((v) => !v.regular && !v.listed); n = l.length;
      mountIn(body, part('', reg.slice(0, shown)), more(reg), part('Not offered regularly', rare.slice(0, 30)), !n && h('p.pick-none', need ? `No course that counts for ${nameOf(item)} matches. Try fewer letters.` : 'No course matches. Try fewer letters.'));
    } else {
      const wanted = (v) => !toWant && wasWanted.has(v.g.id), l = inOrder(pick(lines(pool.filter((g) => { const y = w(g.id); return !y || (y.room && !(asPaper && wasWanted.has(g.id) && used.get(g.id) !== need)) || (!toWant && y.term === term); }), D, opt))); n = l.length;
      const all = l.filter((v) => !wanted(v)), tooLate = all.filter(late), rest = all.filter((v) => !tooLate.includes(v)), regular = (v) => v.regular && (!need || reach(v.hist, hard(), D, v.r) > 1), listed = toWant && nextOpen ? rest.filter((v) => !regular(v) && v.listed) : [], rare = rest.filter((v) => !regular(v) && !listed.includes(v)), reg = rest.filter(regular).sort((a, b) => !!someCount(a.halves, need) - !!someCount(b.halves, need)); // the surer ones first
      const suits = (v) => toWant || ((v.r.season === season || (v.r.season === 'either' && v.r[season].ran > 0)) && !fitOf(v)?.course), rank = (v) => { const x = fitOf(v); return !x ? 0 : x.course ? 2 : 1; }, here = reg.filter(suits), other = reg.filter((v) => !suits(v)), name = season === 'fall' ? 'spring' : 'fall';
      if (need) here.sort((a, b) => wasWanted.has(b.g.id) - wasWanted.has(a.g.id)); // what is chosen comes first
      const main = [part(asPaper ? 'Paper courses offered regularly' : toWant ? 'Offered regularly' : `Usually offered in ${season}`, here.slice(0, shown)), more(here)];
      mountIn(body, part(WANT, l.filter(wanted).sort((a, b) => rank(a) - rank(b) || suits(b) - suits(a))), main,
        fold('listed', `Not offered regularly, but listed for ${termLabel(D.next)}`, need ? listed : []), fold('late', 'Too late for your first paper', [...tooLate.filter((v) => v.regular), ...tooLate.filter((v) => !v.regular)]), fold('other', `Usually offered in ${name}`, other), fold('rare', 'Not offered regularly', !need ? [...listed, ...rare] : rare));
    }
    q.hidden = !!need && !text && n < 9; refresh(); return n;
  }
  function refresh() {
    if (!need) return say(total, toWant ? '' : `${termLabel(term)} has ${list(term).length ? P.rangeText(P.totalUnits(list(term), term, D), P.maxUnits(list(term), term, D)) : 'no courses yet'}.`);
    const v = view(), i = itemOf(v) ?? item, on = (i.courses ?? []).filter((c) => c.on), off = (i.courses ?? []).filter((c) => !c.on), moves = off.length > 0 || on.some((c) => c.to?.length), up = i.lined ?? [], ok = covered(i);
    const was = JSON.stringify([...used]); used = uses(); if (JSON.stringify([...used]) !== was) for (const f of rows) f(); // one more course can change what another is used for
    const again = () => { draw(); ready(); (intro.querySelector('button') ?? close_())?.focus(); };
    say(where_, i.help || (ok ? 'Nothing more to choose here.' : up.length ? `Still needed: ${gapText(i)}.` : i.status === 'short' ? `Still needed: ${(missing(i) || nameOf(i)).replace(/^One/, 'one')}.` : i.word === 'Possible' ? `${progress(i)}. It did not count every time.` : `${nameOf(i)} is planned.`)); where_.toggleAttribute('data-ok', ok && !i.help); say(total, up.length ? `Chosen: ${andList(up.map((x) => x.title))}` : '');
    mountIn(intro, asPaper && h('p.muted', PAPER[need][1], i.sub && !i.help && ` ${i.sub}.`),
      moves ? courseList(i, (c, to) => { move(c, to); again(); }) : on.length > 0 && h('p', `${i.word === 'Possible' ? 'In your plan' : 'Counted'}: ${on.map((c) => `${c.title} (${termLabel(c.term)}, ${P.rangeText(c.u, c.hi)})`).join('; ')}.`), mark(need, i, again));
  }
  const close_ = () => intro.closest('dialog')?.querySelector('.dialog-head button');

  function ready() { // a paper is written for a professor, not chosen from a catalog: first the courses the student has, then a paper of its own
    if (!asPaper) return; const v = view(), s = store.get(), taken = (t, i, e) => ['pr', 'exp', 'saw', 'sp'].find((k) => k !== need && (t === ROOM ? v.wanted[i]?.[1] === k : e.tag === k || v.rows.find((r) => r.id === k)?.courses?.some((c) => c.on && c.term === t && c.i === i)));
    const mine = [...Object.entries(whole().plan), [ROOM, P.roomOf(s, D)]].flatMap(([t, l]) => l.map((e, i) => ({ t, i, e, r: resolve(e, t === ROOM ? at : t, D) }))).filter(({ e, r }) => e.g && e.tag !== need && fits(r)).map((x) => ({ ...x, late: x.t === ROOM ? late({ hist: D.group.get(x.e.g) }) : !inTime(fit(), x.t) })).sort((a, b) => a.late - b.late || (a.t < b.t ? -1 : 1));
    const u = RULES[need], own = P.roomOf(s, D).some((e) => !e.g && e.tag === need);
    const alone = h('li', h('div.grow', h('strong', 'A paper without a course'), h('span.muted.small', `Supervised research, ${count(u, 'unit')}. Find a professor who agrees to supervise it.`)), own ? h('span.tag.pick-in', icon('check'), `In ${WANT}`) : btn('', 'Add', () => {
      const undo = addToWant([{ g: null, custom: PAPER[need][0], kind: 'research', u, tag: need }]); finish(`Added a paper to ${WANT}.`, undo); }, { 'aria-label': 'Add A paper without a course' }));
    mountIn(have, h('h3', mine.length ? 'Write it in a course you have, or on its own' : 'Write it on its own, or in one of the courses below'), h('ul.plan-pick.plan-have', mine.map(({ t, i, e, r, late }) => { const to = taken(t, i, e), paper = PAPER_IDS.includes(to); return h('li', h('div.grow', h('strong', r.title), h('span.muted.small', `${t === ROOM ? WANT : termLabel(t)}, ${P.rangeText(r.u, r.hi)}, has a paper${to ? `. Counts for ${ONE_OF[to]}${paper ? ', and one paper meets one requirement' : ' now, and can meet only one'}` : ''}`), late && !paper && h('span.small.pick-misfit', lateText(fit()))), !paper && btn('', 'Count it', () => {
      const undo = change(t, i, (e) => { e.tag = need; if (e.u == null) Object.assign(e, enough(e.g)); }); finish(`${r.title} counts as your ${PAPER[need][0]}.`, undo); }, { 'aria-label': `Count ${r.title}` })); }), alone));
  }
  draw(); ready();
  close = open(need ? LONG[need] ?? nameOf(item) : `Add to ${toWant ? P.ROOM : termLabel(term)}`, h('div.stack', need && where_, need && intro, have, box, body, !need && h('p', btn('.link', 'Add something not listed', () => { close(); openCustom(term); })),
    h('div.plan-pickfoot', total, h('span.grow'), btn('.primary', 'Done', () => close()))), { wide: true });
}
