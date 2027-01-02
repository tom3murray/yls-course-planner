// "Nothing blocks graduation" and "Everything you need is planned" are said only of a plan that keeps every rule of the Bulletin, by a second reading of it that shares no code with the audit.
// Bulletin of Yale Law School, Academic Requirements and Options, read January 2, 2027: bulletin.yale.edu/bulletins/law/academic-requirements-and-options
import test from 'node:test'; import assert from 'node:assert/strict'; import './known.mjs'; import { onDay } from '../onday.mjs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js';
import { audit } from '../../site/js/lib/requirements.js'; import { progress, reqsView } from '../../site/js/components/reqs.js'; import { lookOf } from '../../site/js/lib/rules.js';

const T = ['202403', '202501', '202503', '202601', '202603', '202701'], PAST = T.slice(1, 5), LAST = '202701';
// Every class runs in every term with the same marks, so that nothing is uncertain but what the test means to be.
const KINDS = { crim: { u: 4, req: ['crim'] }, ethics: { u: 2, req: ['pr'] }, ethics1: { u: 1, req: ['pr'] }, sim: { u: 3, req: ['exp'] }, both: { u: 3, req: ['pr', 'exp'] }, culture: { u: 2, req: ['ccc'] }, g1: { u: 2 }, g2: { u: 3 }, g3: { u: 4 }, g4: { u: 3 }, g5: { u: 4 }, g6: { u: 3 }, g7: { u: 2 }, g8: { u: 4 }, g9: { u: 4 }, g10: { u: 4 }, g11: { u: 4 }, g12: { u: 3 }, g13: { u: 2 }, g14: { u: 3 }, g15: { u: 4 }, g16: { u: 4 }, p1: { u: 3, ev: 'Paper Required' }, p2: { u: 2, ev: 'Paper Required' }, cf1: { u: 3, gm: 3 }, cf2: { u: 2, gm: 3 }, 'Bail: Directed Research': { u: 2 }, 'Torts Theory: Directed Research': { u: 4 }, rg1: { u: 1, gm: 3, req: ['rg'] }, rg2: { u: 1, gm: 3, req: ['rg'] } };
const ids = Object.keys(KINDS), world = (next) => { const t_ = T.filter((t) => t <= next); return indexCore({ next, terms: t_.map((code) => ({ code })), offerings: t_.flatMap((t) => ids.map((g, i) => ({ id: `${t}-${i}`, crn: String(i), t, g, title: g, en: 'open', ev: 'Exam Required', gm: 1, req: [], prof: [], m: [], ...KINDS[g] }))), profs: [], groups: ids.map((id) => ({ id, title: id })) }); }, D = world(LAST), EARLIER = world('202603'); // in the last term, and with two terms to go
const me = (plan) => { const s = blank(); Object.assign(s.profile, { start: '202403', grad: LAST }); s.plan = structuredClone(plan); for (const t of PAST) s.plan[t] ??= []; return s; };
const look = (plan, D_ = D) => { const s = me(plan), a = audit(s, D_), v = reqsView(s, D_); return { ...a, sum: v.sum, green: a.headline?.tone === 'ok', get: (id) => a.items.find((i) => i.id === id) }; };
const own = (custom, kind, u, x) => ({ custom, kind, u, ...x });

/** The second reading. A plan of a student who started in Fall 2024 and took Torts in the first term, and for whom the terms of `coming` are still ahead. -> the rules it does not keep. */
function breaks(plan, coming = [LAST]) {
  const all = Object.entries(plan).flatMap(([t, l]) => l.map((e) => ({ t, ...e, ...(e.g ? { ...KINDS[e.g], title: e.g } : { title: e.custom }) }))), no = [], has = (x, k) => !!x.req?.includes(k), add = (l) => l.reduce((n, x) => n + x.u, 0), is = (...k) => (x) => k.includes(x.kind), rg = (x) => has(x, 'rg'), later = all.filter((x) => x.t !== T[0]), dir = (x) => /Directed/.test(x.title), intensive = (x) => /Intensive/.test(x.title), paper = (x) => !rg(x) && !['student', 'outside', 'reading'].includes(x.kind), graded = (x) => (x.g ? x.gm !== 3 || x.tag === 'saw' : intensive(x) || x.gr === 'g' || x.kind === 'outside' || (x.tag === 'saw' && paper(x)));
  const sup = (x) => is('research', 'reading')(x) && !intensive(x), worst = (l) => { const over = (f, n) => Math.max(0, add(l.filter(f)) - n), groups = Math.min(4, add(l.filter(rg))); return add(l) - over(rg, 4) - Math.max(0, groups + add(l.filter((x) => sup(x) || dir(x))) - 10) - over(is('student'), 5) - over(is('outside'), 12); }; // directed research counted against the student
  if (17 + worst(later) < 83) no.push('83 units'); if (17 + add(later.filter((x) => x.g && !rg(x) && !dir(x))) < 64) no.push('64 in class');
  if (later.filter(graded).reduce((n, x) => n + (intensive(x) ? Math.min(3, x.u) : x.u), 0) < 51) no.push('51 graded'); if (add(all.filter((x) => x.t === T[1] && graded(x))) < 9) no.push('9 graded in the second term');
  if (!later.some((x) => has(x, 'crim'))) no.push('criminal law'); if (!later.some((x) => has(x, 'ccc'))) no.push('second experience');
  // One course for one of the four: every way to place those that could go either way.
  const saw = later.filter((x) => x.tag === 'saw' && x.u >= 3 && paper(x)), sp = later.filter((x) => x.tag === 'sp' && x.u >= 2 && paper(x)); if (!saw.length) no.push('SAW'); if (!sp.length) no.push('Substantial Paper'); if (![...saw, ...sp].some((x) => x.t < '202603')) no.push('a paper in time');
  const free = later.filter((x) => !x.tag && (has(x, 'pr') || has(x, 'exp'))); let ok = false; for (const pr of free.filter((x) => has(x, 'pr') && x.u >= 2)) ok ||= add(free.filter((x) => x !== pr && has(x, 'exp'))) >= 6; if (!ok) no.push('ethics and 6 experiential units, each from its own course');
  for (const t of coming) { const l = all.filter((x) => x.t === t), by = {}; for (const x of l.filter((y) => sup(y))) by[x.prof ?? ''] = (by[x.prof ?? ''] ?? 0) + x.u; const n = add(l); if (n < 12 || n > 16) no.push('12 to 16');
  if (add(l.filter((x) => sup(x) || (dir(x) && l.some(sup)))) > 6) no.push('6 of supervised work'); if (add(l.filter((x) => is('reading')(x))) > 3) no.push('3 of reading'); if (Object.values(by).some((u) => u > 3)) no.push('3 with one professor'); if (t === LAST && l.some(intensive)) no.push('an Intensive Semester in the last term'); if (l.filter(is('outside')).length > 1) no.push('two outside courses'); if (l.some(intensive) && all.some((x) => x.t < t && intensive(x))) no.push('a second Intensive Semester'); }
  return no;
}
// A plan that keeps every rule: 17 + 14 + 14 + 14 + 13, and 9 in the last term, to which each test adds.
const SAFE = { 202403: [own('First term', 'class', 17)], 202501: [{ g: 'crim' }, { g: 'g3' }, { g: 'g2' }, { g: 'p1', tag: 'saw' }], 202503: [{ g: 'g5' }, { g: 'g8' }, { g: 'sim' }, { g: 'g4' }], 202601: [{ g: 'both' }, { g: 'ethics' }, { g: 'g6' }, { g: 'g1' }, { g: 'culture' }, { g: 'p2', tag: 'sp' }], 202603: [{ g: 'g7' }, { g: 'g9' }, { g: 'cf1' }, { g: 'g10' }] };
const last = (...l) => structuredClone({ ...SAFE, 202701: [{ g: 'g11' }, { g: 'g12' }, { g: 'g13' }, ...l] }), GOOD = () => last({ g: 'g14' }, { g: 'cf2' });

test('a last term that the Bulletin does not allow is never called free of trouble, and the reason stands there', onDay('2027-01-02', async () => {
  const fine = look(GOOD()); assert.deepEqual(breaks(GOOD()), []); assert.ok(fine.green, fine.headline?.text); assert.match(fine.sum, /^Everything you need is planned/);
  for (const [l, why] of [[[own('Intensive Semester', 'research', 5)], /never in the last/], [[own('Reading with Koh', 'reading', 6)], /3 units of supervised reading/], [[{ g: 'g15' }, { g: 'g16' }], /over the 16-unit maximum/], [[own('A', 'research', 4, { gr: 'g', prof: 'Amar' })], /one professor/], [[own('Som', 'outside', 3), own('Art', 'outside', 2)], /only one course outside/], [[own('A', 'research', 3, { gr: 'g', prof: 'Amar' }), { g: 'Torts Theory: Directed Research' }], /directed research or reading counts/]]) {
    const a = look(last(...l)); assert.equal(a.headline.tone, 'warn', String(why)); assert.match(a.headline.text, why); assert.doesNotMatch(a.sum, /^Everything/); assert.match(a.sum, /may break a rule|is over 16/);
  }
}));
test('what a student marks as experiential is their word: Check, and never Done', onDay('2027-01-02', async () => {
  const plan = GOOD(); plan['202503'] = plan['202503'].map((e) => (e.g === 'sim' ? { g: 'g15', tag: 'exp' } : e)); const a = look(plan), i = a.get('exp'); assert.equal(i.status, 'done'); assert.equal(progress(i), 'Check'); assert.equal(lookOf(i), 'check'); assert.match(i.text, /does not list it for this/); assert.ok(!a.green); assert.match(a.headline.text, /experiential units count/);
  assert.equal(look(GOOD()).get('exp').word, undefined, 'the catalog lists these');
}));
test('directed research counts as a class, and the doubt is said only where something hangs on it', onDay('2027-01-02', async () => {
  const calm = look(last({ g: 'g14' }, { g: 'Bail: Directed Research' })); assert.equal(calm.get('research').unsure, undefined); assert.equal(calm.get('classroom').unsure, undefined); assert.ok(calm.green, calm.headline.text);
  const plan = last({ g: 'Torts Theory: Directed Research' }); plan['202503'] = [...plan['202503'], own('A', 'research', 2, { gr: 'g', prof: 'Amar' })]; plan['202601'] = [...plan['202601'], own('B', 'research', 2, { gr: 'g', prof: 'Koh' })]; plan['202603'] = [...plan['202603'], own('C', 'research', 3, { gr: 'g', prof: 'Gluck' })];
  const a = look(plan); assert.match(a.get('research').unsure, /^1 over if directed research counts too$/); assert.equal(a.get('research').status, 'info');
}));
test('thousands of random plans: “nothing is missing” is said of those that keep every rule, and of no others', onDay('2027-01-02', async () => {
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); }, pick = (l) => l[rnd(l.length)]; let green = 0;
  const OWN = [() => own('Work ' + rnd(99), 'research', 1 + rnd(4), { prof: pick(['Amar', 'Koh']), gr: pick(['g', 'cf', undefined]) }), () => own('Reading ' + rnd(99), 'reading', 1 + rnd(4), { prof: pick(['Amar', 'Koh']), gr: pick(['g', 'cf']) }), () => own('Journal ' + rnd(99), 'student', 1 + rnd(3)), () => own('Course ' + rnd(99), 'outside', 2 + rnd(3)), () => own('Intensive Semester', 'research', 6)];
  for (let k = 0; k < 6000; k++) { const two = k % 2 > 0;
    const plan = GOOD(); // changed in a few places, because a plan made of nothing but chance keeps no rule
    for (let n = 1 + rnd(5); n > 0; n--) { const t = pick(T.slice(1)), l = plan[t], i = rnd(l.length + 1), x = rnd(3) ? { g: pick(ids) } : pick(OWN)(); if (x.g && Object.values(plan).flat().some((e) => e.g === x.g)) continue; if (rnd(3) && l[i]) l.splice(i, 1, { ...x, ...(rnd(4) ? {} : { tag: pick(['saw', 'sp']) }) }); else if (rnd(2)) l.splice(i, 1); else l.push(x); }
    const a = await onDay(two ? '2026-08-20' : '2027-01-02', () => look(plan, two ? EARLIER : D))(), no = breaks(plan, two ? ['202603', LAST] : [LAST]), ok = !no.length; if (a.green) green++;
    const asks = (two ? ['202603', LAST] : [LAST]).some((t) => plan[t].some((e) => e.tag)); /* a planned paper still needs a professor who agrees */ assert.ok((a.green ? ok : !ok || asks) && (ok || !/^Everything/.test(a.sum)), `${two ? 'two terms to go' : 'the last term'}: ${no.join(', ') || 'keeps every rule'}. ${a.headline?.text} ${a.sum} ${JSON.stringify(plan)}`);
  }
  assert.ok(green > 300 && green < 5000, String(green));
}));
