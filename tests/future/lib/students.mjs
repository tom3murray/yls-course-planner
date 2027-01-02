// Saved plans carried through the years by the site's own store, audit and planning code.  node --import tests/clock.mjs tests/future/lib/students.mjs <world> <file of the students>
// One run is one day on which every student opens the site. Each has a list of what they once chose, kept apart from the site. After the site has opened their plan, all of it must still be there.
// Prints {problems, students, said: notes}. The file is {list: [{name, start, grad, raw: localStorage text, chose: [...]}]} and is written back.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { baseTitle } from '../../../scripts/titles.mjs';
const [, , world, file] = process.argv, json = (f) => JSON.parse(readFileSync(f, 'utf8')), data = (f) => join(world, 'site/data', f);
let raw = null; Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k === 'yls-planner.v1' ? raw : null), setItem: (k, v) => { if (k === 'yls-planner.v1') raw = v; } } }); globalThis.dispatchEvent ??= () => true; globalThis.addEventListener ??= () => {};
globalThis.fetch = async (url) => { const f = data(String(url).split('/data/')[1]); return existsSync(f) ? { ok: true, json: async () => json(f) } : { ok: false, status: 404 }; }; // the site's files are those of this world

const lib = (f) => import(new URL('../../../site/js/lib/' + f, import.meta.url)), { indexCore } = await lib('data.js'), S = await lib('store.js'), N = await lib('nextterm.js'), P = await lib('planops.js'), { useSizes } = await lib('sizes.js'), { audit, dueNow } = await lib('requirements.js'), { cardNotes } = await lib('plannotes.js'), { catchesOf } = await lib('catches.js'), { openNeeds } = await lib('needs.js'), { stageLine } = await lib('bids.js'), { termLabel, nextTermCode } = await lib('format.js'), { nameAll } = await lib('old.js');
const D = indexCore(json(data('core.json'))), book = json(file), problems = [], notes = [];
useSizes(json(data('enrollment.json')).terms);
let seed = +D.next + book.list.length; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, some = (l) => l[Math.floor(rnd() * l.length)];
const STRAY = /undefined|NaN|\[object|null (units|enrolled)/, clean = (x) => JSON.stringify(x, (k, v) => (v instanceof Map || v instanceof Set ? [...v] : v)) ?? '';

/** The course of an earlier choice today: whatever it is called by now, it is the one that holds most of the classes it had then, without those whose number went to another course. */
const plain = (t) => t.toLowerCase().replace(/^\W*the\b|[^a-z0-9]/g, ''), classesOf = (g) => D.group.get(g)?.offered.slice(-8) ?? [], today = (x) => { const n = new Map(); for (const id of x.classes) { if (book.reused?.includes(id)) continue; const g = D.offering.get(id)?.g; if (g) n.set(g, (n.get(g) ?? 0) + 1); } return [...n].sort((a, b) => b[1] - a[1] || (b[0] === canon(x.g)) - (a[0] === canon(x.g)))[0]?.[0] ?? null; }, canon = (g) => D.group.get(g)?.id ?? g;
function check(who, s) {
  const bad = (kind, x, more = '') => problems.push(`${who.name}: ${kind}: ${x.title} (${x.kind}, ${termLabel(x.t ?? D.next)}, chosen ${x.on})${more}`);
  for (const x of who.chose) {
    const g = today(x) ?? canon(x.g);
    if (x.kind === 'note' || x.kind === 'interest') { const m = x.kind === 'note' ? s.notes : s.interest; if (!Object.keys(m).some((k) => canon(k) === g)) bad('a saved ' + x.kind + ' is gone', x); continue; }
    if (x.t === D.next && x.kind === 'pick') { if (!S.picksOf(x.t, x.at, s).includes(x.crn)) bad('a chosen class left the schedule', x); else if (!D.offering.has(`${x.t}-${x.crn}`)) notes.push('a chosen class was canceled'); else if (book.reused?.includes(`${x.t}-${x.crn}`) && !D.group.get(D.offering.get(`${x.t}-${x.crn}`).g).off.some((o) => o.id !== `${x.t}-${x.crn}` && x.classes.includes(o.id)) && plain(baseTitle(D.offering.get(`${x.t}-${x.crn}`).title)) !== plain(baseTitle(x.title))) s.sched[x.t].other?.[x.crn] ? notes.push('a number was given to another course, and the Schedule tab asks') : bad('the number of a chosen class now stands for another class, and nothing says so', x, `, now ${D.offering.get(`${x.t}-${x.crn}`).title}`); continue; }
    const l = [...N.entriesOf(s, x.t, D), ...(x.t < D.next ? P.askedIn(s, x.t, D) : [])], here = l.some((e) => e.g && (canon(e.g) === g || (x.crn && e.crn === x.crn))); // a class that got a new title is still the class that was chosen
    if (x.kind === 'pick' && x.t < D.next) { if (x.at || book.reused?.includes(`${x.t}-${x.crn}`) && D.offering.get(`${x.t}-${x.crn}`).title !== x.title) continue; if (!here) bad('a class that was taken is not in the finished term', x); else if (!s.sched[x.t]?.done) bad('a finished term is not marked as taken', x); continue; }
    if (x.kind === 'plan' && x.t < D.next) { if (!here && !S.picksOf(x.t, undefined, s).length) bad('a planned course is gone from a finished term without a schedule', x); continue; } // once there was a schedule, a planned course that was not on it was not taken
    if (x.kind === 'plan' && !here) { const on = S.onNext(s); if (Object.values(s.sched[D.next]?.other ?? {}).some((o) => canon(o) === g)) notes.push('a number was given to another course, and the Schedule tab asks'); else if (l.some((e) => e.g === x.g)) notes.push('the only class of a planned course became another course, and the plan keeps the name it had'); else if (S.picksOf(D.next, undefined, s).some((c) => !D.offering.has(`${D.next}-${c}`) && canon(s.sched[D.next].g?.[c]) === g)) notes.push('the class of a planned course was canceled, and the Schedule tab says so'); else if (!on.has(g)) bad('a planned course is gone', x); } // on next semester's schedule it leaves its later term, by design
  }
  for (const [t, l] of Object.entries(s.plan)) for (const e of l) if (e.g && !D.group.has(e.g) && !D.old?.has(e.g)) if (e.crn && t < D.next && D.term.has(t) && !D.offering.has(`${t}-${e.crn}`)) notes.push('a class was canceled, the student never took it off, and the finished term asks about it'); else problems.push(`${who.name}: a course of ${termLabel(t)} has no name any more: ${e.g}`);
}
/** Everything My plan and the Schedule page ask of the planning code. It may not fail or print a hole. */
function read(who, s) {
  const say = (what, x) => { const t = clean(x); if (STRAY.test(t)) problems.push(`${who.name}: ${what} says "${STRAY.exec(t.slice(0))[0]}": ${t.slice(Math.max(0, t.search(STRAY) - 80), t.search(STRAY) + 60)}`); }, tryIt = (what, fn) => { try { say(what, fn()); } catch (e) { problems.push(`${who.name}: ${what} fails: ${e.message} ${e.stack.split('\n')[1]?.trim().replace(/\(?file:.*\/site/, '(site') ?? ''}`); } };
  tryIt('the audit', () => { const a = audit(s, D); return [a.items.map((i) => [i.title, i.text, i.need, i.have, i.planned]), a.terms, a.notes, a.headline, dueNow(s, D, a)]; }); tryIt('what is still needed', () => openNeeds(s, D)); tryIt('the bidding line', () => stageLine(D.next));
  const terms = P.termCodes(s, D); for (const t of terms) tryIt(`the cards of ${termLabel(t)}`, () => { const l = N.entriesOf(s, t, D); return [P.termUnits(s, t, D).lo, l.map((e) => [P.titleOf(e, D), cardNotes(e, t, s, D), e.g && D.group.has(e.g) && t > D.next && P.conflict(e.g, t, e.prof, D, terms.filter((x) => x > D.next), s)])]; });
  for (const crn of S.picksOf(D.next, undefined, s)) { const o = D.offering.get(`${D.next}-${crn}`); if (o) tryIt('the notes of a class', () => catchesOf(o, { D, state: s, html: '' }).map((x) => x.text)); }
}
/** What a student does on a visit: a schedule for next semester, two courses for later terms, a note and a mark. */
function choose(who, day) {
  const { start, grad } = who; if (D.next < start || D.next > grad) return; const now = D.offerings.filter((o) => o.t === D.next && !o.hid && !o.req.includes('first')), add = (x) => who.chose.push({ on: day, title: D.group.get(x.g)?.title ?? x.g, ...x });
  const have = (g) => who.chose.some((x) => canon(x.g) === canon(g));
  if (!S.picksOf(D.next).length && !who.chose.some((x) => x.t === D.next && x.kind === 'pick')) for (const at of [0, 1]) for (let k = 0; k < (at ? 1 : 4); k++) { const o = some(now); if (have(o.g)) continue; S.togglePick(D.next, o.crn, at); add({ kind: 'pick', t: D.next, crn: o.crn, at, g: o.g, classes: classesOf(o.g) }); }
  for (let t = nextTermCode(D.next), k = 0; t <= grad && k < 3; t = nextTermCode(t), k++) if (!who.chose.some((x) => x.t === t)) for (let n = 0; n < 2; n++) { const g = some(D.groups); if (have(g.id) || g.yl) continue; S.update('plan', (s) => N.edit(s, t, D, (l) => { l.push({ g: g.id }); })); add({ kind: 'plan', t, g: g.id, classes: classesOf(g.id) }); }
  const g = some(D.groups); if (!have(g.id)) { S.setNote(g.id, 'Ask around about this one.'); add({ kind: 'note', g: g.id, classes: classesOf(g.id) }); } const i = some(D.groups); if (!have(i.id)) { S.update('interest', (s) => { s.interest[i.id] = 'want'; }); add({ kind: 'interest', g: i.id, classes: classesOf(i.id) }); }
}
const day = (process.env.TEST_DAY ?? '').slice(0, 10);
for (const who of book.list) {
  raw = who.raw ?? JSON.stringify({ ...S.blank(), profile: { start: who.start, grad: who.grad, joint: false } });
  try { S.replaceAll(S.migrate(JSON.parse(raw))); S.useCatalog(D); S.update('open', (s) => N.settle(s, D)); const plans = S.plansOf().list.flatMap((x) => Object.entries(x.plan ?? {})); await nameAll(D, plans.flatMap(([, l]) => l.filter((e) => !e.custom).map((e) => e.g)).concat(Object.keys(S.get().interest)), plans.map(([t]) => t)); /* as views/plan.js does */ } catch (e) { problems.push(`${who.name}: the saved plan does not open: ${e.message}`); continue; }
  check(who, S.get()); read(who, S.get()); choose(who, day); read(who, S.get()); check(who, S.get());
  S.get(); who.raw = raw;
}
writeFileSync(file, JSON.stringify(book)); console.log(JSON.stringify({ problems: [...new Set(problems)], students: book.list.length, notes: [...new Set(notes)] }));
