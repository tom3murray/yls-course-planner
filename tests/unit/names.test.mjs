// One professor, several spellings (scripts/names.mjs): the real build and the real check over two small years, then saved plans and old links.
import './known.mjs'; import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
const box = new Map(); globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
import { bareKey, nameKey, sameNames, whoIsWho } from '../../scripts/names.mjs'; import { namesOf } from '../../scraper/fields.mjs'; import { diffTerm } from '../../scripts/diff.mjs'; import { splitOf } from '../../scripts/titles.mjs'; import { judge, mend } from '../../scraper/judge.mjs';
import { indexCore } from '../../site/js/lib/data.js'; import { useSizes } from '../../site/js/lib/sizes.js'; import { lastSaid, sizeSaid, whoIn } from '../../site/js/lib/usual.js'; import { blank, follow } from '../../site/js/lib/store.js'; import { teachesHere } from '../../site/js/lib/profhist.js';
const script = (f) => fileURLToPath(new URL('../../' + f, import.meta.url)), TERMS = ['202503', '202601', '202603', '202701'];
const row = (crn, title, instructors) => ({ crn, num: crn, sec: '01', title, instructors, uLo: 3, uHi: 3, enroll: 'Open Enrollment', evalType: 'Exam Required', gradeMode: 1, honors: 1, cap: 40, showCap: true, status: 2, reqs: [], meets: [], desc: '', updated: '' });
const LONE = ['Ann Able', 'Ben Baker', 'Cleo Cole', 'Dora Diaz', 'Evan Estes', 'Fay Fox', 'Gus Gray', 'Hal Hart', 'Ida Ives', 'Jon Jay'], base = () => LONE.map((n, i) => row(String(30000 + i), `Course ${n}`, n));
/** names: for each term the names of its extra classes. Builds twice: the second time finds what the first one published. -> {D, core, said, check} */
function site(t, names, { first } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'yls-names-')), raw = join(dir, 'raw'), out = join(dir, 'out'); mkdirSync(raw); mkdirSync(out); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, RAW_DIR: raw, OUT_DIR: out, BUILD_DAY: '2026-12-20', LAST_CHECKED: '', LAST_EXAMS: '' }, build = (l) => { TERMS.forEach((c, i) => writeFileSync(join(raw, c + '.json'), JSON.stringify({ term: c, label: c, exams: [], courses: [...base(), ...l[i].map((n, k) => row(String(20000 + k), `Topic ${k}`, n))] }))); return execFileSync(process.execPath, [script('scripts/build-data.mjs')], { env, encoding: 'utf8' }); };
  writeFileSync(join(raw, '_status.json'), JSON.stringify({ checkedAt: '2026-12-20T00:00:00Z' })); if (first) build(first); const said = build(names), c = spawnSync(process.execPath, [script('tests/data-integrity.mjs')], { env, encoding: 'utf8' }), core = JSON.parse(readFileSync(join(out, 'core.json'), 'utf8'));
  return { core, D: indexCore(structuredClone(core)), said, check: c.stdout };
}
const profs = (x, re) => x.core.profs.filter((p) => re.test(p.name)).map((p) => p.name);

test('an accent, a hyphen or an apostrophe that comes or goes makes no other person and stops no update', (t) => {
  const x = site(t, [['Monica Bell', 'Ana Ruiz-Soto', "Sean O'Brien"], ['Monica Bell'], ['Monica Bell', 'Ana Ruiz-Soto'], ['Mónica Bell', 'Ana Ruiz Soto', 'Sean O’Brien', 'Mónica Bell']]);
  assert.doesNotMatch(x.check, /FAIL/); assert.match(x.check, / 0 failures/); assert.deepEqual(profs(x, /Bell|Ruiz|Brien/).sort(), ['Ana Ruiz Soto', 'Mónica Bell', 'Sean O’Brien']);
  const p = x.D.prof.get('monica-bell'); assert.equal(p.name, 'Mónica Bell'); assert.equal(p.off.length, 5); assert.ok(teachesHere('Mónica Bell', x.D)); assert.ok(x.D.offerings.every((o) => !o.prof.includes('Monica Bell')));
});
test('a middle initial that comes or goes: one person, the newest spelling, and the old link', (t) => {
  const x = site(t, [['Laura Fox', 'Omar J. Pratt'], [], ['Laura Fox'], ['Laura J. Fox', 'Omar Pratt']]); assert.match(x.check, / 0 failures/);
  assert.deepEqual(profs(x, /Laura|Omar/).sort(), ['Laura J. Fox', 'Omar Pratt']); assert.equal(x.D.prof.get('laura-fox'), x.D.prof.get('laura-j-fox')); assert.equal(x.D.prof.get('laura-fox').off.length, 3); assert.equal(x.D.prof.get('omar-j-pratt').name, 'Omar Pratt'); assert.match(x.said, /Taken for one professor: .*Laura J\. Fox and Laura Fox/);
});
test('in doubt they stay two: both in one term, two initials, a suffix, another first name', (t) => {
  const x = site(t, [['Laura Fox', 'Omar J. Pratt', 'Omar Pratt', 'Will Hale', 'Nia A. Moss', 'J. Lund'], [], [], ['Laura J. Fox', 'Laura Fox', 'Omar K. Pratt', 'Will Hale, Jr.', 'Nia B. Moss', 'Jo Lund']]); assert.match(x.check, / 0 failures/);
  assert.equal(profs(x, /Laura/).length, 2); assert.equal(profs(x, /Omar/).length, 3); assert.equal(profs(x, /Hale/).length, 2); assert.equal(profs(x, /Moss/).length, 2); assert.equal(profs(x, /Lund/).length, 2); assert.equal(x.D.prof.get('laura-fox').name, 'Laura Fox');
});
test('a spelling that stood on the site for a while and was then corrected still leads to the person', (t) => {
  const x = site(t, [['Ana Ruiz'], [], [], ['Laura J. Fox', 'Ána Ruiz']], { first: [['Ana Ruiz'], [], [], ['Laura Fox', 'Ana Ruiz']] }); assert.match(x.check, / 0 failures/); assert.equal(x.D.prof.get('laura-fox')?.name, 'Laura J. Fox'); assert.equal(x.D.named.get('Laura Fox'), 'Laura J. Fox');
  const two = site(t, [[], [], [], ['Laura J. Fox']], { first: [[], [], [], ['Laura Fox', 'Laura J. Fox']] }); assert.equal(two.D.prof.get('laura-fox'), undefined, 'they stood side by side: two people');
});
test('odd names are published and told, and stop nothing', (t) => {
  const odd = ['Prospera', '王伟', '李娜', 'Ann Lee, 2', 'R2 D2', 'Ann Lee (on leave)', 'X', 'Bell, Monica', '- and Ann Lee', 'A. B. C.'], x = site(t, [[], [], [], odd]);
  assert.match(x.check, / 0 failures/); assert.equal(x.core.offerings.filter((o) => o.t === '202701').length, 20); assert.match(x.said, /Odd names of professors, shown as the catalog has them: .*Prospera/); assert.equal(new Set(x.core.profs.map((p) => p.id)).size, x.core.profs.length); assert.equal(profs(x, /王伟|李娜/).length, 2); assert.ok(x.core.profs.every((p) => p.id));
});
test('the newest spelling: of several in the last term the most frequent, then the one with accents; never one of a term before', () => {
  const of = (...l) => whoIsWho(l.map(([t, name]) => ({ t, name }))).get(l[0][1]).name;
  assert.equal(of(['1', 'Mónica Bell'], ['2', 'Monica Bell']), 'Monica Bell'); assert.equal(of(['2', 'Monica Bell'], ['2', 'Mónica Bell']), 'Mónica Bell'); assert.equal(of(['2', 'Mónica Bell'], ['2', 'Monica Bell'], ['2', 'Monica Bell']), 'Monica Bell');
  assert.equal(bareKey('Thurgood K. Hale, Jr.'), nameKey('Thurgood Hale Jr')); assert.notEqual(bareKey('A. J. Wasserstein'), nameKey('A. Wasserstein')); assert.ok(sameNames(['Ann Lee', 'Laura Fox'], ['Laura J. Fox', 'Ann Lee'])); assert.ok(!sameNames(['Laura K. Fox'], ['Laura J. Fox'])); assert.ok(!sameNames(['Ann Lee'], ['Ann Lee', 'Bo Ray']));
});
test('the reader takes a new spelling over, and reads "Last, First" in every order it can be sure of', () => {
  const known = new Map(['Ann Lee', 'Mónica Bell', 'Mary Ann Van Dyke'].map((n) => [nameKey(n), n])), is = (a, b) => assert.equal(namesOf(a, known), b, a);
  is('Monica Bell', 'Monica Bell'); is('MONICA BELL', 'Mónica Bell'); is('Bell, Monica', 'Monica Bell'); is('Lee, Ann, Bell, Monica', 'Ann Lee and Monica Bell'); is('Van Dyke, Mary Ann', 'Mary Ann Van Dyke'); is('Ann Lee, Prospera', 'Ann Lee and Prospera'); is('Ann Lee, Bo Ray', 'Ann Lee and Bo Ray'); is('Ann Lee (she/her)', 'Ann Lee');
});
test('a new spelling is no news for students, no sign of a broken reading and no other course', () => {
  const at = '2026-12-01T00:00:00Z', term = (f) => ({ term: '202701', label: 'Spring 2027', exams: [], courses: base().map((c) => ({ ...c, instructors: f(c.instructors) })) }), a = term((n) => n), b = term((n) => n.replace(' ', ' Q. ')), L = JSON.parse(readFileSync(script('scraper/config.json'), 'utf8')).limits;
  assert.deepEqual(diffTerm(a, b, at), []); assert.equal(diffTerm(a, term((n) => n + 'son'), at).length, 10); const m = mend(structuredClone(b.courses), a, { ...L, fewest: 3 }); assert.deepEqual(m.kept, []); assert.equal(m.courses[0].instructors, 'Ann Q. Able');
  const many = (f) => Array.from({ length: 60 }, (_, i) => row(String(40000 + i), `Course ${i}`, f(`Ann Able${String.fromCharCode(97 + i % 26)}${i > 25 ? 'x' : ''}${i > 51 ? 'y' : ''}`))), others = ['202503', '202601', '202603'].map((t) => ({ term: t, label: t, courses: many((n) => n) })); assert.equal(judge(null, many((n) => n.replace(' ', ' Q. ')), L, { others }).verdict, 'ok'); const strangers = many((n) => 'Zed ' + n); assert.match(judge(null, strangers, L, { others }).doubt, /only 0 of \d+ professors/, 'known courses: shown, and a person is told'); assert.equal(judge(null, strangers.map((c) => ({ ...c, title: 'Other ' + c.title })), L, { others }).verdict, 'hold', 'another school');
  for (const who of ['Ketan Ramakrishnan', 'Ketan S. Ramakrishnan', 'Ann Lee and Kétan Ramakrishnan']) assert.ok(splitOf('Regulating Artificial Intelligence', who), who); assert.equal(splitOf('Regulating Artificial Intelligence', 'Ann Lee'), undefined);
});
test('a saved professor follows the new spelling, in every version of the plan, and nothing typed in does', () => {
  const s = blank(), named = new Map([['Laura Fox', 'Laura J. Fox']]), e = () => ({ g: 'x', prof: 'Laura Fox', u: 3 }); s.plan['202703'] = [e(), { custom: 'Paper', kind: 'research', prof: 'Laura Fox' }]; s.prefs.room = [e()]; s.plans = { active: 0, list: [{ name: 'A', plan: s.plan }, { name: 'B', plan: { 202801: [e()] }, want: { room: [e()] } }] };
  const go = () => follow(s, () => null, () => false, (n) => named.get(n)); assert.equal(go(), true); assert.deepEqual([s.plan['202703'][0], s.prefs.room[0], s.plans.list[1].plan['202801'][0], s.plans.list[1].want.room[0]], Array(4).fill({ g: 'x', prof: 'Laura J. Fox', u: 3 })); assert.equal(s.plan['202703'][1].prof, 'Laura Fox'); assert.equal(go(), false);
});
test('a class size is never credited to someone who did not teach that class', () => {
  const o = (t, crn, prof) => ({ id: `${t}-${crn}`, t, crn, g: 'x', title: 'X', prof, u: 3, req: [], m: [] }), at = (offerings) => indexCore({ next: '203203', checkedAt: '2032-01-01', terms: ['202903', '203001', '203003', '203101', '203103', '203201', '203203'].map((c) => ({ code: c, label: c, season: c.endsWith('03') ? 'fall' : 'spring', year: +c.slice(0, 4) })), offerings, groups: [{ id: 'x', title: 'X' }], profs: [...new Set(offerings.flatMap((y) => y.prof))].map((n) => ({ id: n, name: n })) });
  const say = (l, sizes) => { const D = at(l); useSizes(sizes); try { return [lastSaid(D.group.get('x'), 'fall', D), sizeSaid(whoIn(D.group.get('x'), 'fall', D).people[0].size)]; } finally { useSizes(null); } }, now = o('203203', '1', ['Ines Ibanez']);
  assert.deepEqual(say([o('203103', '1', []), now], { 203103: { 1: [27, 40] } }), ['Ibanez in 2032, 27 enrolled in 2031 when no professor was posted', '27 enrolled in 2031 when no professor was posted']);
  assert.deepEqual(say([o('203103', '1', []), o('203103', '2', ['Al Moss']), now], { 203103: { 1: [27, 40], 2: [20, 40] } })[1], '20 enrolled in 2031 with Moss'); assert.equal(say([o('203103', '1', ['Ines Ibanez']), now], { 203103: { 1: [27, 40] } })[1], '27 enrolled in 2031');
});

test('a letter that is part of the last name is no middle initial', () => {
  const who = whoIsWho([{ t: '202503', name: 'Luis C.deBaca' }, { t: '202603', name: 'Luis A. C.deBaca' }]); assert.equal(who.get('Luis C.deBaca').name, 'Luis A. C.deBaca'); assert.equal(who.get('Luis C.deBaca'), who.get('Luis A. C.deBaca'));
  assert.equal(whoIsWho([{ t: '202503', name: 'Ann Lee' }, { t: '202603', name: 'Ann B.Lee' }]).get('Ann Lee').name, 'Ann B.Lee', 'without a space it is still an initial');
});
