// One odd class never stops an update, and never changes another class. Real catalog data is damaged in every field and in many ways, and the real build and the real data check run on it.
// EACH=1 node --test tests/unit/oddclass.test.mjs   makes one build for every single damage (several minutes). Without it they are spread over the classes of a few builds.
import test from 'node:test'; import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { mendTerm } from '../../scripts/facts.mjs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import { catchesOf, NO_EXP } from '../../site/js/lib/catches.js';

const root = fileURLToPath(new URL('../../', import.meta.url)), from = join(root, 'tests/fixtures/data'), // frozen: a new term must not fail a test
  at = { ...process.env, LAST_CHECKED: '', LAST_EXAMS: '', BUILD_DAY: '2027-01-01' };
const node = (file, env) => new Promise((done) => execFile(process.execPath, [join(root, file)], { env: { ...at, ...env }, maxBuffer: 1e8 }, (e, out, err) => done({ code: e ? e.code ?? 99 : 0, out: out + err })));
const json = async (f) => JSON.parse(await readFile(f, 'utf8')), files = (await readdir(join(from, 'raw'))).filter((f) => /^\d{6}\.json$/.test(f)).slice(-4), good = Object.fromEntries(await Promise.all(files.map(async (f) => [f.slice(0, 6), await json(join(from, 'raw', f))])));
const TERMS = Object.keys(good), NEXT = TERMS.at(-1);

/** Builds and checks a catalog in a folder of its own. */
async function build(t, raws, { outcome, check = true, edit, degree } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'yls-odd-')); t.after(() => rm(dir, { recursive: true, force: true }));
  const raw = join(dir, 'data/raw'), out = join(dir, 'out'); await mkdir(raw, { recursive: true }); await mkdir(out); await cp(join(root, 'tests/fixtures/enrollment.json'), join(out, 'enrollment.json'));
  for (const [k, r] of Object.entries(raws)) await writeFile(join(raw, k + '.json'), JSON.stringify(r)); const st = await json(join(from, 'raw/_status.json')); await writeFile(join(raw, '_status.json'), JSON.stringify({ ...st, terms: st.terms.filter((x) => raws[x.code]) })); for (const f of ['aliases', 'calendar', 'changelog', 'yls-log', 'rules']) await cp(join(from, `${f}.json`), join(dir, `data/${f}.json`));
  const first = edit && (await node('scripts/build-data.mjs', { RAW_DIR: raw, OUT_DIR: out })); if (first?.code) return first; const before = edit && (await json(join(out, 'core.json'))); await edit?.({ raw, out, data: join(dir, 'data') }); // edit: what happens to the files between one update and the next
  if (outcome) await writeFile(join(dir, 'outcome.json'), JSON.stringify(outcome));
  const env = { RAW_DIR: raw, OUT_DIR: out, OUTCOME_FILE: join(dir, 'outcome.json'), ...(degree && { DEGREE_FILE: join(dir, 'degree.json') }) }; if (degree) await writeFile(join(dir, 'degree.json'), degree); const b = await node('scripts/build-data.mjs', env); if (b.code) return b;
  const c = check ? await node('tests/data-integrity.mjs', env) : { code: 0, out: '' }; return { code: c.code, before, env, out: b.out + c.out, core: await json(join(out, 'core.json')), outcome: await json(join(dir, 'outcome.json')) };
}
const VALUES = { missing: undefined, null: null, empty: '', number: 7, 'negative number': -3, 'large number': 1e9, text: 'n/a', list: ['x', null, 4], record: { a: 1 }, yes: true, 'very long': 'Zwölf lange Worte '.repeat(4000), markup: '<b onclick="x()">Nobody &amp; <script>alert(1)</script></b>', 'broken letters': '\uFFFD\uFFFD\uFFFD', 'new word': 'Something Entirely New', control: 'A\u0000\u0007b' };
const set = (o, k, v) => { if (v === undefined) delete o[k]; else o[k] = v; }, M = { day: 'Monday', start: '10:10', end: '12:00' };
// [what, how to damage a class (c) or its exam (e)]
const DAMAGE = [
  ...Object.keys(good[NEXT].courses[0]).flatMap((k) => Object.entries(VALUES).map(([name, v]) => [`${k}: ${name}`, (c) => set(c, k, v)])),
  ...['day', 'start', 'end'].flatMap((k) => Object.entries(VALUES).map(([name, v]) => [`meeting ${k}: ${name}`, (c) => { const m = { ...M }; set(m, k, v); c.meets = [M, m]; }])),
  ...['crn', 'kind', 'desc', 'start', 'end', 'time', 'hours'].flatMap((k) => Object.entries(VALUES).map(([name, v]) => [`exam ${k}: ${name}`, (c, e) => set(e, k, v)])),
  ['the units are words', (c) => { c.uLo = 'three'; }], ['a number as text', (c) => { c.uLo = '3'; c.cap = '40'; }], ['more units than there are', (c) => { c.uLo = 300; }], ['units the wrong way round', (c) => { c.uLo = 4; c.uHi = 2; }],
  ['a time that ends before it starts', (c) => { c.meets = [{ day: 'Monday', start: '14:00', end: '10:00' }]; }], ['25 o’clock', (c) => { c.meets = [{ day: 'Monday', start: '25:00', end: '26:00' }]; }], ['a short day', (c) => { c.meets = [{ day: 'Mon', start: '10:00', end: '11:00' }]; }],
  ['CRN listed twice', (c, e, all) => { c.crn = all.find((x) => x !== c && /^\d+$/.test(x.crn)).crn; }], ['a title in other letters', (c) => { c.title = '法律 と 社会'; }], ['only a number in the title', (c) => { c.title = '101'; }], ['two hundred professors', (c) => { c.instructors = Array.from({ length: 200 }, (_, i) => `Ann Able${i}`).join(', '); }],
  ['"No Exam"', (c) => { c.evalType = 'No Exam'; }], ['"Not Open"', (c) => { c.enroll = 'Not Open to New Students'; }], ['a requirement it does not meet', (c) => { c.reqs = ['Does not count toward Experiential Unit Requirement']; }], ['not a class', (c, e, all) => { all[all.indexOf(c)] = null; }],
];
const own = (o) => { const { pair, yl, ...rest } = o; return JSON.stringify(rest); }; // the two that come from another class: its other half

test('a class with any odd fact leaves every other class as it is, and the update is published', { timeout: 60 * 60e3 }, async (t) => {
  const was = await build(t, good); assert.equal(was.code, 0, was.out); assert.equal(was.outcome.cause, null, JSON.stringify(was.outcome));
  const before = new Map(was.core.offerings.map((o) => [`${o.t}-${o.crn}`, own(o)])), size = process.env.EACH ? 1 : 120, many = Math.ceil(DAMAGE.length / size), batches = Array.from({ length: many }, (_, i) => DAMAGE.filter((_, j) => j % many === i));
  // Each batch: every damage to another class, turn about in the four terms, always the newest one when there is a single damage. No more than three unusable ones in a term.
  let n = 0; for (const batch of batches) {
    const raws = structuredClone(good), hurt = new Map(), lost = {};
    batch.forEach(([what, f], i) => {
      let k = TERMS.length - 1 - (i % TERMS.length); const fatal = /^(title|crn|CRN|only a number|not a class|status: .*number)/.test(what); if (fatal) for (let j = 0; (lost[TERMS[k]] ?? 0) >= 3; j++) { assert.ok(j < TERMS.length, 'make the batch smaller'); k = (k + 1) % TERMS.length; }
      const T = TERMS[k], r = raws[T], withExam = r.exams.map((e) => r.courses.find((c) => c?.crn === e.crn)).filter(Boolean), pool = (what.startsWith('exam ') ? withExam : r.courses).filter((c) => c && !hurt.has(`${T}-${c.crn}`) && good[T].courses.some((g) => g.crn === c.crn)), c = pool[(i * 7) % pool.length];
      if (fatal) lost[T] = (lost[T] ?? 0) + 1; const e = r.exams.find((x) => x.crn === c.crn) ?? {}; hurt.set(`${T}-${c.crn}`, what); f(c, e, r.courses); if (what === 'CRN listed twice') hurt.set(`${T}-${c.crn}`, what); // the class that had this CRN cannot be told from it
    });
    const r = await build(t, raws), say = batch.length === 1 ? batch[0][0] : ''; assert.equal(r.code, 0, `${say}\n${r.out}`);
    const now = new Map(r.core.offerings.map((o) => [`${o.t}-${o.crn}`, o]));
    for (const [id, o] of before) if (!hurt.has(id)) assert.equal(now.has(id) && own(now.get(id)), o, `${say}: ${id} changed too`);
    for (const [id, what] of hurt) { const o = now.get(id); if (!o) { assert.match(what, /^(title|crn|CRN|only a number|not a class|status: .*number)/, `${what}: the class is gone`); continue; }
      assert.ok(o.u === null || (o.u >= 0 && o.u <= 20), what); assert.ok(o.title && !/[<>\u0000]/.test(o.title + o.prof.join() + o.ev + o.en + o.req.join()), what); assert.ok([o.title, o.ev, o.en, ...o.req].every((x) => x.length <= 300), what);
      if (/^(evalType|"No Exam")/.test(what) && !/empty/.test(what)) assert.ok(o.ev || o.evc, `${what}: nothing is said about exam or paper`); if (/^(enroll:|"Not Open")/.test(what)) assert.notEqual(o.en, 'open', what); if (/^(time|a time|25|a short day|meets: (missing|null))/.test(what)) assert.ok(o.m.some((m) => !m[0]), `${what}: it reads as a class without a time`); }
    if ([...hurt].some(([id, what]) => id.startsWith(NEXT) && !now.has(id) && !/^status/.test(what))) { assert.equal(r.outcome.cause, 'items', r.out); assert.ok(r.core.left > 0, 'students are told too'); } n += batch.length;
  }
  assert.equal(n, DAMAGE.length);
});

test('two classes under one CRN: nobody can say whose it is, so neither is shown', () => {
  const [a, b] = good[NEXT].courses, x = { ...b, crn: a.crn }, run = (l) => mendTerm({ courses: l }, 1).courses.map((c) => c.title);
  for (const l of [[a, x], [x, a]]) assert.deepEqual(run(l), []); assert.deepEqual(run([a, x, a]), []); assert.deepEqual(run([a, a]), [a.title]);
});

test('too many unusable classes, no list, or another term: the whole read is wrong, and nothing is published', async (t) => {
  const spoil = (f) => { const raws = structuredClone(good); f(raws[NEXT]); return build(t, raws, { check: false }); };
  for (const [f, why] of [[(r) => { r.courses.forEach((c, i) => { if (i % 10 === 0) c.title = null; }); }, /rows are unusable/], [(r) => { r.courses = {}; }, /no list of classes/], [(r) => { delete r.courses; }, /no list of classes/], [(r) => { r.term = '202503'; }, /holds the term/]]) { const r = await spoil(f); assert.notEqual(r.code, 0); assert.match(r.out, why); }
});

test('when YLS words a fact in a new way, the site says that it does not know it, and never "no"', async (t) => {
  const raws = structuredClone(good); for (const c of raws[NEXT].courses) { c.evalType = ''; c.reqs = c.reqs.map((r) => r.replace('Counts toward Experiential Unit Requirement', 'Practice Credit')); if (c.gradeMode === 3) c.gradeMode = 1; if (c.enroll === 'Open Enrollment') c.enroll = 'Unrestricted'; }
  const r = await build(t, raws, { outcome: { ok: true, cause: null, notes: ['read'] } }); assert.equal(r.code, 0, r.out); const now = r.core.offerings.filter((o) => o.t === NEXT);
  assert.ok(now.every((o) => o.ev !== ''), 'no class reads "no exam"'); assert.ok(now.every((o) => o.gm === 0) || raws[NEXT].courses.filter((c) => c.gradeMode === 3).length, 'graded or not is unknown'); assert.ok(now.every((o) => o.unk?.includes('exp'))); assert.ok(now.some((o) => o.req.includes('x-practice-credit'))); assert.equal(r.core.labels['x-practice-credit'], 'Practice Credit'); assert.ok(now.some((o) => o.en === 'Unrestricted')); assert.ok(!now.some((o) => o.en === 'open'));
  assert.ok(['exam or paper', 'graded or credit/fail', 'experiential units'].every((x) => r.core.unsaid.includes(x)), JSON.stringify(r.core.unsaid)); assert.equal(r.outcome.cause, 'words'); assert.match(r.outcome.detail, /experiential units/); assert.ok(r.outcome.notes.includes('read')); assert.ok(r.outcome.notes.some((x) => /Practice Credit/.test(x)));
  assert.ok(r.core.offerings.filter((o) => o.t !== NEXT).every((o) => !o.unk), 'earlier terms stay as they were');
  const both = await build(t, raws, { outcome: { ok: false, cause: 'down', detail: 'No answer.', notes: [] }, check: false }); assert.equal(both.outcome.cause, 'down'); assert.equal(both.outcome.detail, 'No answer.'); assert.deepEqual(both.outcome.also.map((x) => x.cause), ['words']); assert.match(both.outcome.also[0].detail, /experiential units/);
});

test('a few classes with a label in new words: it is shown as it is, puts nothing else in doubt, and a clinic that has it never reads "does not count"', async (t) => {
  const raws = structuredClone(good), l = raws[NEXT].courses.filter((c) => c.reqs.includes('Counts toward Experiential Unit Requirement')).slice(0, 2); l[0].reqs = ['Practice Credit']; l[1].reqs = ['Counts toward Experiential Unit Requirement', 'Practice Credit'];
  const r = await build(t, raws, { check: false }); assert.equal(r.code, 0, r.out); const of = (c) => r.core.offerings.find((o) => o.t === NEXT && o.crn === c.crn);
  assert.ok(of(l[0]).req.includes('x-practice-credit')); assert.ok(of(l[1]).req.includes('exp')); assert.equal(r.core.offerings.filter((o) => o.unk).length, 0);
  const D = indexCore(r.core), says = (o) => catchesOf(o, { D, state: blank() }).some((x) => x.text === NO_EXP), clinic = { ...of(l[0]), en: 'clinic' }; assert.equal(says(clinic), false); assert.equal(says({ ...clinic, req: [] }), true);
});

const WHOLE = ['{"term":', '', 'null'], read = async (f) => readFile(f, 'utf8'), ids = (core, T) => core.offerings.filter((o) => o.t === T).map(own).sort();
test('a stored term that is damaged, gone or much shorter stays as it was published, and the newest one is still updated', { timeout: 9e5 }, async (t) => {
  const OLD = TERMS[0], crn = good[NEXT].courses.find((c) => c.status === 2).crn, fresh = async (raw) => { const r = structuredClone(good[NEXT]); r.courses.find((c) => c.crn === crn).title = 'A Title of Today'; await writeFile(join(raw, NEXT + '.json'), JSON.stringify(r)); };
  for (const [what, harm] of [...WHOLE.map((x) => [`its text is ${x || 'empty'}`, (f) => writeFile(f, x)]), ['it is gone', (f) => rm(f)], ['most of it is gone', async (f) => { const r = await json(f); r.courses = r.courses.slice(0, 60); await writeFile(f, JSON.stringify(r)); }]]) {
    const r = await build(t, good, { edit: async ({ raw }) => { await harm(join(raw, OLD + '.json')); await fresh(raw); } }); assert.equal(r.code, 0, `${what}\n${r.out}`);
    assert.deepEqual(ids(r.core, OLD), ids(r.before, OLD), what); assert.deepEqual(r.core.held, [OLD]); assert.equal(r.core.offerings.find((o) => o.t === NEXT && o.crn === crn).title, 'A Title of Today', what); assert.equal(r.outcome.cause, 'stored'); assert.match(r.outcome.detail, new RegExp(OLD));
  }
});
test('no other damaged file stops an update, and the renames are not forgotten', { timeout: 9e5 }, async (t) => {
  for (const f of ['raw/_status', 'aliases', 'calendar', 'changelog', 'yls-log', 'rules']) for (const x of f === 'aliases' ? ['{"term":', 'null'] : ['{"term":']) {
    const r = await build(t, good, { edit: ({ data }) => writeFile(join(data, f + '.json'), x) }); assert.equal(r.code, 0, `${f}: ${x}\n${r.out}`); assert.equal(r.core.offerings.length, r.before.offerings.length, f); assert.equal(r.outcome.cause, 'stored', f); assert.match(r.outcome.detail, new RegExp(f));
    if (f === 'aliases') assert.deepEqual(r.core.groups.map((g) => [g.id, g.aliases]), r.before.groups.map((g) => [g.id, g.aliases])); assert.ok(Date.parse(r.core.checkedAt) > 0);
  }
  for (const f of ['core', 'next', 'changes', 'enrollment', `desc-${NEXT}`]) { const r = await build(t, good, { edit: ({ out }) => writeFile(join(out, f + '.json'), '{"v":') }); assert.equal(r.code, 0, `${f}\n${r.out}`); assert.equal(r.core.offerings.length, r.before.offerings.length, f); }
});
test('a slip in the degree rules keeps the last good ones, and the report names it', { timeout: 9e5 }, async (t) => {
  const text = await read(join(from, 'degree-rules.json')); for (const bad of [text.slice(0, 900), text.replace(/"units"/, '"unts"'), ' ']) { const r = await build(t, good, { edit: () => {}, degree: bad }); assert.equal(r.code, 0, r.out); assert.deepEqual(r.core.degree, r.before.degree); assert.equal(r.outcome.cause, 'rulesFile'); assert.match(r.outcome.detail, /degree-rules/); }
});
test('no title breaks what classes have to do with each other, and the check notices when it is gone', { timeout: 9e5 }, async (t) => {
  const raws = structuredClone(good); raws[NEXT].courses[3].title = 'Introduction to the Regulatory State'; raws[NEXT].courses[4].title = 'International Law and Foreign Relations in Practice'; raws[NEXT].courses[5].desc = 'Prerequisites: Introduction to the Regulatory State and Administrative Law.';
  const r = await build(t, raws); assert.equal(r.code, 0, r.out); const sound = await build(t, good), was = sound.core, n = (c, k) => c.groups.filter((g) => g[k]).length; assert.ok(n(r.core, 'pre') >= n(was, 'pre') - 2 && n(was, 'pre') > 10, `${n(r.core, 'pre')} of ${n(was, 'pre')}`); assert.ok(r.core.offerings.filter((o) => o.pair).length > 20);
  const { RAW_DIR, OUT_DIR: dir } = sound.env;
  for (const f of ['core', 'next']) { const c = await json(join(dir, f + '.json')); for (const g of c.groups) for (const k of ['pre', 'rec', 'base', 'know']) delete g[k]; await writeFile(join(dir, f + '.json'), JSON.stringify(c)); }
  const c = await node('tests/data-integrity.mjs', { RAW_DIR, OUT_DIR: dir }); assert.equal(c.code, 1); assert.match(c.out, /speak of prerequisites/);
});
