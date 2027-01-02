// What a student sees of things that have grown old: the course list (components/age.js), class sizes (lib/sizes.js), a wrong clock, and a catalog of many years (scripts/build-data.mjs).
import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import './known.mjs';
import { freshnessOf, indexCore } from '../../site/js/lib/data.js'; import { ageOf } from '../../site/js/components/age.js'; import { clock, setClock, yaleDay, nextTermCode } from '../../site/js/lib/format.js';
import { lastSize, recentSize, sizesNote, sizesOld, useSizes } from '../../site/js/lib/sizes.js'; import { curve } from '../../site/js/lib/honors.js'; import { studentsAYear } from '../../site/js/lib/longfilters.js'; import { loadPast, loadOld } from '../../site/js/lib/old.js'; import { titleOf, unitsOf } from '../../site/js/lib/planops.js';

const at = (checked, day, exams = checked, next = '202701') => { const now = Date.parse(day + 'T17:00:00Z'); return ageOf({ next, get freshness() { return freshnessOf({ checkedAt: checked && checked + 'T17:00:00Z', examsCheckedAt: exams && exams + 'T17:00:00Z' }, now); } }, day); }, said = (x) => x && (x.head ?? '') + x.text + x.link + x.after;
test('updates stop: nothing for a week, then the date, then out of date on every page once the semester is over', () => {
  assert.equal(at('2027-02-01', '2027-02-01'), null); assert.equal(at('2027-02-01', '2027-02-02'), null); assert.equal(at('2027-02-01', '2027-02-07'), null);
  const week = at('2027-02-01', '2027-02-08'); assert.equal(said(week), 'This course list is from February 1, 2027. See YLS:Courses for changes since then.'); assert.ok(!week.every); assert.equal(said(at('2027-02-01', '2027-05-01')), said(week));
  for (const day of ['2027-06-01', '2029-02-01', '2037-01-01']) { const x = at('2027-02-01', day); assert.ok(x.every); assert.equal(said(x), 'This site is out of date. Its newest classes are Spring 2027, last read on February 1, 2027. See YLS:Courses for current ones.'); }
  assert.ok(at('2026-09-10', '2026-10-30', undefined, '202603').every, 'it is the time of bidding for the semester after it, and this list does not know it'); assert.ok(!at('2026-09-10', '2026-10-01', undefined, '202603').every);
});
test('a quiet week in June, after the semester, proves nothing: the site gives the date of its list until bidding begins', () => {
  for (const [read, day] of [['2027-06-02', '2027-06-10'], ['2027-06-10', '2027-06-24'], ['2027-05-20', '2027-06-05']]) { const x = at(read, day); assert.match(said(x), /^This course list is from /, day); assert.ok(!x.every); }
  assert.ok(at('2027-06-10', '2027-06-26').every, 'bidding for the fall has usually begun since'); assert.ok(!at('2027-06-28', '2027-07-08').every, 'it had begun when the list was read'); assert.ok(at('2027-06-28', '2027-07-30').every);
});
test('a month without a reading: it also says where to tell somebody, by itself', () => {
  assert.ok(!at('2027-02-01', '2027-03-02').tell); assert.ok(at('2027-02-01', '2027-03-03').tell); assert.ok(at('2027-02-01', '2029-01-01').tell); assert.ok(at('', '2027-02-10').tell); assert.ok(!at('2027-06-01', '2027-06-01').tell);
});
test('the readings go on: a semester that is over says so, and old exam dates are named', () => {
  assert.match(said(at('2027-06-01', '2027-06-01')), /^Spring 2027 is over\. Fall 2027 classes will show here once/); assert.match(said(at('2027-02-10', '2027-02-10', '2027-02-01')), /^Exam dates were last checked on February 1, 2027\./); assert.match(said(at('', '2027-02-10', '')), /a day we do not know/);
});
test('a clock that is wrong is put right by the server, and only by more than a day', () => {
  const t0 = clock(), off = () => Math.round((clock() - t0) / 864e5); assert.equal(setClock(NaN), false); assert.equal(setClock(t0 + 36e5, true), false); assert.equal(setClock(t0 - 400 * 864e5), false, 'a saved answer may be old'); assert.equal(off(), 0);
  assert.equal(setClock(t0 + 400 * 864e5), true); assert.equal(off(), 400); assert.notEqual(yaleDay(), yaleDay(t0)); assert.equal(setClock(t0, true), true); assert.equal(off(), 0);
});

const json = (f) => JSON.parse(readFileSync(new URL('../../' + f, import.meta.url), 'utf8')), E = json('tests/fixtures/enrollment.json').terms, codes = ['202303', '202401', '202403', '202501', '202503', '202601', '202603', '202701'];
const moved = (n) => { const core = structuredClone(json('tests/fixtures/core.json')); let t = core.terms.at(-1).code; core.sizes = null; for (let i = 0; i < n; i++) { t = nextTermCode(t); core.terms.push({ code: t, label: t, season: t.endsWith('03') ? 'fall' : 'spring', year: +t.slice(0, 4) }); core.offerings.push(...core.offerings.filter((o) => o.t === String(+t - 100)).map((o) => ({ ...o, id: undefined, t }))); } core.next = t; return indexCore(JSON.parse(JSON.stringify(core))); };
test('class sizes: a school year without new ones and nothing is ordered, filtered or said by them, while each still shows its term', () => {
  useSizes(Object.fromEntries(Object.entries(E).filter(([t]) => codes.slice(0, 7).includes(t)))); try {
    if (json('tests/fixtures/core.json').next !== '202701') return; // the numbers of the terms speak of this catalog
    for (const n of [0, 1]) { const D = moved(n); assert.equal(sizesOld(D), false, String(n)); assert.equal(sizesNote(D), ''); }
    for (const n of [2, 3, 8]) { const D = moved(n); assert.equal(sizesOld(D), true); assert.match(sizesNote(D), /^Class sizes here stop at Fall 2026\./); let seen = 0;
      for (const o of D.byTerm.get(D.next)) { const l = lastSize(o, D); assert.equal(recentSize(o, D), null); if (!l) continue; seen++; assert.ok(l.old && l.term <= '202603'); if (!(o.cap <= 15)) assert.doesNotMatch(curve(o, { last: l }).short, /^(Usually|Probably)/); } assert.ok(seen > 50);
      }
    const D0 = moved(0), D1 = moved(1), ev = (D) => studentsAYear(D.group.get('evidence'), D); assert.equal(ev(D0), ev(D1), 'a term without sizes does not make a course look smaller');
  } finally { useSizes(null); }
});

test('after many years core.json keeps six, the rest is in past.json, and a saved plan that names an old class keeps its facts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'age-')), raw = join(dir, 'data/raw/'), out = join(dir, 'out/'); mkdirSync(raw, { recursive: true }); mkdirSync(out, { recursive: true });
  try {
    let t = '202303'; const all = []; for (let i = 0; i < 28; i++) { all.push(t); t = nextTermCode(t); }
    const c = (crn, title, who) => ({ status: 2, crn, num: 'LAW 1', sec: '01', title, instructors: who, uLo: 2, uHi: 2, enroll: 'Open Enrollment', evalType: 'Exam Required', gradeMode: 1, honors: 1, reqs: [], meets: [], desc: '' });
    all.forEach((t, i) => writeFileSync(raw + t + '.json', JSON.stringify({ term: t, label: t, exams: [], courses: [c('10001', 'Torts Again', i < 3 ? 'Old Teacher' : 'New Teacher'), c('10002', `Seminar ${t}`, 'New Teacher'), c('10003', i < 5 ? 'Long Gone' : 'Still Here', 'New Teacher')] })));
    writeFileSync(raw + '_status.json', JSON.stringify({ checkedAt: '2026-12-31T00:00:00Z' })); const env = { ...process.env, RAW_DIR: raw, OUT_DIR: out, BUILD_DAY: '2036-12-01' }, root = fileURLToPath(new URL('../../', import.meta.url)), run = () => execFileSync(process.execPath, ['scripts/build-data.mjs'], { cwd: root, env, stdio: 'pipe' }), read = (f) => JSON.parse(readFileSync(out + f, 'utf8'));
    run(); const core = read('core.json'), past = read('past.json'); assert.equal(core.terms.length, 12); assert.deepEqual(core.terms.map((x) => x.code), all.slice(-12)); assert.equal(core.goesBack, '202303'); assert.equal(core.offerings.length + past.offerings.length, 28 * 3); assert.ok(past.offerings.every((o) => o.t < core.terms[0].code));
    const g = (id) => core.groups.find((x) => x.id === id); assert.equal(g('torts-again').since, '202303'); assert.equal(g('still-here').since, all[5]); assert.equal(g('seminar-' + all.at(-1)).since, undefined); assert.equal(g('long-gone'), undefined); assert.ok(past.groups.some((x) => x.id === 'long-gone')); assert.deepEqual(past.profs, [{ id: 'old-teacher', name: 'Old Teacher' }]);
    const D = indexCore(core), was = globalThis.fetch; globalThis.fetch = async (u) => ({ ok: true, json: async () => (/past/.test(u) ? past : {}) });
    try {
      assert.equal(titleOf({ g: 'long-gone' }, D), 'Course no longer in the catalog'); await loadOld(D, ['long-gone'], ['202303']); assert.equal(titleOf({ g: 'long-gone' }, D), 'Long Gone'); assert.equal(unitsOf({ g: 'long-gone' }, '202303', D).v, 2); assert.ok(D.offering.get('202303-10003')); assert.equal(D.group.get('torts-again').off.length, 12, 'the lists stay as they were');
      assert.equal((await loadPast(D)).off.length, 48);
    } finally { globalThis.fetch = was; }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
