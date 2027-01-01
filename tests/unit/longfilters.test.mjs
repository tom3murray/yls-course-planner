import test from 'node:test'; import assert from 'node:assert/strict';
import { LONG, longFilters, countsFor, typicalSize, lastMet, metFree } from '../../site/js/lib/longfilters.js';
import { bucket, isClinic, partOfCourse } from '../../site/js/lib/filters.js';
import { isBlackLetter } from '../../site/js/lib/blackletter.js';
import { regularity, seasonChance } from '../../site/js/lib/regular.js';
import { useSizes } from '../../site/js/lib/sizes.js';
const codes = ['202303', '202401', '202403', '202501', '202503', '202601', '202603', '202701'];
const D = { next: '202701', group: new Map(), terms: codes.map((code) => ({ code })) }, O = (t, crn, g, x) => ({ id: `${t}-${crn}`, t, crn, g, title: g, prof: [], u: 3, req: [], m: [], en: 'open', ev: 'Exam Required', cap: 60, ...x });
const row = (id, off, x = {}) => { const g = { id, title: x.title ?? id, off }, r = regularity(g, D); g.fc = { fall: seasonChance(r.fall.ran, 4), spring: seasonChance(r.spring.ran, 4) }; if (!x.gone) D.group.set(id, g); return { key: id, g, latest: off.at(-1), saysWork: off.findLast((o) => o.ev) ?? off.at(-1), terms: new Set(off.map((o) => o.t)), ...x }; };
const falls = (g, x) => ['202303', '202403', '202503', '202603'].map((t, i) => O(t, `${g}${i}`, g, x)), springs = (g, x) => ['202401', '202501', '202601', '202701'].map((t, i) => O(t, `${g}s${i}`, g, x)), by = (l) => l.sort((a, b) => (a.t < b.t ? -1 : 1));
const rows = [
  row('both', by([...falls('both', { u: 4 }), ...springs('both', { u: 4 })])), row('fall', falls('fall', { ev: 'Exam and Paper Required', req: ['pr'] })), row('spring', springs('spring', { ev: 'Paper Required' })),
  row('once', [O('202403', 'o1', 'once', { ev: '', cap: 12, u: 1 })], { title: 'Reading Group: Once' }), row('first', [O('202603', 'f1', 'first', { req: ['first'] })], { first: true }),
  row('parts', [O('202403', 'p0', 'parts', { req: ['exp'] }), O('202503', 'p1', 'parts', { u: 2, ev: 'Paper Required', req: ['ccc'] }), O('202503', 'p2', 'parts', { u: 4 })]),
];
useSizes({ 202503: { fall2: [120, 130], p1: [16, 20], p2: [120, 130], both2: [30, 40] }, 202403: { fall1: [16, 20], both1: [35, 40] }, 202603: { none: [9, 9] } }); // the last: sizes of the newest term, without which the others are too old to filter by
const plan = { both: { term: '202703' }, fall: { room: true, rank: 1 }, spring: { want: true, season: 'spring' }, first: { term: '202603', taken: true } }, F = longFilters({ D, state: {}, where: (g) => plan[g] ?? null });
const ids = (f, all) => { const { yes, maybe } = F.pick(rows, { ...LONG, ...f }, all); return [yes, maybe].map((l) => l.map((r) => r.key).join(' ')); };
test.after(() => useSizes(null));
test('past days and times: the latest class of each semester decides, one class has to keep them all free, and no set time is not known', () => {
  const at = (m) => ({ m }), r = (id, off) => row(id, off), l = [
    r('moved', [O('202403', 'm1', 'moved', at([[5, 600, 700]])), O('202503', 'm2', 'moved', at([[1, 600, 700]]))]),
    r('two', [O('202503', 't1', 'two', at([[5, 840, 950]])), O('202601', 't2', 'two', at([[1, 970, 1080]]))]),
    r('unset', [O('202503', 'u1', 'unset')]), r('sections', [O('202503', 's1', 'sections', at([[5, 600, 700]])), O('202503', 's2', 'sections', at([[2, 600, 700]]))]),
  ], L = longFilters({ D, state: {}, where: () => null }), got = (f) => { const x = L.pick(l, { ...LONG, ...f }); return [x.yes, x.maybe].map((y) => y.map((z) => z.key).join(' ')); };
  assert.deepEqual(got({ off: [5] }), ['moved two sections', 'unset']); assert.deepEqual(got({ until: [960] }), ['moved two sections', 'unset']);
  assert.deepEqual(got({ off: [5], until: [960] }), ['moved sections', 'unset'], 'not Friday off in one class and the evening in another');
  assert.deepEqual(got({ off: [5], when: ['fall'] })[0].includes('two'), false, 'with Fall asked, the fall class decides');
  const n = L.tally(l, LONG); for (const v of [1, 5]) assert.equal(n.off[v] ?? 0, L.pick(l, { ...LONG, off: [v] }).yes.length, String(v));
  assert.deepEqual(lastMet(l[0].g).map((o) => o.crn), ['m2']); assert.equal(metFree(l[2].g, [5]), 1);
});
test('size groups', () => assert.deepEqual([1, 15, 16, 30, 31, 60, 61].map(bucket), ['small', 'small', 'to30', 'to30', 'to60', 'to60', 'over60']));
test('no filter: every course but the assigned first-term ones, which a search finds', () => { assert.equal(ids({})[0], 'both fall spring once parts'); assert.equal(ids({}, true)[0], 'both fall spring once first parts'); });
test('my plan: in a term or without one yet; what was taken is apart', () => { assert.deepEqual(ids({ plan: ['in'] }), ['both fall spring', '']); assert.deepEqual(ids({ plan: ['taken'] }), ['first', '']); assert.deepEqual(ids({ plan: ['out'] }), ['once parts', '']); assert.equal(ids({ plan: ['in', 'taken'] })[0], 'both fall spring first'); });
test('when: a course that runs in both seasons fits either, and "regularly" is a filter of its own', () => {
  assert.equal(ids({ when: ['fall'] })[0], 'both fall parts', 'once in four falls is not something to expect'); assert.equal(ids({ when: ['spring'] })[0], 'both spring'); assert.equal(ids({ when: ['next'] })[0], 'both spring');
  assert.equal(ids({ when: ['fall', 'spring'] })[0], 'both fall spring parts'); assert.equal(ids({ when: ['fall'], reg: true })[0], 'both fall'); assert.equal(ids({ reg: true })[0], 'both fall spring');
});
test('two values in one filter widen, two filters narrow', () => {
  assert.equal(ids({ size: ['to30', 'to60'] })[0], 'both fall parts'); assert.equal(ids({ size: ['over60'] })[0], '', 'taught once to 16 and once to 120: not regularly over 60'); assert.equal(ids({ size: ['small', 'to30', 'to60'] })[0], 'both fall once parts'); assert.equal(ids({ size: ['small', 'to30', 'to60'], units: [1, 2] })[0], 'once parts');
});
test('every section of the latest term counts, and a blank record is kept apart, never hidden', () => {
  assert.equal(ids({ units: [2] })[0], 'parts'); assert.equal(ids({ units: [4] })[0], 'both parts'); assert.deepEqual(ids({ work: ['exam'] }), ['both fall parts', 'once']); assert.deepEqual(ids({ work: ['paper'] }), ['fall spring parts', 'once']);
  assert.deepEqual(ids({ size: ['to30'] }), ['both fall parts', 'spring']); assert.deepEqual(ids({ size: ['to30'], when: ['fall'] }), ['both fall parts', ''], 'what another filter rules out stays out');
});
test('with one semester ticked, every other filter goes by the classes of that semester', () => {
  const off = by([...falls('ev', { ev: 'Paper Required', u: 2, req: ['pr'] }), ...springs('ev')]), one = [row('ev', off)]; useSizes({ 202503: { ev2: [20, 30] }, 202601: { evs2: [120, 130] } });
  const f = longFilters({ D, state: {}, where: () => null }), n = (x) => f.pick(one, { ...LONG, ...x }).yes.length;
  for (const [x, fall] of [[{ size: ['to30', 'to60'] }, 1], [{ size: ['over60'] }, 0], [{ work: ['paper'] }, 1], [{ work: ['exam'] }, 0], [{ units: [2] }, 1], [{ units: [3] }, 0], [{ req: ['pr'] }, 1]]) { assert.equal(n({ ...x, when: ['fall'] }), fall, JSON.stringify(x)); assert.equal(n({ ...x, when: ['spring'] }), 1 - fall, JSON.stringify(x)); assert.equal(n({ ...x, when: ['fall', 'spring'] }), 1); }
  assert.equal(n({ size: ['to30', 'to60'] }), 1); assert.equal(n({ size: ['over60'], work: ['paper'], when: ['fall', 'spring'] }), 0, 'it has to fit as a whole in one semester');
  assert.equal(f.tally(one, { ...LONG, size: ['over60'] }).when.fall ?? 0, 0); assert.equal(f.tally(one, { ...LONG, size: ['over60'] }).when.spring, 1);
});
test('usual class size: the middle class of one semester, so one large year is not enough and one small year does no harm', () => {
  const was = { 202303: { a0: [30] }, 202403: { a1: [21], a1b: [38] }, 202503: { a2: [81] }, 202603: { a3: [102] }, 202401: { as0: [82], as0b: [37] }, 202501: { as1: [102] }, 202601: { as2: [109] } }; useSizes(was);
  const r = row('a', by([...falls('a'), O('202403', 'a1b', 'a'), ...springs('a'), O('202401', 'as0b', 'a')])), f = longFilters({ D, state: {}, where: () => null }), n = (x) => f.pick([r], { ...LONG, ...x }).yes.length;
  assert.equal(typicalSize(r.g, 'fall', D), 38); assert.equal(typicalSize(r.g, 'spring', D), 82, 'of two in the middle the smaller'); assert.equal(typicalSize({ id: 'z', off: [] }, 'fall', D), null);
  assert.equal(n({ size: ['over60'], when: ['fall'] }), 0); assert.equal(n({ size: ['to60'], when: ['fall'] }), 1); assert.equal(n({ size: ['over60'], when: ['spring'] }), 1); assert.equal(n({ size: ['over60'] }), 1, 'one of its semesters'); assert.equal(n({ size: ['to30'] }), 0);
});
test('counts toward: the term one would go by, and "sometimes" when it varies', () => {
  assert.equal(ids({ req: ['pr'] })[0], 'fall'); assert.equal(ids({ req: ['exp'] })[0], '', 'an old class alone does not do'); assert.equal(ids({ req: ['ccc', 'pr'] })[0], 'fall parts');
  assert.deepEqual(['pr', 'ccc', 'exp'].map((k) => countsFor(D.group.get(k === 'pr' ? 'fall' : 'parts'), k)), ['yes', 'sometimes', '']);
});
test('simulations are not clinics, and directed research is not black letter', () => {
  assert.deepEqual(['Trial Practice', 'Civil Pretrial Litigation', 'Housing Clinic: Seminar', 'Health Justice Practicum'].map((title) => isClinic({ title, en: 'clinic' })), [false, false, true, true]);
  assert.equal(isBlackLetter({ id: 'x', title: 'Advanced Constitutional Law: Directed Research', off: [{ ev: '', u: 3 }] }, {}).v, false); assert.deepEqual(['Trial Practice', 'Housing Clinic: Fieldwork', 'Medical Legal Partnerships', 'Reading Group: Jurisprudence', 'Torts: Directed Research', 'Legal Theory Workshop', 'Evidence'].map((t) => partOfCourse(t, [{ title: t, en: 'open' }])), [0, 1, 1, 2, 2, 2, 0]); assert.equal(partOfCourse('Negotiation Workshop', [{ title: 'Negotiation Workshop', en: 'permission', req: ['exp'] }]), 0, 'a class with a name like a workshop');
});
test('the number beside a choice is what the choice gives by itself', () => {
  for (const f of [{}, { plan: ['in'] }, { size: ['over60'] }, { size: ['small', 'to30', 'to60'] }, { work: ['paper'], when: ['next'] }, { when: ['fall'], reg: true }, { when: ['spring'], size: ['to30', 'to60'] }, { when: ['fall', 'spring'], size: ['to30', 'to60'], work: ['exam'] }, { size: ['over60'], units: [3] }]) for (const all of [false, true]) {
    const n = F.tally(rows, { ...LONG, ...f }, all); for (const [k, v] of [['plan', 'in'], ['plan', 'taken'], ['req', 'pr'], ['when', 'fall'], ['kind', 'rg'], ['size', 'small'], ['units', 3], ['work', 'paper']]) {
      assert.equal(n[k][v] ?? 0, F.pick(rows, { ...LONG, ...f, [k]: [v] }, all).yes.length, `${JSON.stringify(f)} ${k} ${v}`);
    }
  }
});
test('"Not offered regularly" and "Credit/fail" narrow the choices beside them, and the numbers say so', async () => {
  const { readFile } = await import('node:fs/promises'), { indexCore } = await import('../../site/js/lib/data.js'), { gradeRecord } = await import('../../site/js/lib/grading.js'), L = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url))));
  const all = L.groups.map((g) => ({ key: g.id, g, latest: g.off.at(-1), terms: new Set(g.off.map((o) => o.t)), first: g.off.at(-1).req.includes('first') })), x = longFilters({ D: L, state: { plan: {}, profile: {} }, where: () => null }), yes = (f) => x.pick(all, { ...LONG, ...f }).yes;
  const rare = yes({ when: ['rare'] }); assert.ok(rare.length > 50 && rare.every((r) => !regularity(r.g, L).regular)); assert.equal(rare.length + yes({ reg: true }).length, yes({}).length, 'the two are opposites');
  const now = yes({ when: ['next', 'rare'] }); assert.ok(now.length && now.length < rare.length && now.every((r) => r.terms.has(L.next) && !regularity(r.g, L).regular));
  const cf = yes({ work: ['cf'] }); assert.ok(cf.length > 20 && cf.every((r) => /cf|some/.test(gradeRecord(r.key, L).v))); const both = yes({ work: ['paper', 'cf'] }); assert.ok(both.length && both.length < cf.length && both.every((r) => cf.includes(r)));
  for (const f of [{}, { work: ['paper'] }, { when: ['fall'] }, { req: ['exp'] }]) { const n = x.tally(all, { ...LONG, ...f }); assert.equal(n.work.cf ?? 0, yes({ ...f, work: [...(f.work ?? []), 'cf'] }).length, JSON.stringify(f)); assert.equal(n.when.rare ?? 0, yes({ ...f, when: [...(f.when ?? []), 'rare'] }).length, JSON.stringify(f)); }
});
